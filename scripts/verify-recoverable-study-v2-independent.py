#!/usr/bin/env python3
"""Independent scipy LP audit for the v2/v3 recoverable-study workbooks.

Builds the LP directly from inputs.json + the feed snapshot JSON (NOT from the
workbook's answers), solves all 21 cases AND the ME 3,000 / ME 3,100 full-design
pairs with scipy.optimize.linprog (HiGHS), and compares objectives, statuses,
compliance and compositions against the workbook.

Also checks alternative optima on every optimal solve. If a min-cost optimum is
not unique (coordinate span > 1e-3 kg), computes and reports the minimum and
maximum L1 change across the min-cost optimal face.

Usage:
  uv run --with openpyxl --with scipy python scripts/verify-recoverable-study-v2-independent.py [xlsx] [--inputs inputs.json]
"""
from __future__ import annotations

import json
import math
import sys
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


def table(ws, header: str):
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
    raise AssertionError(f"missing table {header} in {ws.title}")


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
    """Given an optimal min-cost LP solution r, find the min and max L1 change
    (sum |x_i - ref_x_i|) over the optimal face {x : c^T x <= c^T r.x + tol}.
    Minimum L1 is an exact LP; maximum L1 is bounded by checking all 2^k sign
    patterns on coordinates with non-zero span (exact for small k) and exact
    coordinate-wise bounds."""
    n = len(c)
    val = float(c @ r.x)
    aub_face = list(Aub) + [list(c), list(-np.asarray(c, dtype=float))]
    bub_face = list(bub) + [val + objective_tol, -val + objective_tol]

    # Exact minimum L1 on the optimal face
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

    # Exact maximum L1 over polytope: max_{s in {-1,+1}^n} max_{x in face} s^T (x - ref_x)
    # Only coordinates with non-zero span can flip sign; fix sign on zero-span coords.
    _, spans = optimal_face_span(c, r, Aub, bub, Aeq, beq, bounds, objective_tol)
    free_idx = [i for i, sp in enumerate(spans) if sp > 1e-6]
    max_l1 = float(np.abs(r.x - ref_x).sum())
    if len(free_idx) <= 10:
        from itertools import product

        fixed_signs = [1.0 if r.x[i] >= ref_x[i] else -1.0 for i in range(n)]
        for bits in product((-1.0, 1.0), repeat=len(free_idx)):
            s = list(fixed_signs)
            for idx, b in zip(free_idx, bits):
                s[idx] = b
            s_arr = np.asarray(s, dtype=float)
            rm = solve_lp_opt(-s_arr, aub_face, bub_face, Aeq, beq, bounds)
            if rm.success:
                l1 = float(np.abs(rm.x - ref_x).sum())
                if l1 > max_l1:
                    max_l1 = l1
    return min_l1, max_l1


def load_model_from_json(inputs_path: Path):
    inputs = json.loads(inputs_path.read_text(encoding="utf-8"))
    snap_path = inputs_path.parent / inputs["snapshot_file"]
    snap = json.loads(snap_path.read_text(encoding="utf-8"))
    W = float(inputs["batchKg"])
    dm = inputs["animal"]["dryMatterBasis"]
    factor = float(dm["mixDryMatterGPerKg"]) / (float(dm["basisPercent"]) * 10.0)
    reqs = {}
    for raw in inputs["requirements"]:
        reqs[raw["Title"]] = {
            "type": raw["type"],
            "value": float(raw["rawValue"]) * factor,
        }
    snap_by_title = {f["Title"]: f for f in snap["feeds"]}
    limit_by_title = {l["Title"]: l for l in inputs["feedLimits"]}

    feeds = []
    for info in inputs["baseFeedInfo"]:
        t = info["Title"]
        sf = snap_by_title[t]
        lim = limit_by_title[t]
        feeds.append(
            {
                "title": t,
                "price": float(sf["price"]),
                "fp": float(sf["footprint"]),
                "lo": float(lim["low"]),
                "hi": float(lim["high"]),
                "nutrients": {r: float(sf[r]) for r in reqs},
            }
        )
    for m in inputs["minerals"]:
        t = m["Title"]
        lim = limit_by_title[t]
        feeds.append(
            {
                "title": t,
                "price": float(m["price"]["value"]),
                "fp": float(m["footprint"]["value"]),
                "lo": float(lim["low"]),
                "hi": float(lim["high"]),
                "nutrients": {r: float(m["nutrients"][r]) for r in reqs},
            }
        )
    shocks = {s["id"]: s for s in inputs["shocks"]}
    tol_pct = float(inputs["costTolerancePct"]["value"])
    energy_floors = inputs.get("sensitivity", {}).get("energyFloors", [])
    return {
        "W": W,
        "reqs": reqs,
        "feeds": feeds,
        "shocks": shocks,
        "tol_pct": tol_pct,
        "energy_floors": [float(x) for x in energy_floors],
    }


def build_base_constraints(feeds, reqs, W):
    n = len(feeds)
    Aub = []
    bub = []
    Aeq = [np.ones(n)]
    beq = [W]
    for req_name, rr in reqs.items():
        if rr["type"] == "any":
            continue
        coeff = np.array([f["nutrients"][req_name] for f in feeds], dtype=float)
        if rr["type"] == ">":
            Aub.append(-coeff)
            bub.append(-rr["value"] * W)
        elif rr["type"] == "<":
            Aub.append(coeff)
            bub.append(rr["value"] * W)
        elif rr["type"] == "=":
            Aeq.append(coeff)
            beq.append(rr["value"] * W)
    bounds = [(f["lo"] / 100.0 * W, f["hi"] / 100.0 * W) for f in feeds]
    return Aub, bub, Aeq, beq, bounds


def solve_min_change_lp(price, ref_x, Aub, bub, Aeq, beq, bounds, cost_limit, W):
    n = len(price)
    N = 2 * n
    cc = np.r_[np.zeros(n), np.ones(n)]
    A2 = [np.r_[row, np.zeros(n)] for row in Aub]
    b2 = list(bub)
    A2.append(np.r_[price, np.zeros(n)])
    b2.append(cost_limit)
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
    return solve_lp_opt(cc, A2, b2, Aeq2, beq, list(bounds) + [(0.0, None)] * n), (
        cc,
        A2,
        b2,
        Aeq2,
        beq,
        list(bounds) + [(0.0, None)] * n,
    )


def solve_full_design(feeds, reqs, shocks, W, tol_pct):
    """Solve 3 starting rations + all 6 start x shock pairs independently."""
    titles = [f["title"] for f in feeds]
    base_price = np.array([f["price"] for f in feeds], dtype=float)
    fp_vec = np.array([f["fp"] for f in feeds], dtype=float)
    Aub, bub, Aeq, beq, base_bounds = build_base_constraints(feeds, reqs, W)

    r_cost = solve_lp_opt(base_price, Aub, bub, Aeq, beq, base_bounds)
    r_fp = solve_lp_opt(fp_vec, Aub, bub, Aeq, beq, base_bounds)
    starts = {}
    starts["MIN_COST"] = {
        "r": r_cost,
        "c": base_price,
        "Aub": Aub,
        "bub": bub,
        "Aeq": Aeq,
        "beq": beq,
        "bounds": base_bounds,
        "fp": float(fp_vec @ r_cost.x) if r_cost.success else None,
        "cost": float(base_price @ r_cost.x) if r_cost.success else None,
    }
    starts["MIN_FOOTPRINT"] = {
        "r": r_fp,
        "c": fp_vec,
        "Aub": Aub,
        "bub": bub,
        "Aeq": Aeq,
        "beq": beq,
        "bounds": base_bounds,
        "fp": float(fp_vec @ r_fp.x) if r_fp.success else None,
        "cost": float(base_price @ r_fp.x) if r_fp.success else None,
    }
    if r_cost.success and r_fp.success:
        mid_cap = (starts["MIN_COST"]["fp"] + starts["MIN_FOOTPRINT"]["fp"]) / 2.0
        Aub_m = list(Aub) + [fp_vec]
        bub_m = list(bub) + [mid_cap]
        r_mid = solve_lp_opt(base_price, Aub_m, bub_m, Aeq, beq, base_bounds)
        starts["INTERMEDIATE"] = {
            "r": r_mid,
            "c": base_price,
            "Aub": Aub_m,
            "bub": bub_m,
            "Aeq": Aeq,
            "beq": beq,
            "bounds": base_bounds,
            "fp": float(fp_vec @ r_mid.x) if r_mid.success else None,
            "cost": float(base_price @ r_mid.x) if r_mid.success else None,
            "cap": mid_cap,
        }
    else:
        starts["INTERMEDIATE"] = {
            "r": None,
            "c": base_price,
            "Aub": Aub,
            "bub": bub,
            "Aeq": Aeq,
            "beq": beq,
            "bounds": base_bounds,
            "fp": None,
            "cost": None,
            "cap": None,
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
                pairs[(start_id, shock_id)] = {
                    "feasible": False,
                    "min_cost": None,
                    "min_change": None,
                }
                continue
            ref_x = st["r"].x
            cap = st["fp"]
            Aub_s = list(Aub) + [fp_vec]
            bub_s = list(bub) + [cap]

            # Unchanged compliance check
            unchanged_cost = float(price @ ref_x)
            unchanged_bounds_ok = all(
                bounds[i][0] - 1e-4 <= ref_x[i] <= bounds[i][1] + 1e-4
                for i in range(len(feeds))
            )
            unchanged_nutr_ok = all(
                float(a @ ref_x) <= b + 1e-3 for a, b in zip(Aub_s, bub_s)
            )

            r_mc = solve_lp_opt(price, Aub_s, bub_s, Aeq, beq, bounds)
            if not r_mc.success:
                pairs[(start_id, shock_id)] = {
                    "feasible": False,
                    "unchanged_cost": unchanged_cost,
                    "unchanged_compliant": unchanged_bounds_ok and unchanged_nutr_ok,
                    "min_cost": None,
                    "min_change": None,
                }
                continue
            mc_cost = float(price @ r_mc.x)
            mc_change = float(np.abs(r_mc.x - ref_x).sum())
            mc_span, _ = optimal_face_span(price, r_mc, Aub_s, bub_s, Aeq, beq, bounds)
            mc_change_range = None
            if mc_span > 1e-3:
                mc_change_range = min_max_change_on_optimal_face(
                    price, r_mc, ref_x, Aub_s, bub_s, Aeq, beq, bounds
                )

            cost_limit = mc_cost * (1.0 + tol_pct / 100.0)
            r_mch, mch_prob = solve_min_change_lp(
                price, ref_x, Aub_s, bub_s, Aeq, beq, bounds, cost_limit, W
            )
            mch_cost = float(price @ r_mch.x[: len(feeds)]) if r_mch.success else None
            mch_change = (
                float(np.abs(r_mch.x[: len(feeds)] - ref_x).sum())
                if r_mch.success
                else None
            )
            mch_span = 0.0
            if r_mch.success:
                mch_span, _ = optimal_face_span(
                    mch_prob[0],
                    r_mch,
                    mch_prob[1],
                    mch_prob[2],
                    mch_prob[3],
                    mch_prob[4],
                    mch_prob[5],
                )

            pairs[(start_id, shock_id)] = {
                "feasible": True,
                "unchanged_cost": unchanged_cost,
                "unchanged_compliant": unchanged_bounds_ok and unchanged_nutr_ok,
                "min_cost": {
                    "r": r_mc,
                    "cost": mc_cost,
                    "change": mc_change,
                    "span": mc_span,
                    "change_range": mc_change_range,
                },
                "min_change": {
                    "r": r_mch,
                    "cost": mch_cost,
                    "cost_limit": cost_limit,
                    "change": mch_change,
                    "span": mch_span,
                },
            }
    return starts, pairs


def main() -> int:
    args = sys.argv[1:]
    xlsx_path = DEFAULT_XLSX
    inputs_arg = None
    i = 0
    while i < len(args):
        if args[i] == "--inputs" and i + 1 < len(args):
            inputs_arg = Path(args[i + 1]).resolve()
            i += 2
        else:
            xlsx_path = Path(args[i]).resolve()
            i += 1
    inputs_path = inputs_arg if inputs_arg else (xlsx_path.parent / "inputs.json")
    if not inputs_path.exists():
        raise AssertionError(f"inputs.json not found at {inputs_path}")

    model = load_model_from_json(inputs_path)
    W = model["W"]
    feeds = model["feeds"]
    titles = [f["title"] for f in feeds]
    reqs = model["reqs"]
    shocks = model["shocks"]
    tol_pct = model["tol_pct"]

    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    if wb.sheetnames != [
        "Inputs",
        "Scenarios",
        "Cases",
        "Compositions",
        "Checks",
        "Sources",
        "Sensitivity",
    ]:
        raise AssertionError(f"wrong sheets {wb.sheetnames}")

    cases_rows, _ = table(wb["Cases"], "case_id")
    cases = {norm(r["case_id"]): r for r in cases_rows}
    comps_rows, _ = table(wb["Compositions"], "case_id")
    comps = {norm(r["case_id"]): r for r in comps_rows}
    if len(cases) != 21 or len(comps) != 21:
        raise AssertionError("expected exactly 21 cases and compositions")

    # Solve main 21 independently from JSON
    starts, pairs = solve_full_design(feeds, reqs, shocks, W, tol_pct)

    checked = 0
    alt_optima = []
    # Check 3 starting rations
    for start_id in STARTS:
        cid = f"START_{start_id}"
        case = cases[cid]
        st = starts[start_id]
        if st["r"] is None or not st["r"].success:
            if norm(case["status"]) not in {"infeasible", "invalid"}:
                raise AssertionError(f"{cid}: scipy infeasible but workbook says {case['status']}")
            checked += 1
            continue
        x_given = np.array([num(comps[cid][t], f"{cid}/{t}") for t in titles])
        expected_obj = float(st["c"] @ st["r"].x)
        wb_obj = float(st["c"] @ x_given)
        if not close(expected_obj, wb_obj):
            raise AssertionError(f"{cid}: objective mismatch {expected_obj} vs {wb_obj}")
        span, _ = optimal_face_span(
            st["c"], st["r"], st["Aub"], st["bub"], st["Aeq"], st["beq"], st["bounds"]
        )
        if span > 1e-3:
            alt_optima.append((cid, span, None))
        elif not np.allclose(st["r"].x, x_given, atol=2e-2, rtol=1e-6):
            raise AssertionError(f"{cid}: composition differs on unique optimum")
        checked += 1

    # Check 18 scenario cases
    for start_id in STARTS:
        for shock_id in shocks:
            pdata = pairs[(start_id, shock_id)]
            # UNCHANGED
            u_cid = f"START_{start_id}__{shock_id}__UNCHANGED"
            u_case = cases[u_cid]
            if not close(pdata["unchanged_cost"], num(u_case["cost_eur_per_t"], f"{u_cid} cost")):
                raise AssertionError(f"{u_cid}: unchanged cost mismatch")
            if bool(u_case["compliant"]) != bool(pdata["unchanged_compliant"]):
                raise AssertionError(
                    f"{u_cid}: unchanged compliant {u_case['compliant']} != {pdata['unchanged_compliant']}"
                )
            checked += 1

            # MIN_COST
            mc_cid = f"START_{start_id}__{shock_id}__MIN_COST"
            mc_case = cases[mc_cid]
            if not pdata["feasible"]:
                if norm(mc_case["status"]) not in {"infeasible", "invalid"}:
                    raise AssertionError(f"{mc_cid}: scipy infeasible but workbook says {mc_case['status']}")
            else:
                mc = pdata["min_cost"]
                if not close(mc["cost"], num(mc_case["cost_eur_per_t"], f"{mc_cid} cost")):
                    raise AssertionError(
                        f"{mc_cid}: min-cost mismatch {mc['cost']} vs {mc_case['cost_eur_per_t']}"
                    )
                if mc["span"] > 1e-3:
                    alt_optima.append((mc_cid, mc["span"], mc["change_range"]))
                    lo_c, hi_c = mc["change_range"]
                    wb_chg = num(mc_case["absolute_change_kg_per_t"], f"{mc_cid} change")
                    if not (lo_c - 1e-2 <= wb_chg <= hi_c + 1e-2):
                        raise AssertionError(
                            f"{mc_cid}: workbook change {wb_chg} outside optimal-face range [{lo_c}, {hi_c}]"
                        )
                else:
                    x_given = np.array([num(comps[mc_cid][t], f"{mc_cid}/{t}") for t in titles])
                    if not np.allclose(mc["r"].x, x_given, atol=2e-2, rtol=1e-6):
                        raise AssertionError(f"{mc_cid}: composition differs on unique optimum")
            checked += 1

            # MIN_CHANGE
            mch_cid = f"START_{start_id}__{shock_id}__MIN_CHANGE"
            mch_case = cases[mch_cid]
            if not pdata["feasible"] or not pdata["min_change"]["r"].success:
                if norm(mch_case["status"]) not in {"infeasible", "invalid"}:
                    raise AssertionError(f"{mch_cid}: scipy infeasible but workbook says {mch_case['status']}")
            else:
                mch = pdata["min_change"]
                wb_chg = num(mch_case["absolute_change_kg_per_t"], f"{mch_cid} change")
                if not close(mch["change"], wb_chg, tol=1e-3):
                    raise AssertionError(
                        f"{mch_cid}: min-change mismatch {mch['change']} vs {wb_chg}"
                    )
                if mch["cost"] > mch["cost_limit"] + EPS:
                    raise AssertionError(f"{mch_cid}: scipy min-change exceeded cost cap")
                if mch["span"] > 1e-3:
                    alt_optima.append((mch_cid, mch["span"], None))
                else:
                    x_given = np.array([num(comps[mch_cid][t], f"{mch_cid}/{t}") for t in titles])
                    if not np.allclose(mch["r"].x[: len(feeds)], x_given, atol=2e-2, rtol=1e-6):
                        raise AssertionError(f"{mch_cid}: composition differs on unique optimum")
            checked += 1

    print(f"independent scipy checks (built from {inputs_path.name}): {checked}/21 passed")
    print(f"main-21 alternative-optimum coordinate spans > 0.001 kg: {len(alt_optima)}")
    for cid, span, crange in alt_optima:
        if crange is not None:
            print(
                f"  ALT {cid}: max coord span={span:.4f} kg; L1 change range=[{crange[0]:.3f}, {crange[1]:.3f}] kg/t (moved=[{crange[0]/2:.3f}, {crange[1]/2:.3f}])"
            )
        else:
            print(f"  ALT {cid}: max coord span={span:.4f} kg")

    # ---- Verify ME 3000 / 3100 full-design pairs when configured ----------
    sens_rows, _ = table(wb["Sensitivity"], "sensitivity_id")
    sens_by_id = {norm(r["sensitivity_id"]): r for r in sens_rows}
    if model["energy_floors"]:
        ef_checked = 0
        ef_alt = []
        for floor in model["energy_floors"]:
            floor_int = int(round(floor))
            ef_reqs = {
                k: ({"type": ">", "value": floor} if k == "MEswine" else v)
                for k, v in reqs.items()
            }
            ef_starts, ef_pairs = solve_full_design(feeds, ef_reqs, shocks, W, tol_pct)
            print(f"\n--- Independent scipy ME {floor_int} kcal/kg ---")
            for s_id in STARTS:
                st = ef_starts[s_id]
                if st["r"] is not None and st["r"].success:
                    print(
                        f"  START_{s_id}: cost={st['cost']:.2f} EUR/t, fp={st['fp']:.2f} kg CO2e/t"
                    )
                else:
                    print(f"  START_{s_id}: INFEASIBLE")
            for start_id in STARTS:
                for shock_id in shocks:
                    pdata = ef_pairs[(start_id, shock_id)]
                    mc_sid = f"SENS_ENERGY_{floor_int}__START_{start_id}__{shock_id}__MIN_COST"
                    mch_sid = f"SENS_ENERGY_{floor_int}__START_{start_id}__{shock_id}__MIN_CHANGE"
                    if mc_sid not in sens_by_id or mch_sid not in sens_by_id:
                        raise AssertionError(f"missing sensitivity rows {mc_sid} / {mch_sid}")
                    wb_mc = sens_by_id[mc_sid]
                    wb_mch = sens_by_id[mch_sid]
                    if not pdata["feasible"]:
                        if norm(wb_mc["status"]) != "infeasible" or norm(wb_mch["status"]) != "infeasible":
                            raise AssertionError(
                                f"ME {floor_int} {start_id} {shock_id}: scipy infeasible but workbook says {wb_mc['status']}/{wb_mch['status']}"
                            )
                        print(f"  {start_id} x {shock_id}: INFEASIBLE")
                    else:
                        mc = pdata["min_cost"]
                        mch = pdata["min_change"]
                        if not close(mc["cost"], num(wb_mc["cost_eur_per_t"], mc_sid)):
                            raise AssertionError(f"{mc_sid}: cost mismatch")
                        if not close(mch["change"], num(wb_mch["absolute_change_kg_per_t"], mch_sid), tol=1e-3):
                            raise AssertionError(f"{mch_sid}: min-change mismatch")
                        if mc["span"] > 1e-3:
                            ef_alt.append((mc_sid, mc["span"], mc["change_range"]))
                            lo_c, hi_c = mc["change_range"]
                            wb_mc_chg = num(wb_mc["absolute_change_kg_per_t"], mc_sid)
                            if not (lo_c - 1e-2 <= wb_mc_chg <= hi_c + 1e-2):
                                raise AssertionError(f"{mc_sid}: change outside optimal-face range")
                        else:
                            if not close(mc["change"], num(wb_mc["absolute_change_kg_per_t"], mc_sid), tol=1e-2):
                                raise AssertionError(f"{mc_sid}: change mismatch")
                        if mch["span"] > 1e-3:
                            ef_alt.append((mch_sid, mch["span"], None))
                        red = mc["change"] - mch["change"]
                        red_pct = (red / mc["change"] * 100.0) if mc["change"] > 1e-3 else 0.0
                        extra = mch["cost"] - mc["cost"]
                        extra_pct = (extra / mc["cost"] * 100.0) if mc["cost"] > 0 else 0.0
                        print(
                            f"  {start_id} x {shock_id}: min_cost={mc['change']:.2f} (moved {mc['change']/2:.2f}) -> min_change={mch['change']:.2f} (moved {mch['change']/2:.2f}), red={red:.2f} kg/t ({red_pct:.2f}%), extra={extra:.2f} EUR/t ({extra_pct:.2f}%)"
                        )
                    ef_checked += 1
        print(f"energy-floor pairs verified independently: {ef_checked}/{len(model['energy_floors']) * 6} passed")
        print(f"energy-floor alternative-optimum spans > 0.001 kg: {len(ef_alt)}")
        for cid, span, crange in ef_alt:
            if crange is not None:
                print(
                    f"  ALT {cid}: max coord span={span:.4f} kg; L1 change range=[{crange[0]:.3f}, {crange[1]:.3f}] kg/t (moved=[{crange[0]/2:.3f}, {crange[1]/2:.3f}])"
                )
            else:
                print(f"  ALT {cid}: max coord span={span:.4f} kg")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
