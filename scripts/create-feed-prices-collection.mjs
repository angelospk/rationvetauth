#!/usr/bin/env node

/** Create the public feedPrices collection once in PocketBase. */
const required = ['POCKETBASE_URL', 'POCKETBASE_ADMIN_EMAIL', 'POCKETBASE_ADMIN_PASSWORD'];
for (const name of required) if (!process.env[name]) throw new Error(`Missing ${name}`);
const base = process.env.POCKETBASE_URL.replace(/\/$/, '');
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
const collections = await request('/api/collections?perPage=200', { headers });
const publicFeeds = collections.items.find((item) => item.name === 'publicFeeds');
if (!publicFeeds) throw new Error('The publicFeeds collection was not found');
if (collections.items.some((item) => item.name === 'feedPrices')) {
	console.log('feedPrices already exists');
	process.exit(0);
}
await request('/api/collections', {
	method: 'POST', headers,
	body: JSON.stringify({
		name: 'feedPrices', type: 'base', listRule: '', viewRule: '', createRule: null, updateRule: null, deleteRule: null,
		fields: [
			{ name: 'feed', type: 'relation', required: true, options: { collectionId: publicFeeds.id, maxSelect: 1, cascadeDelete: false } },
			{ name: 'price', type: 'number', required: true, options: { min: 0, noDecimal: false } },
			{ name: 'currency', type: 'text', required: true, options: { min: 3, max: 3, pattern: '' } },
			{ name: 'unit', type: 'text', required: true, options: { min: 1, max: 16, pattern: '' } },
			{ name: 'source', type: 'text', required: true, options: { min: 1, max: 200, pattern: '' } },
			{ name: 'sourceUrl', type: 'url', required: false, options: { exceptDomains: [], onlyDomains: [] } },
			{ name: 'observedAt', type: 'date', required: true, options: { min: '', max: '' } },
			{ name: 'active', type: 'bool', required: true, options: {} }
		],
		indexes: ['CREATE UNIQUE INDEX `feed_prices_feed_unique` ON `feedPrices` (`feed`)']
	})
});
console.log('Created feedPrices with public list/view rules and locked write rules.');
