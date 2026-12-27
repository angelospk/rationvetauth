#!/usr/bin/env node

/**
 * Weekly, idempotent public feed-price updater.
 *
 * Required environment
 *   POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL, POCKETBASE_ADMIN_PASSWORD
 *   PRICE_SOURCE_URL (CSV or JSON), or PRICE_SOURCE_MODE=eu-commission
 * Optional PRICE_SOURCE_FORMAT=csv|json
 *
 * CSV columns: title,price,currency,unit,source,sourceUrl,observedAt
 * JSON is an array with the same keys.
 */
const required = ['POCKETBASE_URL', 'POCKETBASE_ADMIN_EMAIL', 'POCKETBASE_ADMIN_PASSWORD'];
for (const name of required) if (!process.env[name]) throw new Error(`Missing ${name}`);
if (!process.env.PRICE_SOURCE_URL && process.env.PRICE_SOURCE_MODE !== 'eu-commission') {
	throw new Error('Set PRICE_SOURCE_URL or PRICE_SOURCE_MODE=eu-commission');
}

const base = process.env.POCKETBASE_URL.replace(/\/$/, '');
const sourceUrl = process.env.PRICE_SOURCE_URL || 'https://api.tech.ec.europa.eu/agrifood/api/cereal/prices';
const format = process.env.PRICE_SOURCE_FORMAT || (sourceUrl.toLowerCase().includes('.json') ? 'json' : 'csv');

async function request(path, options = {}) {
	const response = await fetch(`${base}${path}`, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
	if (!response.ok) throw new Error(`${options.method || 'GET'} ${path} failed with ${response.status}: ${await response.text()}`);
	return response.status === 204 ? null : response.json();
}

const auth = await request('/api/admins/auth-with-password', {
	method: 'POST',
	body: JSON.stringify({ identity: process.env.POCKETBASE_ADMIN_EMAIL, password: process.env.POCKETBASE_ADMIN_PASSWORD })
});
const headers = { Authorization: auth.token, 'content-type': 'application/json' };

const fetchEuropeanCommissionRows = async () => {
	const end = new Date();
	const start = new Date(end);
	start.setDate(start.getDate() - 35);
	const date = (value) => `${String(value.getDate()).padStart(2, '0')}/${String(value.getMonth() + 1).padStart(2, '0')}/${value.getFullYear()}`;
	const cerealUrl = `${sourceUrl}?memberStateCodes=EL&productCodes=ORGFOUR%2CMAI&beginDate=${date(start)}&endDate=${date(end)}`;
	const response = await fetch(cerealUrl, { headers: { accept: 'application/json' } });
	if (!response.ok) throw new Error(`European Commission cereal source failed with ${response.status}`);
	const cereals = await response.json();
	const dateKey = (value) => String(value || '').split('/').reverse().join('-');
	const latestPeriod = cereals.reduce((latest, row) => dateKey(row.beginDate) > dateKey(latest) ? row.beginDate : latest, '');
	const latest = cereals.filter((row) => row.beginDate === latestPeriod && row.memberStateCode === 'EL');
	const observedAt = latest[0]?.endDate
		? latest[0].endDate.split('/').reverse().join('-')
		: new Date().toISOString();
	const grouped = new Map();
	for (const row of latest) {
		const title = row.productName === 'Feed maize' ? 'Καλαμπόκι' : row.productName === 'Feed barley' ? 'Κριθάρι' : null;
		const match = String(row.price ?? '').match(/([0-9]+(?:[,.][0-9]+)?)/);
		if (!title || !match || row.unit !== 'TONNES') continue;
		const pricePerKg = Number(match[1].replace(',', '.')) / 1000;
		const values = grouped.get(title) || [];
		values.push(pricePerKg);
		grouped.set(title, values);
	}
	return [...grouped.entries()].map(([title, values]) => ({
		title,
		price: values.reduce((sum, value) => sum + value, 0) / values.length,
		currency: 'EUR',
		unit: 'kg',
		source: 'European Commission Agri-food Data Portal',
		sourceUrl: cerealUrl,
		observedAt
	}));
};

const fetchEuropeanCommissionOilseedRows = async () => {
	const end = new Date();
	const start = new Date(end);
	start.setDate(start.getDate() - 35);
	const date = (value) => `${String(value.getDate()).padStart(2, '0')}/${String(value.getMonth() + 1).padStart(2, '0')}/${value.getFullYear()}`;
	const oilseedUrl = `https://api.tech.ec.europa.eu/agrifood/api/oilseeds/prices?memberStateCodes=EL&products=${encodeURIComponent('Soya meal')}&beginDate=${date(start)}&endDate=${date(end)}`;
	const response = await fetch(oilseedUrl, { headers: { accept: 'application/json' } });
	if (!response.ok && response.status !== 404) throw new Error(`European Commission oilseed source failed with ${response.status}`);
	if (response.status === 404) return [];
	const rows = await response.json();
	const dateKey = (value) => String(value || '').split('/').reverse().join('-');
	const latestPeriod = rows.reduce((latest, row) => dateKey(row.beginDate) > dateKey(latest) ? row.beginDate : latest, '');
	const latest = rows.filter((row) => row.beginDate === latestPeriod && row.memberStateCode === 'EL');
	const observedAt = latest[0]?.endDate ? latest[0].endDate.split('/').reverse().join('-') : new Date().toISOString();
	const values = [];
	for (const row of latest) {
		const priceText = String(row.price ?? '');
		// The API labels this as national currency/ton. Accept it only when the
		// value itself carries the euro symbol, then normalize to €/kg.
		if (row.product !== 'Soya meal' || !/^national currency\/ton$/i.test(String(row.unit)) || !priceText.includes('€')) continue;
		const match = priceText.match(/([0-9]+(?:[,.][0-9]+)?)/);
		if (match) values.push(Number(match[1].replace(',', '.')) / 1000);
	}
	if (!values.length) return [];
	return [{
		title: 'Σογιάλευρο',
		price: values.reduce((sum, value) => sum + value, 0) / values.length,
		currency: 'EUR',
		unit: 'kg',
		source: 'European Commission Agri-food Data Portal',
		sourceUrl: oilseedUrl,
		observedAt
	}];
};

const sourceResponse = process.env.PRICE_SOURCE_MODE === 'eu-commission'
	? null
	: await fetch(sourceUrl, { headers: { accept: format === 'json' ? 'application/json' : 'text/csv' } });
if (sourceResponse && !sourceResponse.ok) throw new Error(`Price source failed with ${sourceResponse.status}`);
const sourceText = sourceResponse ? await sourceResponse.text() : '';
const parseCsv = (text) => text.trim().split(/\r?\n/).filter(Boolean).map((line) => {
	const values = []; let value = ''; let quoted = false;
	for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"' && quoted && line[i + 1] === '"') { value += '"'; i++; } else if (c === '"') quoted = !quoted; else if (c === ',' && !quoted) { values.push(value); value = ''; } else value += c; }
	values.push(value); return values;
});
const rows = process.env.PRICE_SOURCE_MODE === 'eu-commission'
	? [...await fetchEuropeanCommissionRows(), ...await fetchEuropeanCommissionOilseedRows()]
	: format === 'json'
	? JSON.parse(sourceText)
	: (() => { const lines = parseCsv(sourceText); const [header, ...data] = lines; return data.map((values) => Object.fromEntries(header.map((key, i) => [key.trim(), values[i] ?? '']))); })();

const feeds = await request('/api/collections/publicFeeds/records?perPage=500&fields=id,Title');
const byTitle = new Map(feeds.items.map((feed) => [String(feed.Title).trim().toLocaleLowerCase('el'), feed.id]));
const current = await request('/api/collections/feedPrices/records?perPage=500&filter=active=true', { headers });
const currentByFeed = new Map(current.items.map((item) => [item.feed, item]));
let created = 0; let updated = 0; let skipped = 0;
for (const row of rows) {
	const title = String(row.title ?? row.Title ?? '').trim();
	const price = Number(String(row.price ?? '').replace(',', '.'));
	const feed = byTitle.get(title.toLocaleLowerCase('el'));
	if (!title || !feed || !Number.isFinite(price) || price < 0) { skipped++; continue; }
	const observedDate = new Date(row.observedAt || Date.now());
	const observedAt = Number.isNaN(observedDate.getTime()) ? new Date().toISOString() : observedDate.toISOString();
	const data = { feed, price, currency: row.currency || 'EUR', unit: row.unit || 'kg', source: row.source || 'Άγνωστη πηγή', sourceUrl: row.sourceUrl || '', observedAt, active: true };
	const old = currentByFeed.get(feed);
	const oldObservedAt = old?.observedAt ? new Date(old.observedAt).toISOString() : '';
	if (old && Number(old.price) === price && old.source === data.source && oldObservedAt === data.observedAt) { skipped++; continue; }
	if (old) { await request(`/api/collections/feedPrices/records/${old.id}`, { method: 'PATCH', headers, body: JSON.stringify(data) }); updated++; }
	else { await request('/api/collections/feedPrices/records', { method: 'POST', headers, body: JSON.stringify(data) }); created++; }
}
console.log(JSON.stringify({ created, updated, skipped, source: sourceUrl }));
