# Feed-price source research

Checked 27 December 2026. Both sources are primary data published by the
European Commission Directorate-General for Agriculture and Rural Development.
They have a documented JSON API, so the weekly job can use `fetch` instead of
scraping a web page. The API documentation and OpenAPI schema are at
<https://agridata.ec.europa.eu/extensions/API_Documentation/GeneralInfo.html>
and <https://api.tech.ec.europa.eu/agrifood/v3/api-docs>.

## 1. Cereals market prices (best source for maize and barley)

* Endpoint
  <https://api.tech.ec.europa.eu/agrifood/api/cereal/prices?memberStateCodes=EL&productCodes=ORGFOUR%2CMAI&beginDate=01%2F12%2F2026&endDate=27%2F12%2F2026>
* Filter `memberStateCodes=EL` means Greece. `ORGFOUR` is feed barley and
  `MAI` is feed maize. The product catalogue is machine-readable at
  <https://api.tech.ec.europa.eu/agrifood/api/cereal/products>.
* The response is JSON. It reports `beginDate`, `endDate`, a weekly
  `referencePeriod`, market, stage, `price`, and `unit: "TONNES"`. Prices are
  explicitly formatted as EUR, for example the checked response reported
  feed maize at €260.00/t (Ioannina) and €220.00/t (Fthiotida), and feed barley
  at €230.00/t (Grevena) and €245.00/t (Ioannina) for 14–20 December 2026.
* This is suitable for a weekly update. Store the market and stage with the
  value, or aggregate markets with a documented rule. Convert €/t to €/kg by
  dividing by 1,000 only after parsing the EUR symbol and decimal comma.

## 2. Oilseeds and protein crops prices (sunflower seed; protein feed input)

* Endpoint
  <https://api.tech.ec.europa.eu/agrifood/api/oilseeds/prices?memberStateCodes=EL&products=Sunflower%20seed&beginDate=01%2F12%2F2026&endDate=27%2F12%2F2026>
* The product list is machine-readable at
  <https://api.tech.ec.europa.eu/agrifood/api/oilseeds/products>. It includes
  `Soya meal`, `Rapeseed meal`, and `Sunflower seed meal` as well as sunflower
  seed. Change the `products` query value to request those products.
* The checked JSON response had one Greek weekly record for 7–13 December
  2026, `price: "€400.00"`, `product: "Sunflower seed"`, and
  `unit: "national currency/ton"`.
* **Uncertainty:** the API displays the euro symbol in `price`, but the unit
  label says “national currency/ton”. Do not silently treat this as EUR until
  the portal owner confirms that Greece values are euro-denominated. Keep the
  raw price and unit, or use this source only after that check. The response
  also has `marketStage` and `market` set to `Not Defined`, so it is weaker for
  a market-specific user price than the cereal endpoint.

## Recommendation and limits

Use the cereal endpoint now for Greek feed maize and barley. Treat the
oilseed endpoint as a second monitored source for protein/oilseed inputs, with
unit validation and a visible source note. Neither endpoint is a retail bag
price. They are reported market/farm-gate values, so a local supplier quote can
differ. The API can return 404 when no record exists for a selected week.
