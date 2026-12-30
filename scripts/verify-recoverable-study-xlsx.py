#!/usr/bin/env python3
"""Independent check of the PROVISIONAL 21-case recoverable-study workbook.

Reads only the workbook (openpyxl) and recomputes cost, footprint, nutrients,
change and compliance from the Inputs, Scenarios and Compositions sheets, then
compares the results with Cases and Checks. It does not import the solver or
read the runner JSON.

Usage:
  uv run --with openpyxl python scripts/verify-recoverable-study-xlsx.py [xlsx]
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

try:
    import openpyxl
except ImportError as exc:  # pragma: no cover
    raise SystemExit("openpyxl is required: run with `uv run --with openpyxl ...`") from exc

DEFAULT_XLSX = (
    Path(__file__).resolve().parent.parent
    / "data/recoverable-study/2026-10-v2/recoverable-study-21-cases-PROVISIONAL.xlsx"
)
LEGACY_REQ_COLUMN = {
    "DEswine": "DE_kcal_per_kg",
    "CrudeProtein": "crude_protein_g_per_kg",
    "Lysine": "lysine_g_per_kg",
    "Calcium": "calcium_g_per_kg",
    "Phosphorus": "phosphorus_g_per_kg",
    "Sodium": "sodium_g_per_kg",
}
EPS = 1e-6

SHOCK_SLUGS = {
    "Σόγιας - 44": "soy",
    "Σιτάρι (μαλακό)": "wheat",
    "Καλαμπόκι": "maize",
    "Κριθάρι": "barley",
    "Ηλίανθου": "sunflower",
    "Μπιζέλι": "peas",
}


def feed_slug(title: str) -> str:
    return SHOCK_SLUGS.get(title, "shocked")


def close(a: float, b: float, rel: float = 1e-9, abs_tol: float = 1e-6) -> bool:
    return math.isclose(float(a), float(b), rel_tol=rel, abs_tol=abs_tol)


def num(value, label: str) -> float:
    if isinstance(value, bool) or value is None or not isinstance(value, (int, float)):
        raise AssertionError(f"{label}: expected number, got {value!r}")
    return float(value)


def norm(value) -> str:
    return "" if value is None else str(value).strip()


def read_table(ws, first_header: str):
    for row in range(1, ws.max_row + 1):
        if norm(ws.cell(row, 1).value) != first_header:
            continue
        cols = [
            (col, norm(ws.cell(row, col).value))
            for col in range(1, ws.max_column + 1)
            if norm(ws.cell(row, col).value)
        ]
        headers = [header for _, header in cols]
        data = []
        r = row + 1
        while r <= ws.max_row:
            values = [ws.cell(r, col).value for col, _ in cols]
            if all(norm(v) == "" for v in values):
                break
            data.append({headers[i]: values[i] for i in range(len(headers))})
            r += 1
        return data, headers
    raise AssertionError(f"sheet {ws.title}: header {first_header!r} not found")


def main() -> int:
    path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT_XLSX
    if not path.exists():
        raise SystemExit(f"workbook not found: {path}")
    wb = openpyxl.load_workbook(path, data_only=True)
    expected_sheets = [
        "Inputs",
        "Scenarios",
        "Cases",
        "Compositions",
        "Checks",
        "Sources",
        "Sensitivity",
    ]
    if wb.sheetnames != expected_sheets:
        raise AssertionError(f"sheet order/names {wb.sheetnames} != {expected_sheets}")
    for name in expected_sheets:
        if "PROVISIONAL" not in norm(wb[name].cell(1, 1).value):
            raise AssertionError(f"sheet {name} is not marked PROVISIONAL")

    # ---- Inputs -----------------------------------------------------------
    inputs = wb["Inputs"]
    params_rows, _ = read_table(inputs, "Parameter")
    params = {norm(r["Parameter"]): r for r in params_rows}
    batch_kg = num(params["batchKg"]["Value"], "batchKg")
    if batch_kg != 1000:
        raise AssertionError(f"batchKg must be 1000, got {batch_kg}")
    cost_tolerance_pct = num(params["cost_tolerance_pct"]["Value"], "cost_tolerance_pct")
    if cost_tolerance_pct < 0:
        raise AssertionError(f"cost_tolerance_pct must be non-negative, got {cost_tolerance_pct}")
    fp_multiplier = num(
        params["sensitivity_footprint_cap_multiplier"]["Value"],
        "sensitivity_footprint_cap_multiplier",
    )
    if fp_multiplier <= 0:
        raise AssertionError(
            f"sensitivity_footprint_cap_multiplier must be positive, got {fp_multiplier}"
        )

    req_rows, req_headers = read_table(inputs, "Requirement")
    requirements = {}
    for row in req_rows:
        title = norm(row["Requirement"])
        raw = num(row["Raw value"], f"{title} raw")
        factor = num(row["Factor"], f"{title} factor")
        effective = num(row["Effective value"], f"{title} effective")
        if not close(raw * factor, effective, rel=1e-12, abs_tol=1e-9):
            raise AssertionError(f"requirement {title}: raw*factor != effective")
        status = norm(row["Status"])
        if status not in {"sourced", "provisional", "unverified"}:
            raise AssertionError(f"requirement {title}: invalid status {status!r}")
        if norm(row["Type"]) not in {">", "any"}:
            raise AssertionError(f"requirement {title}: unsupported constraint type {row['Type']!r}")
        requirements[title] = {
            "type": norm(row["Type"]),
            "value": effective,
            "unit": norm(row["Effective unit"]),
            "status": status,
        }

    feed_rows, feed_headers = read_table(inputs, "Feed")
    feeds = {}
    feed_order = []
    for row in feed_rows:
        title = norm(row["Feed"])
        feed_order.append(title)
        feed = {
            "price": num(row["Price EUR/kg"], f"{title} price"),
            "footprint": num(row["Footprint kg CO2-eq/kg"], f"{title} footprint"),
            "limit_low": num(row["Limit low %"], f"{title} limit low"),
            "limit_high": num(row["Limit high %"], f"{title} limit high"),
            "nutrients": {},
        }
        for req_title in requirements:
            col = None
            for header in feed_headers:
                if header == req_title or header.startswith(req_title + " "):
                    col = header
                    break
            if col is None:
                raise AssertionError(f"feed {title}: no nutrient column for {req_title}")
            feed["nutrients"][req_title] = num(row[col], f"{title} {req_title}")
        for field in ("Price status", "Footprint status", "Limit status", "Nutrient status"):
            status = norm(row[field])
            if status not in {"sourced", "provisional", "unverified"}:
                raise AssertionError(f"feed {title}: invalid status {status!r} in {field}")
        feeds[title] = feed

    shock_rows, _ = read_table(inputs, "Shock")
    shocks = {}
    for row in shock_rows:
        sid = norm(row["Shock"])
        entry = shocks.setdefault(
            sid, {"type": norm(row["Type"]), "feed": norm(row["Feed"]), "params": {}}
        )
        entry["params"][norm(row["Parameter"])] = num(row["Value"], f"{sid} {norm(row['Parameter'])}")
    price_multiplier = shocks["PRICE_SHOCK"]["params"]["price_multiplier"]
    target_feed = shocks["PRICE_SHOCK"]["feed"]
    avail_feed = shocks["AVAILABILITY_SHOCK"]["feed"]
    if avail_feed != target_feed:
        raise AssertionError("price and availability shocks do not target the same feed")
    avail_effective_pct = shocks["AVAILABILITY_SHOCK"]["params"][
        "effective_max_inclusion_pct"
    ]
    avail_baseline_pct = shocks["AVAILABILITY_SHOCK"]["params"]["baseline_limit_pct"]
    avail_factor = shocks["AVAILABILITY_SHOCK"]["params"]["rule_factor"]
    if not close(avail_baseline_pct * avail_factor, avail_effective_pct, abs_tol=1e-9):
        raise AssertionError("availability effective cap != baseline * factor")
    if target_feed not in feeds:
        raise AssertionError(f"shock feed {target_feed} not in Inputs feeds")
    target_slug = feed_slug(target_feed)

    # ---- Scenarios (case metadata) ---------------------------------------
    scenario_rows, _ = read_table(wb["Scenarios"], "case_id")
    metadata = {}
    for row in scenario_rows:
        cid = norm(row["case_id"])
        metadata[cid] = {
            "start_ration": norm(row["start_ration"]),
            "shock": norm(row["shock"]),
            "response": norm(row["response"]),
        }
    if len(metadata) != 21 or len(scenario_rows) != 21:
        raise AssertionError(f"Scenarios must define exactly 21 cases, got {len(scenario_rows)}")
    if len(set(metadata)) != 21:
        raise AssertionError("duplicate case ids in Scenarios")

    # ---- Compositions -----------------------------------------------------
    comp_rows, comp_headers = read_table(wb["Compositions"], "case_id")
    if len(comp_rows) != 21:
        raise AssertionError(f"Compositions must have 21 rows, got {len(comp_rows)}")
    comp_by_id = {norm(r["case_id"]): r for r in comp_rows}
    if list(comp_by_id.keys()) != list(metadata.keys()):
        # IDs must be the same (order is not required for arithmetic, but check membership)
        if set(comp_by_id) != set(metadata):
            raise AssertionError("Compositions case ids differ from Scenarios")
    for title in feed_order:
        if title not in comp_headers:
            raise AssertionError(f"Compositions missing feed column {title}")
    starting_ids = [
        cid for cid, meta in metadata.items() if meta["response"] == "STARTING"
    ]
    if len(starting_ids) != 3:
        raise AssertionError(f"expected 3 starting cases, got {len(starting_ids)}")
    start_by_name = {
        metadata[cid]["start_ration"]: cid for cid in starting_ids
    }
    if set(start_by_name) != {"MIN_COST", "MIN_FOOTPRINT", "INTERMEDIATE"}:
        raise AssertionError(f"unexpected starting rations: {start_by_name}")

    def composition_amounts(cid: str):
        row = comp_by_id[cid]
        values = [row[t] for t in feed_order]
        if all(norm(v) == "" for v in values):
            return None
        return [num(v, f"composition {cid} {feed_order[i]}") for i, v in enumerate(values)]

    start_footprints = {}
    for start_name, cid in start_by_name.items():
        amounts = composition_amounts(cid)
        if amounts is None:
            raise AssertionError(f"starting case {cid} has no composition")
        start_footprints[start_name] = sum(
            feeds[t]["footprint"] * amounts[i] for i, t in enumerate(feed_order)
        )
    midpoint_cap = (
        start_footprints["MIN_COST"] + start_footprints["MIN_FOOTPRINT"]
    ) / 2

    # ---- Cases sheet ------------------------------------------------------
    case_rows, case_headers = read_table(wb["Cases"], "case_id")
    if len(case_rows) != 21:
        raise AssertionError(f"Cases must have exactly 21 rows, got {len(case_rows)}")
    cases = {norm(r["case_id"]): r for r in case_rows}
    if set(cases) != set(metadata):
        raise AssertionError("Cases ids differ from Scenarios")

    # Map min-cost re-optimisation per start/shock for cost references.
    min_cost_by_key = {}
    for cid, meta in metadata.items():
        if meta["response"] == "MIN_COST":
            min_cost_by_key[(meta["start_ration"], meta["shock"])] = cases[cid]

    checks_rows, _ = read_table(wb["Checks"], "case_id")
    checks_by_case: dict[str, list[dict]] = {}
    for row in checks_rows:
        checks_by_case.setdefault(norm(row["case_id"]), []).append(row)

    def check_row(cid: str, name: str, group: str | None = None):
        for row in checks_by_case.get(cid, []):
            if norm(row["check"]) == name and (
                group is None or norm(row["group"]) == group
            ):
                return row
        return None

    verified = 0
    for cid, meta in metadata.items():
        case = cases[cid]
        start_ration = meta["start_ration"]
        shock = meta["shock"]
        response = meta["response"]
        status = norm(case["status"])
        comp_status = norm(comp_by_id[cid]["status"])
        if status != comp_status:
            raise AssertionError(f"{cid}: Cases status {status!r} != Compositions {comp_status!r}")
        amounts = composition_amounts(cid)
        if amounts is None:
            if status not in {"infeasible", "invalid"}:
                raise AssertionError(f"{cid}: blank composition but status {status!r}")
            if case["compliant"] not in (False, None):
                raise AssertionError(f"{cid}: infeasible case must not be compliant")
            reason = norm(case["reason"])
            if not reason:
                raise AssertionError(f"{cid}: infeasible case has no reason")
            solve_row = check_row(cid, "solver_status", "solve")
            if solve_row is None:
                raise AssertionError(f"{cid}: infeasible case has no solve check row")
            if norm(solve_row["detail"]) != reason or solve_row["ok"] is not False:
                raise AssertionError(f"{cid}: solve check row does not match status/reason")
            continue

        # Solved / evaluated cases
        if status not in {"optimal", "unchanged"}:
            raise AssertionError(f"{cid}: composition present but status {status!r}")
        total = sum(amounts)
        if not close(total, batch_kg, abs_tol=1e-6):
            raise AssertionError(f"{cid}: composition sums to {total}, not 1000 kg")
        if not close(num(comp_by_id[cid]["total_kg"], f"{cid} total_kg"), total, abs_tol=1e-6):
            raise AssertionError(f"{cid}: Compositions total_kg mismatch")
        if not close(num(case["batch_mass_kg"], f"{cid} batch_mass"), total, abs_tol=1e-6):
            raise AssertionError(f"{cid}: Cases batch_mass_kg mismatch")

        is_price_shock = shock == "PRICE_SHOCK"
        expected_basis = (
            f"{target_slug}_plus_{round((price_multiplier - 1) * 100)}pct" if is_price_shock else "base"
        )
        if norm(case["price_basis"]) != expected_basis:
            raise AssertionError(f"{cid}: price_basis {case['price_basis']!r} != {expected_basis}")
        prices = {}
        for title in feed_order:
            p = feeds[title]["price"]
            if is_price_shock and title == target_feed:
                p *= price_multiplier
            prices[title] = p

        expected_cost = sum(
            prices[t] * amounts[i] for i, t in enumerate(feed_order)
        ) * 1000 / batch_kg
        if not close(num(case["cost_eur_per_t"], f"{cid} cost"), expected_cost):
            raise AssertionError(
                f"{cid}: cost {case['cost_eur_per_t']} != recomputed {expected_cost}"
            )

        expected_footprint = sum(
            feeds[t]["footprint"] * amounts[i] for i, t in enumerate(feed_order)
        )
        if not close(
            num(case["footprint_kg_co2e_per_t"], f"{cid} footprint"),
            expected_footprint,
        ):
            raise AssertionError(
                f"{cid}: footprint {case['footprint_kg_co2e_per_t']} != recomputed {expected_footprint}"
            )

        achieved = {}
        nutrients_ok = True
        for req_title, req in requirements.items():
            value = sum(
                feeds[t]["nutrients"][req_title] * amounts[i]
                for i, t in enumerate(feed_order)
            ) / batch_kg
            achieved[req_title] = value
            ok = (
                True
                if req["type"] == "any"
                else value >= req["value"] - EPS * max(1, abs(req["value"]))
            )
            nutrients_ok = nutrients_ok and ok
            col = next(
                (
                    header
                    for header in case_headers
                    if header == f"{req_title}_achieved"
                    or header.startswith(f"{req_title}_")
                ),
                LEGACY_REQ_COLUMN.get(req_title),
            )
            if col is None:
                raise AssertionError(f"Cases has no achieved column for {req_title}")
            if not close(num(case[col], f"{cid} {col}"), value):
                raise AssertionError(
                    f"{cid}: achieved {req_title} {case[col]} != recomputed {value}"
                )
            chk = check_row(cid, req_title, "nutrient")
            if chk is None:
                raise AssertionError(f"{cid}: missing Checks nutrient row {req_title}")
            if not close(num(chk["target"], f"{cid} {req_title} target"), req["value"]):
                raise AssertionError(f"{cid}: Checks target mismatch for {req_title}")
            if not close(num(chk["achieved"], f"{cid} {req_title} achieved"), value):
                raise AssertionError(f"{cid}: Checks achieved mismatch for {req_title}")
            expected_check_ok = None if req["type"] == "any" else ok
            if chk["ok"] is not expected_check_ok:
                raise AssertionError(f"{cid}: Checks ok mismatch for {req_title}")
        if case["nutrients_ok"] is not nutrients_ok:
            raise AssertionError(f"{cid}: Cases nutrients_ok mismatch")

        # Change from the starting composition of the same start ration.
        start_cid = start_by_name[start_ration]
        start_amounts = composition_amounts(start_cid)
        assert start_amounts is not None
        absolute_change = sum(
            abs(amounts[i] - start_amounts[i]) for i in range(len(feed_order))
        )
        moved = absolute_change / 2
        if not close(
            num(case["absolute_change_kg_per_t"], f"{cid} change"),
            absolute_change,
            abs_tol=1e-6,
        ):
            raise AssertionError(
                f"{cid}: absolute change {case['absolute_change_kg_per_t']} != recomputed {absolute_change}"
            )
        if not close(
            num(case["moved_kg_per_t"], f"{cid} moved"),
            moved,
            abs_tol=1e-6,
        ):
            raise AssertionError(f"{cid}: moved kg {case['moved_kg_per_t']} != recomputed {moved}")
        if response == "STARTING" or response == "UNCHANGED":
            if not close(absolute_change, 0.0, abs_tol=1e-6):
                raise AssertionError(f"{cid}: {response} mix must not change")
        if response != "STARTING":
            same = all(
                abs(amounts[i] - start_amounts[i]) <= 1e-6
                for i in range(len(feed_order))
            )
            if case["same_as_start"] is not same:
                raise AssertionError(f"{cid}: same_as_start flag mismatch")
        elif case["same_as_start"] not in (None, ""):
            raise AssertionError(f"{cid}: starting row should have blank same_as_start")

        # Footprint cap: starting min-cost/min-footprint have none; intermediate has
        # midpoint; every scenario response is capped at its starting footprint.
        if response == "STARTING":
            expected_cap = midpoint_cap if start_ration == "INTERMEDIATE" else None
        else:
            expected_cap = start_footprints[start_ration]
        actual_cap = case["footprint_cap_kg_co2e_per_t"]
        if expected_cap is None:
            if actual_cap not in (None, ""):
                raise AssertionError(f"{cid}: expected no footprint cap, got {actual_cap}")
            footprint_ok = True
        else:
            if not close(num(actual_cap, f"{cid} footprint cap"), expected_cap):
                raise AssertionError(
                    f"{cid}: footprint cap {actual_cap} != recomputed {expected_cap}"
                )
            footprint_ok = expected_footprint <= expected_cap + EPS * max(1, abs(expected_cap))
        if case["footprint_ok"] is not footprint_ok:
            raise AssertionError(f"{cid}: footprint_ok mismatch")
        fp_check = check_row(cid, "footprint_cap", "constraint")
        if fp_check is None:
            raise AssertionError(f"{cid}: missing footprint_cap check row")
        if fp_check["ok"] is not footprint_ok:
            raise AssertionError(f"{cid}: Checks footprint_cap ok mismatch")

        # Inclusion limits under the scenario.
        scenario_limits = {}
        for title in feed_order:
            high = feeds[title]["limit_high"]
            if shock == "AVAILABILITY_SHOCK" and title == target_feed:
                high = avail_effective_pct
            scenario_limits[title] = (feeds[title]["limit_low"], high)
        bounds_ok = True
        for i, title in enumerate(feed_order):
            pct = amounts[i] / batch_kg * 100
            low, high = scenario_limits[title]
            if pct < low - EPS * 100 or pct > high + EPS * 100:
                bounds_ok = False
        max_pct = scenario_limits[target_feed][1]
        max_col = f"{target_slug}_max_pct" if f"{target_slug}_max_pct" in case_headers else "soy_max_pct"
        kg_col = f"{target_slug}_kg_per_t" if f"{target_slug}_kg_per_t" in case_headers else "soy_kg_per_t"
        share_col = f"{target_slug}_share_pct" if f"{target_slug}_share_pct" in case_headers else "soy_share_pct"
        within_col = f"{target_slug}_within_limit" if f"{target_slug}_within_limit" in case_headers else "soy_within_limit"
        if not close(num(case[max_col], f"{cid} {max_col}"), max_pct, abs_tol=0):
            raise AssertionError(f"{cid}: {max_col} mismatch")
        target_kg = amounts[feed_order.index(target_feed)]
        if not close(num(case[kg_col], f"{cid} {kg_col}"), target_kg, abs_tol=1e-6):
            raise AssertionError(f"{cid}: {kg_col} mismatch")
        if not close(
            num(case[share_col], f"{cid} {share_col}"), target_kg / batch_kg * 100
        ):
            raise AssertionError(f"{cid}: {share_col} mismatch")
        target_ok = target_kg <= max_pct / 100 * batch_kg + EPS
        if case[within_col] is not target_ok:
            raise AssertionError(f"{cid}: {within_col} mismatch")
        if case["feed_bounds_ok"] is not bounds_ok:
            raise AssertionError(f"{cid}: feed_bounds_ok mismatch")
        limit_check_name = f"{target_slug}_limit"
        target_check = check_row(cid, limit_check_name, "constraint") or check_row(cid, "soy_limit", "constraint")
        if target_check is None or target_check["ok"] is not target_ok:
            raise AssertionError(f"{cid}: {limit_check_name} check mismatch")
        mass_check = check_row(cid, "batch_mass", "constraint")
        if mass_check is None or mass_check["ok"] is not True:
            raise AssertionError(f"{cid}: batch_mass check mismatch")

        # Cost ceiling for minimum-change responses.
        cost_cap_ok = True
        cost_limit = None
        if response == "MIN_CHANGE":
            min_cost_case = min_cost_by_key[(start_ration, shock)]
            if norm(min_cost_case["status"]) == "optimal":
                min_cost = num(
                    min_cost_case["cost_eur_per_t"], f"{cid} min-cost reference"
                )
                cost_limit = min_cost * (1 + cost_tolerance_pct / 100)
                if case["cost_limit_eur_per_t"] in (None, ""):
                    raise AssertionError(f"{cid}: min-change missing cost limit")
                if not close(
                    num(case["cost_limit_eur_per_t"], f"{cid} cost limit"),
                    cost_limit,
                ):
                    raise AssertionError(
                        f"{cid}: cost limit {case['cost_limit_eur_per_t']} != {cost_limit}"
                    )
                cost_cap_ok = expected_cost <= cost_limit + EPS * max(1, abs(cost_limit))
            else:
                raise AssertionError(
                    f"{cid}: min-change is optimal while min-cost is not optimal"
                )
        else:
            if case["cost_limit_eur_per_t"] not in (None, ""):
                raise AssertionError(f"{cid}: unexpected cost limit on {response}")

        compliant = nutrients_ok and footprint_ok and bounds_ok and target_ok and cost_cap_ok
        if case["compliant"] is not compliant:
            raise AssertionError(
                f"{cid}: compliant {case['compliant']} != recomputed {compliant} ({case['compliance_note']})"
            )

        if response == "MIN_CHANGE":
            cap_check = check_row(cid, "cost_cap", "constraint")
            if cap_check is None:
                raise AssertionError(f"{cid}: missing cost_cap check row")
            if not close(
                num(cap_check["target"], f"{cid} cost_cap target"),
                cost_limit,
            ):
                raise AssertionError(f"{cid}: cost_cap target mismatch")
            if not close(
                num(cap_check["achieved"], f"{cid} cost_cap achieved"),
                expected_cost,
            ):
                raise AssertionError(f"{cid}: cost_cap achieved mismatch")
            if cap_check["ok"] is not cost_cap_ok:
                raise AssertionError(f"{cid}: cost_cap ok mismatch")

        verified += 1

    # ---- Optional 6-pair summary table on Cases ---------------------------
    try:
        pair_rows, _ = read_table(wb["Cases"], "pair_id")
    except AssertionError:
        pair_rows = []
    if pair_rows:
        if len(pair_rows) != 6:
            raise AssertionError(f"Cases pair summary must have 6 rows, got {len(pair_rows)}")
        for prow in pair_rows:
            sr = norm(prow["start_ration"])
            sh = norm(prow["shock"])
            mc_case = cases[f"START_{sr}__{sh}__MIN_COST"]
            mch_case = cases[f"START_{sr}__{sh}__MIN_CHANGE"]
            both_ok = (
                norm(mc_case["status"]) == "optimal"
                and norm(mch_case["status"]) == "optimal"
                and mc_case["compliant"] is True
                and mch_case["compliant"] is True
            )
            if both_ok:
                mc_abs = num(mc_case["absolute_change_kg_per_t"], f"{prow['pair_id']} mc_abs")
                mch_abs = num(mch_case["absolute_change_kg_per_t"], f"{prow['pair_id']} mch_abs")
                red_abs = mc_abs - mch_abs
                red_pct = (red_abs / mc_abs * 100) if mc_abs > 1e-3 else None
                extra_cost = num(mch_case["cost_eur_per_t"], f"{prow['pair_id']} mch_cost") - num(
                    mc_case["cost_eur_per_t"], f"{prow['pair_id']} mc_cost"
                )
                if not close(num(prow["min_cost_total_abs_change_kg_per_t"], "pair mc_abs"), mc_abs):
                    raise AssertionError(f"pair {prow['pair_id']}: min_cost_total_abs_change mismatch")
                if not close(num(prow["min_cost_moved_kg_per_t"], "pair mc_moved"), mc_abs / 2):
                    raise AssertionError(f"pair {prow['pair_id']}: min_cost_moved mismatch")
                if not close(num(prow["min_change_total_abs_change_kg_per_t"], "pair mch_abs"), mch_abs):
                    raise AssertionError(f"pair {prow['pair_id']}: min_change_total_abs_change mismatch")
                if not close(num(prow["min_change_moved_kg_per_t"], "pair mch_moved"), mch_abs / 2):
                    raise AssertionError(f"pair {prow['pair_id']}: min_change_moved mismatch")
                if not close(num(prow["reduction_total_abs_change_kg_per_t"], "pair red_abs"), red_abs):
                    raise AssertionError(f"pair {prow['pair_id']}: reduction_total_abs_change mismatch")
                if not close(num(prow["reduction_moved_kg_per_t"], "pair red_moved"), red_abs / 2):
                    raise AssertionError(f"pair {prow['pair_id']}: reduction_moved mismatch")
                if red_pct is not None and not close(num(prow["reduction_pct"], "pair red_pct"), red_pct):
                    raise AssertionError(f"pair {prow['pair_id']}: reduction_pct mismatch")
                if not close(num(prow["extra_cost_eur_per_t"], "pair extra_cost"), extra_cost):
                    raise AssertionError(f"pair {prow['pair_id']}: extra_cost mismatch")
                expected_elig = "yes" if mc_abs >= 10 else "no"
                expected_useful = (
                    "yes" if (expected_elig == "yes" and red_abs >= 10 and red_pct is not None and red_pct >= 25) else "no"
                )
            else:
                expected_elig = "no"
                expected_useful = "no"
            if norm(prow["eligible"]) != expected_elig:
                raise AssertionError(f"pair {prow['pair_id']}: eligible {prow['eligible']!r} != {expected_elig!r}")
            if norm(prow["useful"]) != expected_useful:
                raise AssertionError(f"pair {prow['pair_id']}: useful {prow['useful']!r} != {expected_useful!r}")

    # ---- Sensitivity ids stay outside the 21 ------------------------------
    sens_rows, _ = read_table(wb["Sensitivity"], "sensitivity_id")
    if len(sens_rows) < 36:
        raise AssertionError(f"Sensitivity must have at least 36 extra rows, got {len(sens_rows)}")
    sens_ids = [norm(r["sensitivity_id"]) for r in sens_rows]
    if any(not sid.startswith("SENS_") for sid in sens_ids):
        raise AssertionError("Sensitivity ids must start with SENS_")
    if set(sens_ids) & set(cases):
        raise AssertionError("Sensitivity ids must not appear in Cases")
    if len(set(sens_ids)) != len(sens_ids):
        raise AssertionError("duplicate sensitivity ids")
    # Sensitivity arithmetic where values exist.
    for row in sens_rows:
        status = norm(row["status"])
        if status != "optimal":
            if norm(row["reason"]) == "":
                raise AssertionError(f"sensitivity {row['sensitivity_id']}: missing reason")
            continue
        start = norm(row["start_ration"])
        cost = num(row["cost_eur_per_t"], f"sens {row['sensitivity_id']} cost")
        fp = num(row["footprint_kg_co2e_per_t"], f"sens {row['sensitivity_id']} fp")
        cap_value = row["footprint_cap_kg_co2e_per_t"]
        cap = None if cap_value in (None, "") else num(cap_value, f"sens {row['sensitivity_id']} cap")
        if cap is not None and fp > cap + EPS * max(1, abs(cap)):
            raise AssertionError(f"sensitivity {row['sensitivity_id']}: footprint > cap")
        if norm(row["type"]) == "footprint_cap_plus_5pct":
            if not close(cap, start_footprints[start] * fp_multiplier):
                raise AssertionError(
                    f"sensitivity {row['sensitivity_id']}: cap multiplier mismatch"
                )
        if norm(row["response"]) == "MIN_CHANGE" and row["cost_limit_eur_per_t"] not in (None, ""):
            limit = num(row["cost_limit_eur_per_t"], f"sens {row['sensitivity_id']} limit")
            if cost > limit + EPS * max(1, abs(limit)):
                raise AssertionError(f"sensitivity {row['sensitivity_id']}: cost > limit")

    print(f"workbook: {path}")
    print(f"sheets: {', '.join(wb.sheetnames)}")
    print(f"requirements: {len(requirements)}; feeds: {len(feeds)}")
    print(f"cases: 21 (3 starting + 18 scenario); solved/evaluated verified: {verified}")
    print(f"sensitivity extra rows: {len(sens_rows)} (not counted in 21)")
    print("independent recomputation: OK")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except AssertionError as error:
        print(f"VERIFY FAILED: {error}", file=sys.stderr)
        raise SystemExit(1)
