#!/usr/bin/env node

/**
 * Fetch and freeze the public inputs used by the recoverable-ration study.
 *
 * Usage
 *   node scripts/build-recoverable-study-snapshot.mjs --month 2026-10
 *
 * The script keeps the raw API responses beside the normalized study inputs.
 * It uses an explicit month so a rerun does not silently change the study.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const monthArg =
	process.argv.find((arg) => arg.startsWith('--month='))?.split('=')[1] ??
	process.argv[process.argv.indexOf('--month') + 1];
if (!/^\d{4}-\d{2}$/.test(monthArg ?? ''))
	throw new Error('Use --month YYYY-MM, for example --month 2026-10');

const [year, month] = monthArg.split('-').map(Number);
const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
const apiDate = (day) =>
	`${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
const periodStart = `${monthArg}-01`;
const periodEnd = `${monthArg}-${String(lastDay).padStart(2, '0')}`;
const outDir = path.resolve('data', 'recoverable-study', monthArg);
const cerealUrl = `https://api.tech.ec.europa.eu/agrifood/api/cereal/prices?memberStateCodes=EL&productCodes=MAI%2CORGFOUR%2CBLTFOUR&beginDate=${apiDate(1)}&endDate=${apiDate(lastDay)}`;
const oilseedUrl = `https://api.tech.ec.europa.eu/agrifood/api/oilseeds/prices?memberStateCodes=IT&beginDate=${apiDate(1)}&endDate=${apiDate(lastDay)}`;
const cropUrl = `https://api.tech.ec.europa.eu/agrifood/api/oilseeds/crops/prices?memberStateCodes=IT&beginDate=${apiDate(1)}&endDate=${apiDate(lastDay)}`;
const feedsUrl =
	'https://rationvetauth.pockethost.io/api/collections/publicFeeds/records?perPage=200';

async function fetchJson(url) {
	const response = await fetch(url, { headers: { accept: 'application/json' } });
	if (!response.ok) throw new Error(`${response.status} for ${url}`);
	return response.json();
}

const [cereals, oilseeds, crops, feedResponse] = await Promise.all([
	fetchJson(cerealUrl),
	fetchJson(oilseedUrl),
	fetchJson(cropUrl),
	fetchJson(feedsUrl)
]);
const feedByTitle = new Map(feedResponse.items.map((feed) => [feed.Title, feed]));
const euro = (value) => Number(String(value).replace('€', '').replace(',', '.'));
const mean = (rows) => rows.reduce((sum, row) => sum + euro(row.price), 0) / rows.length;

const priceRows = [];
const addWeekly = (title, product, market, stage, sourceUrl, productType) => {
	const selected = cereals.filter(
		(row) => row.productName === product && row.marketName === market && row.stageName === stage
	);
	if (!selected.length) throw new Error(`No cereal records for ${product} at ${market}`);
	const price = mean(selected);
	priceRows.push({
		title,
		price_eur_per_t: Number(price.toFixed(6)),
		price_eur_per_kg: Number((price / 1000).toFixed(9)),
		market,
		stage,
		country: 'EL',
		period_start: periodStart,
		period_end: periodEnd,
		records: selected.length,
		source: 'European Commission Agri-food Data Portal',
		source_url: sourceUrl,
		...(productType ? { product_type: productType } : {})
	});
};
addWeekly('Καλαμπόκι', 'Feed maize', 'Ioannina', 'Price at farm gate', cerealUrl);
addWeekly('Κριθάρι', 'Feed barley', 'Ioannina', 'Price at farm gate', cerealUrl);
addWeekly('Σιτάρι (μαλακό)', 'Feed wheat', 'Ioannina', 'Price at farm gate', cerealUrl);

const addOilseed = (title, product, market, productType) => {
	const selected = oilseeds.filter(
		(row) =>
			row.product === product &&
			row.market === market &&
			row.marketStage === 'DELFIRST' &&
			(productType === undefined || row.productType === productType)
	);
	if (!selected.length) throw new Error(`No oilseed records for ${product} at ${market}`);
	const price = mean(selected);
	priceRows.push({
		title,
		price_eur_per_t: Number(price.toFixed(6)),
		price_eur_per_kg: Number((price / 1000).toFixed(9)),
		market,
		stage: 'DELFIRST',
		country: 'IT',
		period_start: periodStart,
		period_end: periodEnd,
		records: selected.length,
		source: 'European Commission Agri-food Data Portal',
		source_url: oilseedUrl,
		product_type: productType ?? 'N.A.'
	});
};
addOilseed('Σόγιας - 44', 'Soya meal', 'Bologna', '40-50% protein content');
addOilseed('Ηλίανθου', 'Sunflower seed meal', 'Bologna');

const peas = crops.filter(
	(row) =>
		row.product === 'Peas' &&
		row.productType === 'Feed' &&
		row.marketStage === 'IT - Bologna - DELFIRST'
);
if (!peas.length) throw new Error('No feed-pea records for Bologna');
priceRows.push({
	title: 'Μπιζέλι',
	price_eur_per_t: Number(mean(peas).toFixed(6)),
	price_eur_per_kg: Number((mean(peas) / 1000).toFixed(9)),
	market: 'Bologna',
	stage: 'DELFIRST',
	country: 'IT',
	period_start: periodStart,
	period_end: periodEnd,
	records: peas.length,
	source: 'European Commission Agri-food Data Portal',
	source_url: cropUrl,
	product_type: 'Feed'
});

const footprints = {
	Καλαμπόκι: [0.443, 'Maize, FR, ex storage agency'],
	Κριθάρι: [0.374, 'Barley, FR, ex storage agency'],
	'Σιτάρι (μαλακό)': [0.41, 'Wheat, soft, FR, ex storage agency'],
	'Σόγιας - 44': [1.385, 'Soybean meal 48, BR, average deforestation, ex port'],
	Ηλίανθου: [0.554, 'Sunflower meal, dehulled, Ukraine, ex port'],
	Μπιζέλι: [0.189, 'Pea, FR, ex storage agency']
};
const nutrients = [
	'CrudeProtein',
	'DEswine',
	'MEswine',
	'Lysine',
	'CrudeFiber',
	'Calcium',
	'Phosphorus',
	'Sodium',
	'DryMatter'
];
const studyFeeds = priceRows.map((row) => {
	const feed = feedByTitle.get(row.title);
	if (!feed) throw new Error(`Public feed not found: ${row.title}`);
	const [footprint, footprintRef] = footprints[row.title];
	return {
		Title: row.title,
		price: row.price_eur_per_kg,
		footprint,
		footprint_ref: footprintRef,
		...Object.fromEntries(nutrients.map((key) => [key, feed[key] ?? null]))
	};
});

const manifest = {
	study: 'recoverable-ration-study',
	snapshot: monthArg,
	created_at_utc: new Date().toISOString(),
	aggregation_rule: 'average all weekly records in the month for the named market and stage',
	ingredients: priceRows,
	missing_data: [
		'Greek prices for soybean meal, sunflower meal and peas',
		'supplier prices for calcium carbonate, dicalcium phosphate and salt',
		'veterinary confirmation of the requirement vector and inclusion limits'
	],
	sources: {
		ec_api_docs: 'https://agridata.ec.europa.eu/extensions/API_Documentation/GeneralInfo.html',
		ec_openapi: 'https://api.tech.ec.europa.eu/agrifood/v3/api-docs',
		footprints: 'https://feedtables.com/content/climate-change-ilcd',
		requirements:
			'https://nap.nationalacademies.org/catalog/13298/nutrient-requirements-of-swine-eleventh-revised-edition'
	}
};
const csv =
	[
		[
			'title',
			'price_eur_per_t',
			'price_eur_per_kg',
			'market',
			'stage',
			'country',
			'period_start',
			'period_end',
			'records',
			'source',
			'source_url',
			'product_type'
		],
		...priceRows.map((row) => [
			row.title,
			row.price_eur_per_t,
			row.price_eur_per_kg,
			row.market,
			row.stage,
			row.country,
			row.period_start,
			row.period_end,
			row.records,
			row.source,
			row.source_url,
			row.product_type ?? ''
		])
	]
		.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
		.join('\n') + '\n';

await mkdir(outDir, { recursive: true });
const raw = {
	'ec-cereal-prices.json': cereals,
	'ec-oilseed-prices.json': oilseeds,
	'ec-oilseed-crop-prices.json': crops,
	'publicFeeds.json': feedResponse
};
for (const [file, value] of Object.entries(raw))
	await writeFile(path.join(outDir, file), `${JSON.stringify(value, null, 2)}\n`);
await writeFile(path.join(outDir, 'prices.csv'), csv);
await writeFile(
	path.join(outDir, 'study-inputs.json'),
	`${JSON.stringify({ manifest, feeds: studyFeeds }, null, 2)}\n`
);
const files = [];
for (const file of [...Object.keys(raw), 'prices.csv', 'study-inputs.json']) {
	const bytes = await readFile(path.join(outDir, file));
	files.push({
		file,
		sha256: createHash('sha256').update(bytes).digest('hex'),
		bytes: bytes.length
	});
}
await writeFile(
	path.join(outDir, 'manifest.json'),
	`${JSON.stringify({ ...manifest, files }, null, 2)}\n`
);
console.log(`Wrote ${priceRows.length} prices to ${outDir}`);
