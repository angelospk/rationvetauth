# Recoverable ration study snapshot — October 2026

This folder is a frozen research input snapshot. It is not a production price
feed. The raw European Commission responses and the public nutrient records are
kept beside the normalized prices so that the aggregation can be reproduced.

## Aggregation rule

- Greek cereals use **Ioannina**, **Price at farm gate**, and the average of all
  weekly October records.
- Soybean meal and sunflower meal use **Bologna**, **DELFIRST**, and all weekly
  October records. The soybean meal row is restricted to **40–50% protein**.
- Peas use the October monthly **Feed**, **Bologna**, **DELFIRST** record.
- All prices are converted from EUR/tonne to EUR/kg by dividing by 1,000.
- The crop endpoint has no unit field in its response. The European Commission
  API documentation defines that value as EUR/tonne.

This mixes Greek farm-gate cereal prices with Italian first-delivery prices for
protein feeds. It is acceptable only as a labelled exploratory snapshot. A
supplier quote from Greece should replace the Italian rows for the final paper,
or the paper must include a transport and sensitivity analysis.

The public feed table has no `DEswine` value for sunflower meal. The snapshot
stores that field as missing instead of treating zero as a real energy value.

The snapshot does not freeze mineral prices or the final requirement vector.
Those need a veterinarian or nutritionist check before publication.

The builder refuses to overwrite an existing snapshot. Use `--overwrite` only
when you intentionally refresh the frozen data.

The generated `study-inputs.json` is deterministic. The generation timestamp is
stored only in `manifest.json`.
