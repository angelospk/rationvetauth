# Recoverable ration study v2 (PROVISIONAL)

This folder contains the preregistered-after-exploration v2 protocol inputs and
workbook. The frozen `../2026-10/` snapshot is never edited.

- `inputs.json` is the replaceable study input file.
- `study-inputs-v2.json` copies the frozen study inputs and adds total methionine,
  methionine+cystine, threonine and tryptophan fields from the frozen
  `publicFeeds.json` records. Prices and footprints are unchanged.
- `recoverable-study-21-cases-PROVISIONAL.xlsx` has exactly 21 cases and extra
  sensitivity rows. It is not for publication.

Run from the repository root:

```bash
bun scripts/run-recoverable-study.ts \
  --inputs data/recoverable-study/2026-10-v2/inputs.json \
  --out data/recoverable-study/2026-10-v2/recoverable-study-21-cases-PROVISIONAL.xlsx
uv run --with openpyxl python scripts/verify-recoverable-study-xlsx.py \
  data/recoverable-study/2026-10-v2/recoverable-study-21-cases-PROVISIONAL.xlsx
uv run --with openpyxl --with scipy python scripts/verify-recoverable-study-v2-independent.py \
  data/recoverable-study/2026-10-v2/recoverable-study-21-cases-PROVISIONAL.xlsx
```
