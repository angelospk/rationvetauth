import type { BrowserContextOptions } from '@playwright/test';

type StorageState = Exclude<BrowserContextOptions['storageState'], undefined>;

function base64Url(obj: Record<string, unknown>): string {
	return Buffer.from(JSON.stringify(obj))
		.toString('base64')
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
}

/**
 * Build a stable client-side PocketBase fixture without contacting PocketBase.
 */
export function userStorageState(overrides: Record<string, unknown> = {}): StorageState {
	const model = {
		id: 'e2e-user-id',
		email: 'e2e@example.test',
		verified: true,
		Student: false,
		name: 'E2E User',
		...overrides
	};
	return {
		cookies: [],
		origins: [
			{
				origin: 'http://127.0.0.1:4173',
				localStorage: [
					{
						name: 'pb_auth',
						value: JSON.stringify({ token: 'e2e-user-token', model })
					}
				]
			}
		]
	};
}

/** A deliberately invalid one-part cookie used to prove malformed identity is rejected. */
export const forgedPocketBaseCookie = 'pb_auth=forged-token; Path=/; HttpOnly';

/**
 * A crafted 3-part unsigned JWT claiming type="admin" with a far-future exp.
 * Server hooks MUST verify the token signature with PocketBase and reject this.
 */
export const forgedAdminJwtCookie = (() => {
	const header = base64Url({ alg: 'HS256', typ: 'JWT' });
	const payload = base64Url({
		id: 'forged-admin-id',
		type: 'admin',
		exp: Math.floor(Date.now() / 1000) + 86_400
	});
	const token = `${header}.${payload}.forged-signature`;
	const value = encodeURIComponent(
		JSON.stringify({
			token,
			model: { id: 'forged-admin-id', email: 'forged@admin.test' }
		})
	);
	return `pb_auth=${value}`;
})();
