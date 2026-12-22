import { expect, test } from '@playwright/test';
import {
	forgedAdminJwtCookie,
	forgedPocketBaseCookie,
	userStorageState
} from './helpers/auth';

test.describe('public route smoke coverage', () => {
	for (const route of ['/login', '/register', '/newration', '/newration/linear']) {
		test(`${route} renders without an authentication round trip`, async ({ page }) => {
			const response = await page.goto(route);
			expect(response?.status()).toBe(200);
		});
	}

	test('new ration action returns the submitted email', async ({ request }) => {
		const response = await request.post('/newration?/sendemail', {
			form: { email: 'owner@example.test' },
			headers: { Origin: 'http://localhost:4173' }
		});
		expect(response.status()).toBe(200);
		expect(await response.text()).toContain('owner@example.test');
	});
});

test.describe('auth and RBAC invariants', () => {
	test('admin login page is public', async ({ request }) => {
		const response = await request.get('/admin');
		expect(response.status()).toBe(200);
	});

	for (const route of ['/admin/dashboard', '/profile', '/profile/changepass', '/feeds', '/rations']) {
		test(`unauthenticated ${route} redirects`, async ({ request }) => {
			const response = await request.get(route, { maxRedirects: 0 });
			expect(response.status()).toBeGreaterThanOrEqual(300);
			expect(response.status()).toBeLessThan(400);
		});
	}

	test('non-admin storage state cannot reach admin dashboard', async ({ browser }) => {
		const context = await browser.newContext({ storageState: userStorageState() });
		const response = await context.request.get('/admin/dashboard', { maxRedirects: 0 });
		expect(response.status()).toBeGreaterThanOrEqual(300);
		expect(response.status()).toBeLessThan(400);
		await context.close();
	});

	test('forged cookie and identity header cannot grant admin access', async ({ request }) => {
		const response = await request.get('/admin/dashboard', {
			headers: { Cookie: forgedPocketBaseCookie, 'x-user-id': 'admin' },
			maxRedirects: 0
		});
		expect(response.status()).toBeGreaterThanOrEqual(300);
		expect(response.status()).toBeLessThan(400);
	});

	test('crafted 3-part unsigned admin JWT cookie is rejected on /admin/dashboard', async ({
		request
	}) => {
		const response = await request.get('/admin/dashboard', {
			headers: { Cookie: forgedAdminJwtCookie },
			maxRedirects: 0
		});
		expect(response.status()).toBeGreaterThanOrEqual(300);
		expect(response.status()).toBeLessThan(400);
		expect(response.headers()['location']).toContain('/admin');
	});

	test('unauthenticated /api/me/data and /api/me/rations return 401', async ({ request }) => {
		const dataRes = await request.get('/api/me/data');
		expect(dataRes.status()).toBe(401);

		const rationRes = await request.post('/api/me/rations', {
			data: { rationName: 'Unauthorized' },
			headers: { Origin: 'http://localhost:4173' }
		});
		expect(rationRes.status()).toBe(401);
	});

	test('unauthenticated profile update is rejected', async ({ request }) => {
		const response = await request.post('/profile?/profile', {
			form: { userId: 'someone-else', name: 'Attacker', phone: '123', postalCode: '11111' },
			headers: { Origin: 'http://localhost:4173', Accept: 'text/html' },
			maxRedirects: 0
		});
		expect([303, 401, 403]).toContain(response.status());
		expect(response.status()).not.toBe(200);
	});
});
