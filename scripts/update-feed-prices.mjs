#!/usr/bin/env node

/**
 * Weekly, idempotent public feed-price updater.
 *
 * Required environment
 *   POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL, POCKETBASE_ADMIN_PASSWORD
 *   PRICE_SOURCE_URL (CSV or JSON)
 * Optional PRICE_SOURCE_FORMAT=csv|json
 *
 * CSV columns: title,price,currency,unit,source,sourceUrl,observedAt
 * JSON is an array with the same keys.
 */
const required = ['POCKETBASE_URL', 'POCKETBASE_ADMIN_EMAIL', 'POCKETBASE_ADMIN_PASSWORD', 'PRICE_SOURCE_URL'];
for (const name of required) if (!process.env[name]) throw new Error(`Missing ${name}`);

const base = process.env.POCKETBASE_URL.replace(/\/$/, '');
const sourceUrl = process.env.PRICE_SOURCE_URL;
const format = process.env.PRICE_SOURCE_FORMAT || (sourceUrl.toLowerCase().includes('.json') ? 'json' : 'csv');

async function request(path, options = {}) {
	const response = await fetch(`${base}${path}`, { ...options, headers: { 'content-type': 'application/json', ...(options.headers || {}) } });
	if (!response.ok) throw new Error(`${options.method || 'GET'} ${path} failed with ${response.status}: ${await response.text()}`);
	return response.status === 204 ? null : response.json();
}

const auth = await request('/api/collections/_superusers/auth-with-password', {
	method: 'POST',
	body: JSON.stringify({ identity: process.env.POCKETBASE_ADMIN_EMAIL, password: process.env.POCKETBASE_ADMIN_PASSWORD })
});
const headers = { Authorization: auth.token, 'content-type': 'application/json' };

const sourceResponse = await fetch(sourceUrl, { headers: { accept: format === 'json' ? 'application/json' : 'text/csv' } });
if (!sourceResponse.ok) throw new Error(`Price source failed with ${sourceResponse.status}`);
const sourceText = await sourceResponse.text();
const parseCsv = (text) => text.trim().split(/\r?\n/).filter(Boolean).map((line) => {
	const values = []; let value = ''; let quoted = false;
	for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"' && quoted && line[i + 1] === '"') { value += '"'; i++; } else if (c === '"') quoted = !quoted; else if (c === ',' && !quoted) { values.push(value); value = ''; } else value += c; }
	values.push(value); return values;
});
const rows = format === 'json'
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
	const data = { feed, price, currency: row.currency || 'EUR', unit: row.unit || 'kg', source: row.source || 'Άγνωστη πηγή', sourceUrl: row.sourceUrl || '', observedAt: row.observedAt || new Date().toISOString(), active: true };
	const old = currentByFeed.get(feed);
	if (old && Number(old.price) === price && old.source === data.source && old.observedAt === data.observedAt) { skipped++; continue; }
	if (old) { await request(`/api/collections/feedPrices/records/${old.id}`, { method: 'PATCH', headers, body: JSON.stringify(data) }); updated++; }
	else { await request('/api/collections/feedPrices/records', { method: 'POST', headers, body: JSON.stringify(data) }); created++; }
}
console.log(JSON.stringify({ created, updated, skipped, source: sourceUrl }));
