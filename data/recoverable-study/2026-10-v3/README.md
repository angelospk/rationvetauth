# Recoverable ration study v3 (PROVISIONAL, exploratory)

This folder contains the v3 protocol inputs and workbook (soft wheat shocks),
locked in `docs/recoverable-study-protocol-v3.md`. The frozen `../2026-10/`
snapshot and `../2026-10-v2/` folder are never edited.

- `inputs.json` is the study input file. All feeds, prices, footprints,
  requirements and baseline caps equal v2; only the shocked ingredient
  (`Σιτάρι (μαλακό)`), shock notes/labels and v3 sensitivity settings differ.
- `study-inputs-v2.json` is an exact copy of the v2 feed snapshot.
- `recoverable-study-21-cases-v3-PROVISIONAL.xlsx` has exactly 21 cases, a
  6-pair summary table, and extra sensitivity rows (including ME 3,000 and
  ME 3,100 full-design pairs). It is exploratory and not for publication.

Run from the repository root:

```bash
bun scripts/run-recoverable-study.ts \
  --inputs data/recoverable-study/2026-10-v3/inputs.json \
  --out data/recoverable-study/2026-10-v3/recoverable-study-21-cases-v3-PROVISIONAL.xlsx
uv run --with openpyxl python scripts/verify-recoverable-study-xlsx.py \
  data/recoverable-study/2026-10-v3/recoverable-study-21-cases-v3-PROVISIONAL.xlsx
uv run --with openpyxl --with scipy python scripts/verify-recoverable-study-v2-independent.py \
  data/recoverable-study/2026-10-v3/recoverable-study-21-cases-v3-PROVISIONAL.xlsx
```
