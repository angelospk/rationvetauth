#!/usr/bin/env python3
"""Independent scipy LP audit for the v2/v3 recoverable-study workbooks.

Builds the LP directly from inputs.json + the feed snapshot JSON (NOT from the
workbook's answers), solves all 21 cases AND the ME 3,000 / ME 3,100 full-design
pairs with scipy.optimize.linprog (HiGHS), and compares:
- status, compliant, ok flags (nutrients_ok, footprint_ok, feed_bounds_ok, cost_cap_ok)
- energy floor satisfaction on ME 3,000 / ME 3,100 rows
- objectives, costs, footprints, compositions and alternative optima (plus min/max
  L1 change range on any non-unique min-cost optimal face)
- pair summary metrics (eligible, useful, reductions in kg/t and %, extra cost)
  for all 6 main pairs and all 12 ME 3,000 / ME 3,100 pairs.

Usage:
  uv run --with openpyxl --with scipy python scripts/verify-recoverable-study-v2-independent.py [xlsx] [--inputs inputs.json]
"""
from __future__ import annotations

import json
import math
import sys
from itertools import product
from pathlib import Path
import numpy as np
import openpyxl
from scipy.optimize import linprog

DEFAULT_XLSX = (
    Path(__file__).resolve().parent.parent
    / "data/recoverable-study/2026-10-v2/recoverable-study-21-cases-PROVISIONAL.xlsx"
)
EPS = 2e-6
STARTS = ("MIN_COST", "MIN_FOOTPRINT", "INTERMEDIATE")


def norm(v) -> str:
    return "" if v is None else str(v).strip()


def num(v, label: str) -> float:
    if isinstance(v, bool) or v is None or not isinstance(v, (int, float)):
        raise AssertionError(f"{label}: expected number, got {v!r}")
    return float(v)


def close(a: float, b: float, tol: float = 2e-4) -> bool:
    return math.isclose(float(a), float(b), rel_tol=1e-7, abs_tol=tol)


def table(ws, header: str, required: bool = True):
    for i in range(1, ws.max_row + 1):
        if norm(ws.cell(i, 1).value) != header:
            continue
        cols = [j for j in range(1, ws.max_column + 1) if norm(ws.cell(i, j).value)]
        heads = [norm(ws.cell(i, j).value) for j in cols]
        out = []
        r = i + 1
        while r <= ws.max_row:
            vals = [ws.cell(r, j).value for j in cols]
            if all(norm(v) == "" for v in vals):
                break
            out.append(dict(zip(heads, vals)))
            r += 1
        return out, heads
    if required:
        raise AssertionError(f"missing table {header} in {ws.title}")
    return [], []


def solve_lp_opt(c, Aub, bub, Aeq, beq, bounds):
    return linprog(
        c,
        A_ub=np.asarray(Aub, dtype=float) if Aub else None,
        b_ub=np.asarray(bub, dtype=float) if bub else None,
        A_eq=np.asarray(Aeq, dtype=float) if Aeq else None,
        b_eq=np.asarray(beq, dtype=float) if beq else None,
        bounds=bounds,
        method="highs",
    )


def optimal_face_span(c, r, Aub, bub, Aeq, beq, bounds, objective_tol: float = 1e-7):
    val = float(c @ r.x)
    aub = list(Aub) + [list(c), list(-np.asarray(c, dtype=float))]
    bub = list(bub) + [val + objective_tol, -val + objective_tol]
    spans = []
    for i in range(len(c)):
        ci = np.zeros(len(c))
        ci[i] = 1.0
        lo = solve_lp_opt(ci, aub, bub, Aeq, beq, bounds)
        hi = solve_lp_opt(-ci, aub, bub, Aeq, beq, bounds)
        if not lo.success or not hi.success:
            raise AssertionError(f"optimal face probe failed on coord {i}")
        spans.append(-hi.fun - lo.fun)
    return max(spans, default=0.0), spans


def min_max_change_on_optimal_face(
    c, r, ref_x, Aub, bub, Aeq, beq, bounds, objective_tol: float = 1e-7
):
    n = len(c)
    val = float(c @ r.x)
    aub_face = list(Aub) + [list(c), list(-np.asarray(c, dtype=float))]
    bub_face = list(bub) + [val + objective_tol, -val + objective_tol]

    N = 2 * n
    cc = np.r_[np.zeros(n), np.ones(n)]
    A2 = [np.r_[row, np.zeros(n)] for row in aub_face]
    b2 = list(bub_face)
    for i in range(n):
        up = np.zeros(N)
        up[i] = 1.0
        up[n + i] = -1.0
        A2.append(up)
        b2.append(float(ref_x[i]))
        dn = np.zeros(N)
        dn[i] = -1.0
        dn[n + i] = -1.0
        A2.append(dn)
        b2.append(-float(ref_x[i]))
    Aeq2 = [np.r_[row, np.zeros(n)] for row in Aeq]
    r_min = solve_lp_opt(cc, A2, b2, Aeq2, beq, list(bounds) + [(0.0, None)] * n)
    if not r_min.success:
        raise AssertionError(f"min L1 on optimal face failed: {r_min.message}")
    min_l1 = float(np.abs(r_min.x[:n] - ref_x).sum())

    _, spans = optimal_face_span(c, r, Aub, bub, Aeq, beq, bounds, objective_tol)
    free_idx = [i for i, sp in enumerate(spans) if sp > 1e-6]
    max_l1 = float(np.abs(r.x - ref_x).sum())
    if len(free_idx) <= 10:
        fixed_signs = [1.0 if r.x[i] >= ref_x[i] else -1.0 for i in range(n)]
        for bits in product((-1.0, 1.0), repeat=len(free_idx)):
            s = list(fixed_signs)
            for idx, b in zip(free_idx, bits):
                s[idx] = b
            rm = solve_lp_opt(-np.asarray(s, dtype=float), aub_face, bub_face, Aeq, beq, bounds)
            if rm.success:
                l1 = float(np.abs(rm.x - ref_x).sum())
                if l1 > max_l1:
                    max_l1 = l1
    return min_l1, max_l1


def evaluate_mix_flags(
    x, feeds, reqs, bounds, fp_cap, price, cost_limit, W, energy_floor: float | None = None
):
    """Independently derive compliance and ok flags from a mix vector x."""
    mass_ok = abs(float(np.sum(x)) - W) <= EPS * max(1.0, W)
    nutrients_ok = True
    for req_name, rr in reqs.items():
        if rr["type"] == "any":
            continue
        achieved = sum(f["nutrients"][req_name] * float(x[i]) for i, f in enumerate(feeds)) / W
        tol = EPS * max(1.0, abs(rr["value"]))
        if rr["type"] == ">" and achieved < rr["value"] - tol:
            nutrients_ok = False
        elif rr["type"] == "<" and achieved > rr["value"] + tol:
            nutrients_ok = False
        elif rr["type"] == "=" and abs(achieved - rr["value"]) > tol:
            nutrients_ok = False
    energy_ok = True
    if energy_floor is not None:
        me = sum(f["nutrients"]["MEswine"] * float(x[i]) for i, f in enumerate(feeds)) / W
        energy_ok = me >= energy_floor - EPS * max(1.0, energy_floor)
        nutrients_ok = nutrients_ok and energy_ok
    fp = sum(f["fp"] * float(x[i]) for i, f in enumerate(feeds))
    footprint_ok = fp_cap is None or fp <= fp_cap + EPS * max(1.0, abs(fp_cap))
    bounds_tol = EPS * W
    feed_bounds_ok = all(
        bounds[i][0] - bounds_tol <= float(x[i]) <= bounds[i][1] + bounds_tol
        for i in range(len(feeds))
    )
    cost = float(price @ x)
    cost_cap_ok = (
        None
        if cost_limit is None
        else cost <= cost_limit + EPS * max(1.0, abs(cost_limit))
    )
    compliant = bool(
        mass_ok
        and nutrients_ok
        and footprint_ok
        and feed_bounds_ok
        and (cost_cap_ok is not False)
    )
    return {
        "mass_ok": mass_ok,
        "nutrients_ok": nutrients_ok,
        "energy_ok": energy_ok,
        "footprint_ok": footprint_ok,
        "feed_bounds_ok": feed_bounds_ok,
        "cost_cap_ok": cost_cap_ok,
        "compliant": compliant,
    }


def check_row_flags(
    cid: str,
    wb_row: dict,
    expected_status: str,
    flags: dict | None,
    check_case_columns: bool,
):
    """Compare status, compliant and ok flags against independently derived values."""
    wb_status = norm(wb_row["status"])
    if wb_status != expected_status:
        raise AssertionError(f"{cid}: status {wb_status!r} != expected {expected_status!r}")
    expected_compliant = False if flags is None else flags["compliant"]
    if wb_row["compliant"] is not expected_compliant:
        raise AssertionError(
            f"{cid}: compliant {wb_row['compliant']!r} != expected {expected_compliant!r}"
        )
    if not check_case_columns or flags is None:
        return
    for col in ("nutrients_ok", "footprint_ok", "feed_bounds_ok"):
        if wb_row[col] is not flags[col]:
            raise AssertionError(f"{cid}: {col} {wb_row[col]!r} != expected {flags[col]!r}")
    if flags["cost_cap_ok"] is None:
        if wb_row["cost_cap_ok"] not in (None, ""):
            raise AssertionError(
                f"{cid}: expected blank cost_cap_ok, got {wb_row['cost_cap_ok']!r}"
            )
    elif wb_row["cost_cap_ok"] is not flags["cost_cap_ok"]:
        raise AssertionError(
            f"{cid}: cost_cap_ok {wb_row['cost_cap_ok']!r} != expected {flags['cost_cap_ok']!r}"
        )


def verify_pair_summary(
    wb_pair_rows: list[dict],
    pairs_by_key: dict,
    shocks: dict,
    energy_floor: int | None = None,
):
    """Verify eligible, useful, reductions and extra cost on a pair summary table."""
    by_id = {norm(r["pair_id"]): r for r in wb_pair_rows}
    expected_count = 0
    for start_id in STARTS:
        for shock_id in shocks:
            pair_id = (
                f"ME_{energy_floor}__{start_id}__{shock_id}"
                if energy_floor is not None
                else f"{start_id}__{shock_id}"
            )
            if pair_id not in by_id:
                raise AssertionError(f"missing pair summary row {pair_id}")
            expected_count += 1
            prow = by_id[pair_id]
            pdata = pairs_by_key[(start_id, shock_id)]
            feasible = bool(
                pdata["feasible"]
                and pdata["min_cost"] is not None
                and pdata["min_change"] is not None
                and pdata["min_change"]["r"].success
            )
            exp_mc_st = "optimal" if feasible else "infeasible"
            exp_mch_st = "optimal" if feasible else "infeasible"
            if norm(prow["min_cost_status"]) != exp_mc_st:
                raise AssertionError(
                    f"pair {pair_id}: min_cost_status {prow['min_cost_status']!r} != {exp_mc_st!r}"
                )
            if norm(prow["min_change_status"]) != exp_mch_st:
                raise AssertionError(
                    f"pair {pair_id}: min_change_status {prow['min_change_status']!r} != {exp_mch_st!r}"
                )
            if not feasible:
                if norm(prow["eligible"]) != "no" or norm(prow["useful"]) != "no":
                    raise AssertionError(
                        f"pair {pair_id}: infeasible pair must have eligible=no, useful=no"
                    )
                continue
            mc = pdata["min_cost"]
            mch = pdata["min_change"]
            both_comp = bool(mc["flags"]["compliant"] and mch["flags"]["compliant"])
            mc_abs = mc["change"]
            mch_abs = mch["change"]
            red_abs = mc_abs - mch_abs
            red_pct = (red_abs / mc_abs * 100.0) if mc_abs > 1e-3 else None
            extra_cost = mch["cost"] - mc["cost"]
            extra_pct = (extra_cost / mc["cost"] * 100.0) if mc["cost"] > 0 else 0.0
            exp_elig = "yes" if (both_comp and mc_abs >= 10.0) else "no"
            exp_useful = (
                "yes"
                if (
                    exp_elig == "yes"
                    and red_abs >= 10.0
                    and red_pct is not None
                    and red_pct >= 25.0
                )
                else "no"
            )
            if not close(num(prow["min_cost_total_abs_change_kg_per_t"], f"{pair_id} mc_abs"), mc_abs, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: min_cost_total_abs_change mismatch")
            if not close(num(prow["min_cost_moved_kg_per_t"], f"{pair_id} mc_moved"), mc_abs / 2.0, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: min_cost_moved mismatch")
            if not close(num(prow["min_change_total_abs_change_kg_per_t"], f"{pair_id} mch_abs"), mch_abs, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: min_change_total_abs_change mismatch")
            if not close(num(prow["min_change_moved_kg_per_t"], f"{pair_id} mch_moved"), mch_abs / 2.0, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: min_change_moved mismatch")
            if not close(num(prow["reduction_total_abs_change_kg_per_t"], f"{pair_id} red_abs"), red_abs, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: reduction_total_abs_change mismatch")
            if not close(num(prow["reduction_moved_kg_per_t"], f"{pair_id} red_moved"), red_abs / 2.0, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: reduction_moved mismatch")
            if red_pct is None:
                if prow["reduction_pct"] not in (None, ""):
                    raise AssertionError(f"pair {pair_id}: expected blank reduction_pct, got {prow['reduction_pct']!r}")
            elif not close(num(prow["reduction_pct"], f"{pair_id} red_pct"), red_pct, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: reduction_pct mismatch")
            if not close(num(prow["extra_cost_eur_per_t"], f"{pair_id} extra_cost"), extra_cost, tol=1e-3):
                raise AssertionError(f"pair {pair_id}: extra_cost_eur_per_t mismatch")
            if not close(num(prow["extra_cost_pct"], f"{pair_id} extra_pct"), extra_pct, tol=1e-2):
                raise AssertionError(f"pair {pair_id}: extra_cost_pct mismatch")
            if norm(prow["eligible"]) != exp_elig:
                raise AssertionError(f"pair {pair_id}: eligible {prow['eligible']!r} != {exp_elig!r}")
            if norm(prow["useful"]) != exp_useful:
                raise AssertionError(f"pair {pair_id}: useful {prow['useful']!r} != {exp_useful!r}")
    return expected_count


def load_model_from_json(inputs_path: Path):
    inputs = json.loads(inputs_path.read_text(encoding="utf-8"))
    snap_path = inputs_path.parent / inputs["snapshot_file"]
    snap = json.loads(snap_path.read_text(encoding="utf-8"))
    W = float(inputs["batchKg"])
    dm = inputs["animal"]["dryMatterBasis"]
    factor = float(dm["mixDryMatterGPerKg"]) / (float(dm["basisPercent"]) * 10.0)
    reqs = {
        raw["Title"]: {"type": raw["type"], "value": float(raw["rawValue"]) * factor}
        for raw in inputs["requirements"]
    }
    snap_by_title = {f["Title"]: f for f in snap["feeds"]}
    limit_by_title = {l["Title"]: l for l in inputs["feedLimits"]}
    feeds = []
    for info in inputs["baseFeedInfo"]:
        t = info["Title"]
        sf, lim = snap_by_title[t], limit_by_title[t]
        feeds.append({
            "title": t, "price": float(sf["price"]), "fp": float(sf["footprint"]),
            "lo": float(lim["low"]), "hi": float(lim["high"]),
            "nutrients": {r: float(sf[r]) for r in reqs},
        })
    for m in inputs["minerals"]:
        t = m["Title"]
        lim = limit_by_title[t]
        feeds.append({
            "title": t, "price": float(m["price"]["value"]), "fp": float(m["footprint"]["value"]),
            "lo": float(lim["low"]), "hi": float(lim["high"]),
            "nutrients": {r: float(m["nutrients"][r]) for r in reqs},
        })
    return {
        "W": W,
        "reqs": reqs,
        "feeds": feeds,
        "shocks": {s["id"]: s for s in inputs["shocks"]},
        "tol_pct": float(inputs["costTolerancePct"]["value"]),
        "energy_floors": [float(x) for x in inputs.get("sensitivity", {}).get("energyFloors", [])],
    }


def build_base_constraints(feeds, reqs, W):
    n = len(feeds)
    Aub, bub, Aeq, beq = [], [], [np.ones(n)], [W]
    for req_name, rr in reqs.items():
        if rr["type"] == "any":
            continue
        coeff = np.array([f["nutrients"][req_name] for f in feeds], dtype=float)
        if rr["type"] == ">":
            Aub.append(-coeff); bub.append(-rr["value"] * W)
        elif rr["type"] == "<":
            Aub.append(coeff); bub.append(rr["value"] * W)
        elif rr["type"] == "=":
            Aeq.append(coeff); beq.append(rr["value"] * W)
    bounds = [(f["lo"] / 100.0 * W, f["hi"] / 100.0 * W) for f in feeds]
    return Aub, bub, Aeq, beq, bounds


def solve_min_change_lp(price, ref_x, Aub, bub, Aeq, beq, bounds, cost_limit):
    n = len(price)
    N = 2 * n
    cc = np.r_[np.zeros(n), np.ones(n)]
    A2 = [np.r_[row, np.zeros(n)] for row in Aub] + [np.r_[price, np.zeros(n)]]
    b2 = list(bub) + [cost_limit]
    for i in range(n):
        up = np.zeros(N); up[i] = 1.0; up[n + i] = -1.0
        A2.append(up); b2.append(float(ref_x[i]))
        dn = np.zeros(N); dn[i] = -1.0; dn[n + i] = -1.0
        A2.append(dn); b2.append(-float(ref_x[i]))
    Aeq2 = [np.r_[row, np.zeros(n)] for row in Aeq]
    bnds2 = list(bounds) + [(0.0, None)] * n
    return solve_lp_opt(cc, A2, b2, Aeq2, beq, bnds2), (cc, A2, b2, Aeq2, beq, bnds2)


def solve_full_design(feeds, reqs, shocks, W, tol_pct, energy_floor: float | None = None):
    """Solve 3 starting rations + all 6 start x shock pairs independently."""
    titles = [f["title"] for f in feeds]
    base_price = np.array([f["price"] for f in feeds], dtype=float)
    fp_vec = np.array([f["fp"] for f in feeds], dtype=float)
    Aub, bub, Aeq, beq, base_bounds = build_base_constraints(feeds, reqs, W)

    r_cost = solve_lp_opt(base_price, Aub, bub, Aeq, beq, base_bounds)
    r_fp = solve_lp_opt(fp_vec, Aub, bub, Aeq, beq, base_bounds)
    starts = {}
    for sid, r_obj, c_vec in (("MIN_COST", r_cost, base_price), ("MIN_FOOTPRINT", r_fp, fp_vec)):
        starts[sid] = {
            "r": r_obj, "c": c_vec, "Aub": Aub, "bub": bub, "Aeq": Aeq, "beq": beq, "bounds": base_bounds,
            "fp": float(fp_vec @ r_obj.x) if r_obj.success else None,
            "cost": float(base_price @ r_obj.x) if r_obj.success else None,
            "flags": evaluate_mix_flags(r_obj.x, feeds, reqs, base_bounds, None, base_price, None, W, energy_floor) if r_obj.success else None,
        }
    if r_cost.success and r_fp.success:
        mid_cap = (starts["MIN_COST"]["fp"] + starts["MIN_FOOTPRINT"]["fp"]) / 2.0
        Aub_m, bub_m = list(Aub) + [fp_vec], list(bub) + [mid_cap]
        r_mid = solve_lp_opt(base_price, Aub_m, bub_m, Aeq, beq, base_bounds)
        starts["INTERMEDIATE"] = {
            "r": r_mid, "c": base_price, "Aub": Aub_m, "bub": bub_m, "Aeq": Aeq, "beq": beq, "bounds": base_bounds,
            "fp": float(fp_vec @ r_mid.x) if r_mid.success else None,
            "cost": float(base_price @ r_mid.x) if r_mid.success else None,
            "cap": mid_cap,
            "flags": evaluate_mix_flags(r_mid.x, feeds, reqs, base_bounds, mid_cap, base_price, None, W, energy_floor) if r_mid.success else None,
        }
    else:
        starts["INTERMEDIATE"] = {
            "r": None, "c": base_price, "Aub": Aub, "bub": bub, "Aeq": Aeq, "beq": beq, "bounds": base_bounds,
            "fp": None, "cost": None, "cap": None, "flags": None,
        }

    pairs = {}
    for start_id in STARTS:
        st = starts[start_id]
        for shock_id, shock in shocks.items():
            price = base_price.copy()
            bounds = list(base_bounds)
            ti = titles.index(shock["feed"])
            if shock["type"] == "price":
                price[ti] *= float(shock["multiplier"])
            elif shock["type"] == "availability":
                bounds[ti] = (bounds[ti][0], bounds[ti][1] * float(shock["factor"]))
            if st["r"] is None or not st["r"].success:
                pairs[(start_id, shock_id)] = {"feasible": False, "min_cost": None, "min_change": None}
                continue
            ref_x, cap = st["r"].x, st["fp"]
            Aub_s, bub_s = list(Aub) + [fp_vec], list(bub) + [cap]
            unchanged_cost = float(price @ ref_x)
            unchanged_flags = evaluate_mix_flags(ref_x, feeds, reqs, bounds, cap, price, None, W, energy_floor)

            r_mc = solve_lp_opt(price, Aub_s, bub_s, Aeq, beq, bounds)
            if not r_mc.success:
                pairs[(start_id, shock_id)] = {
                    "feasible": False, "unchanged_cost": unchanged_cost,
                    "unchanged_flags": unchanged_flags, "min_cost": None, "min_change": None,
                }
                continue
            mc_cost = float(price @ r_mc.x)
            mc_change = float(np.abs(r_mc.x - ref_x).sum())
            mc_span, _ = optimal_face_span(price, r_mc, Aub_s, bub_s, Aeq, beq, bounds)
            mc_range = (
                min_max_change_on_optimal_face(price, r_mc, ref_x, Aub_s, bub_s, Aeq, beq, bounds)
                if mc_span > 1e-3 else None
            )
            mc_flags = evaluate_mix_flags(r_mc.x, feeds, reqs, bounds, cap, price, None, W, energy_floor)

            cost_limit = mc_cost * (1.0 + tol_pct / 100.0)
            r_mch, mch_prob = solve_min_change_lp(price, ref_x, Aub_s, bub_s, Aeq, beq, bounds, cost_limit)
            mch_x = r_mch.x[: len(feeds)] if r_mch.success else None
            mch_cost = float(price @ mch_x) if mch_x is not None else None
            mch_change = float(np.abs(mch_x - ref_x).sum()) if mch_x is not None else None
            mch_span = optimal_face_span(mch_prob[0], r_mch, mch_prob[1], mch_prob[2], mch_prob[3], mch_prob[4], mch_prob[5])[0] if r_mch.success else 0.0
            mch_flags = evaluate_mix_flags(mch_x, feeds, reqs, bounds, cap, price, cost_limit, W, energy_floor) if mch_x is not None else None

            pairs[(start_id, shock_id)] = {
                "feasible": True,
                "unchanged_cost": unchanged_cost,
                "unchanged_flags": unchanged_flags,
                "min_cost": {"r": r_mc, "cost": mc_cost, "change": mc_change, "span": mc_span, "change_range": mc_range, "flags": mc_flags},
                "min_change": {"r": r_mch, "cost": mch_cost, "cost_limit": cost_limit, "change": mch_change, "span": mch_span, "flags": mch_flags},
            }
    return starts, pairs


def main() -> int:
    args = sys.argv[1:]
    xlsx_path, inputs_arg, i = DEFAULT_XLSX, None, 0
    while i < len(args):
        if args[i] == "--inputs" and i + 1 < len(args):
            inputs_arg = Path(args[i + 1]).resolve(); i += 2
        else:
            xlsx_path = Path(args[i]).resolve(); i += 1
    inputs_path = inputs_arg if inputs_arg else (xlsx_path.parent / "inputs.json")
    if not inputs_path.exists():
        raise AssertionError(f"inputs.json not found at {inputs_path}")

    model = load_model_from_json(inputs_path)
    W, feeds, reqs, shocks, tol_pct = model["W"], model["feeds"], model["reqs"], model["shocks"], model["tol_pct"]
    titles = [f["title"] for f in feeds]

    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    if wb.sheetnames != ["Inputs", "Scenarios", "Cases", "Compositions", "Checks", "Sources", "Sensitivity"]:
        raise AssertionError(f"wrong sheets {wb.sheetnames}")

    cases_rows, _ = table(wb["Cases"], "case_id")
    cases = {norm(r["case_id"]): r for r in cases_rows}
    comps_rows, _ = table(wb["Compositions"], "case_id")
    comps = {norm(r["case_id"]): r for r in comps_rows}
    if len(cases) != 21 or len(comps) != 21:
        raise AssertionError("expected exactly 21 cases and compositions")

    starts, pairs = solve_full_design(feeds, reqs, shocks, W, tol_pct)
    checked, alt_optima = 0, []

    for start_id in STARTS:
        cid, case, st = f"START_{start_id}", cases[f"START_{start_id}"], starts[start_id]
        if st["r"] is None or not st["r"].success:
            check_row_flags(cid, case, "infeasible", None, True)
            checked += 1
            continue
        check_row_flags(cid, case, "optimal", st["flags"], True)
        x_given = np.array([num(comps[cid][t], f"{cid}/{t}") for t in titles])
        if not close(float(st["c"] @ st["r"].x), float(st["c"] @ x_given)):
            raise AssertionError(f"{cid}: objective mismatch")
        span, _ = optimal_face_span(st["c"], st["r"], st["Aub"], st["bub"], st["Aeq"], st["beq"], st["bounds"])
        if span > 1e-3:
            alt_optima.append((cid, span, None))
        elif not np.allclose(st["r"].x, x_given, atol=2e-2, rtol=1e-6):
            raise AssertionError(f"{cid}: composition differs on unique optimum")
        checked += 1

    for start_id in STARTS:
        for shock_id in shocks:
            pdata = pairs[(start_id, shock_id)]
            u_cid = f"START_{start_id}__{shock_id}__UNCHANGED"
            check_row_flags(u_cid, cases[u_cid], "unchanged", pdata["unchanged_flags"], True)
            if not close(pdata["unchanged_cost"], num(cases[u_cid]["cost_eur_per_t"], f"{u_cid} cost")):
                raise AssertionError(f"{u_cid}: unchanged cost mismatch")
            checked += 1

            mc_cid, mc_case = f"START_{start_id}__{shock_id}__MIN_COST", cases[f"START_{start_id}__{shock_id}__MIN_COST"]
            if not pdata["feasible"]:
                check_row_flags(mc_cid, mc_case, "infeasible", None, True)
            else:
                mc = pdata["min_cost"]
                check_row_flags(mc_cid, mc_case, "optimal", mc["flags"], True)
                if not close(mc["cost"], num(mc_case["cost_eur_per_t"], f"{mc_cid} cost")):
                    raise AssertionError(f"{mc_cid}: min-cost mismatch")
                if mc["span"] > 1e-3:
                    alt_optima.append((mc_cid, mc["span"], mc["change_range"]))
                    lo_c, hi_c = mc["change_range"]
                    wb_chg = num(mc_case["absolute_change_kg_per_t"], f"{mc_cid} change")
                    if not (lo_c - 1e-2 <= wb_chg <= hi_c + 1e-2):
                        raise AssertionError(f"{mc_cid}: workbook change {wb_chg} outside [{lo_c}, {hi_c}]")
                else:
                    x_given = np.array([num(comps[mc_cid][t], f"{mc_cid}/{t}") for t in titles])
                    if not np.allclose(mc["r"].x, x_given, atol=2e-2, rtol=1e-6):
                        raise AssertionError(f"{mc_cid}: composition differs on unique optimum")
            checked += 1

            mch_cid, mch_case = f"START_{start_id}__{shock_id}__MIN_CHANGE", cases[f"START_{start_id}__{shock_id}__MIN_CHANGE"]
            if not pdata["feasible"] or not pdata["min_change"]["r"].success:
                check_row_flags(mch_cid, mch_case, "infeasible", None, True)
            else:
                mch = pdata["min_change"]
                check_row_flags(mch_cid, mch_case, "optimal", mch["flags"], True)
                if not close(mch["change"], num(mch_case["absolute_change_kg_per_t"], f"{mch_cid} change"), tol=1e-3):
                    raise AssertionError(f"{mch_cid}: min-change mismatch")
                if not mch["flags"]["cost_cap_ok"]:
                    raise AssertionError(f"{mch_cid}: scipy min-change exceeded cost cap")
                if mch["span"] > 1e-3:
                    alt_optima.append((mch_cid, mch["span"], None))
                else:
                    x_given = np.array([num(comps[mch_cid][t], f"{mch_cid}/{t}") for t in titles])
                    if not np.allclose(mch["r"].x[: len(feeds)], x_given, atol=2e-2, rtol=1e-6):
                        raise AssertionError(f"{mch_cid}: composition differs on unique optimum")
            checked += 1

    # Workbooks from before v3 have no pair table.
    main_pair_rows, _ = table(wb["Cases"], "pair_id", required=bool(model["energy_floors"]))
    main_pairs_checked = verify_pair_summary(main_pair_rows, pairs, shocks, None) if main_pair_rows else 0

    print(f"independent scipy checks (built from {inputs_path.name}): {checked}/21 cases, {main_pairs_checked}/6 main pairs passed")
    print(f"main-21 alternative-optimum coordinate spans > 0.001 kg: {len(alt_optima)}")
    for cid, span, crange in alt_optima:
        if crange is not None:
            print(f"  ALT {cid}: max coord span={span:.4f} kg; L1 change range=[{crange[0]:.3f}, {crange[1]:.3f}] kg/t")
        else:
            print(f"  ALT {cid}: max coord span={span:.4f} kg")

    sens_rows, _ = table(wb["Sensitivity"], "sensitivity_id")
    sens_by_id = {norm(r["sensitivity_id"]): r for r in sens_rows}
    if model["energy_floors"]:
        ef_pair_rows, _ = table(wb["Sensitivity"], "pair_id", required=True)
        ef_checked, ef_pairs_checked, ef_alt = 0, 0, []
        for floor in model["energy_floors"]:
            floor_int = int(round(floor))
            ef_reqs = {k: ({"type": ">", "value": floor} if k == "MEswine" else v) for k, v in reqs.items()}
            ef_starts, ef_pairs = solve_full_design(feeds, ef_reqs, shocks, W, tol_pct, energy_floor=floor)
            for start_id in STARTS:
                for shock_id in shocks:
                    pdata = ef_pairs[(start_id, shock_id)]
                    mc_sid = f"SENS_ENERGY_{floor_int}__START_{start_id}__{shock_id}__MIN_COST"
                    mch_sid = f"SENS_ENERGY_{floor_int}__START_{start_id}__{shock_id}__MIN_CHANGE"
                    if mc_sid not in sens_by_id or mch_sid not in sens_by_id:
                        raise AssertionError(f"missing sensitivity rows {mc_sid} / {mch_sid}")
                    wb_mc, wb_mch = sens_by_id[mc_sid], sens_by_id[mch_sid]
                    if not pdata["feasible"]:
                        check_row_flags(mc_sid, wb_mc, "infeasible", None, False)
                        check_row_flags(mch_sid, wb_mch, "infeasible", None, False)
                    else:
                        mc, mch = pdata["min_cost"], pdata["min_change"]
                        if not mc["flags"]["energy_ok"] or not mch["flags"]["energy_ok"]:
                            raise AssertionError(f"ME {floor_int} {start_id} {shock_id}: energy floor not met")
                        check_row_flags(mc_sid, wb_mc, "optimal", mc["flags"], False)
                        check_row_flags(mch_sid, wb_mch, "optimal", mch["flags"], False)
                        if not close(mc["cost"], num(wb_mc["cost_eur_per_t"], mc_sid)):
                            raise AssertionError(f"{mc_sid}: cost mismatch")
                        if not close(mch["change"], num(wb_mch["absolute_change_kg_per_t"], mch_sid), tol=1e-3):
                            raise AssertionError(f"{mch_sid}: min-change mismatch")
                        if not close(mch["cost_limit"], num(wb_mch["cost_limit_eur_per_t"], mch_sid), tol=1e-3):
                            raise AssertionError(f"{mch_sid}: cost_limit mismatch")
                        if mc["span"] > 1e-3:
                            ef_alt.append((mc_sid, mc["span"], mc["change_range"]))
                            lo_c, hi_c = mc["change_range"]
                            wb_mc_chg = num(wb_mc["absolute_change_kg_per_t"], mc_sid)
                            if not (lo_c - 1e-2 <= wb_mc_chg <= hi_c + 1e-2):
                                raise AssertionError(f"{mc_sid}: change outside optimal-face range")
                        elif not close(mc["change"], num(wb_mc["absolute_change_kg_per_t"], mc_sid), tol=1e-2):
                            raise AssertionError(f"{mc_sid}: change mismatch")
                        if mch["span"] > 1e-3:
                            ef_alt.append((mch_sid, mch["span"], None))
                    ef_checked += 1
            ef_pairs_checked += verify_pair_summary(ef_pair_rows, ef_pairs, shocks, floor_int)
        print(f"energy-floor rows & pair summaries verified independently: {ef_checked}/{len(model['energy_floors']) * 6} pairs, {ef_pairs_checked} summary rows passed")
        print(f"energy-floor alternative-optimum spans > 0.001 kg: {len(ef_alt)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
