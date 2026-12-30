# Provisional 21-case study inputs and output

This folder is beside the frozen `../2026-10/` snapshot and never edits it.
Everything here is **PROVISIONAL — not for publication**.

- `inputs.json` — the single replaceable input file for this study: animal
  class/weight range, the requirement vector (raw 90% DM values plus the
  870/900 conversion to as-fed), inclusion limits, mineral feeds (prices,
  footprints, explicit nutrient values including zeros), the fixed availability
  rule, cost tolerance, sensitivity parameters, exclusions and sources. Base
  feed prices, nutrients and footprints are loaded unchanged from
  `../2026-10/study-inputs.json`.
- `recoverable-study-21-cases-PROVISIONAL.xlsx` — generated workbook with
  sheets `Inputs`, `Scenarios`, `Cases` (exactly 21 rows), `Compositions`
  (kg/tonne), `Checks`, `Sources` and `Sensitivity` (36 extra rows, never
  counted in the 21).

## Commands

From the repository root:

```bash
npm run study
# equivalent:
node scripts/run-recoverable-study.ts
# optional:
node scripts/run-recoverable-study.ts --inputs <inputs.json> --out <file.xlsx>
```

Independent check (reopens the workbook with openpyxl, recomputes cost,
footprint, nutrients, change and compliance from `Inputs`, `Scenarios` and
`Compositions`, compares with `Cases` and `Checks`):

```bash
uv run --with openpyxl python scripts/verify-recoverable-study-xlsx.py
```

The same inputs produce the same workbook bytes. The frozen snapshot
`../2026-10/` is read-only.

## Fixed availability rule

Before looking at re-optimisation results, the availability shock cap was fixed
as **50% of the baseline soybean-meal maximum inclusion limit** (0.5 × 30% =
15% of the mix), identical for all three starting rations. It does not bind for
this provisional result (soybean meal is 10.5%); that is reported, not tuned.

See `docs/recoverable-study-results.md` (Greek summary) and
`docs/recoverable-study-plan.md` (protocol and current status).
