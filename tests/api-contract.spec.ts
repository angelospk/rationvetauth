import { expect, test } from '@playwright/test';

test.describe('API contracts', () => {
	test('animals returns the stable animal/category/stage shape', async ({ request }) => {
		const response = await request.get('/api/animals');
		expect(response.status()).toBe(200);
		expect(response.headers()['content-type']).toContain('application/json');
		expect(response.headers()['cache-control']).toBe('public, max-age=86400, s-maxage=86400');
		const body = await response.json();
		expect(body).toEqual(expect.objectContaining({ poultry: expect.any(Object), swine: expect.any(Object) }));
		expect(Object.values(body.poultry)).toEqual(expect.arrayContaining([expect.any(Array)]));
	});

	test('animals has no write contract', async ({ request }) => {
		const response = await request.post('/api/animals', { data: {} });
		expect(response.status()).toBe(405);
	});

	test('data has no write contract', async ({ request }) => {
		const response = await request.post('/api/data', { data: {} });
		expect(response.status()).toBe(405);
	});

	test('sendemail action accepts a normal and an empty payload deterministically', async ({ request }) => {
		for (const email of ['e2e@example.test', '']) {
			const response = await request.post('/newration?/sendemail', {
				form: { email },
				headers: { Origin: 'http://localhost:4173' }
			});
			expect(response.status()).toBe(200);
			expect(await response.text()).toContain(email);
		}
	});
});
