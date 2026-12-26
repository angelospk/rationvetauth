import { describe, expect, it, vi } from 'vitest';
import { POST } from '../routes/api/auth/sync/+server';

function event(body: unknown, pb: unknown) {
	return {
		request: new Request('http://localhost/api/auth/sync', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		}),
		locals: { pb }
	} as never;
}

describe('POST /api/auth/sync', () => {
	it('rejects malformed session data', async () => {
		const response = await POST(event({ cookie: 'no-auth-cookie' }, {}));
		expect(response.status).toBe(400);
	});

	it('verifies a browser session before accepting it', async () => {
		const authStore = {
			isValid: true,
			isAdmin: false,
			model: { id: 'user-1', verified: true },
			loadFromCookie: vi.fn(),
			clear: vi.fn()
		};
		const authRefresh = vi.fn().mockResolvedValue(undefined);
		const response = await POST(
			event(
				{ cookie: 'pb_auth=valid' },
				{ authStore, collection: vi.fn(() => ({ authRefresh })) }
			)
		);

		expect(response.status).toBe(200);
		expect(authStore.loadFromCookie).toHaveBeenCalledWith('pb_auth=valid');
		expect(authRefresh).toHaveBeenCalledOnce();
	});

	it('rejects an unverified session', async () => {
		const authStore = {
			isValid: true,
			isAdmin: false,
			model: { id: 'user-1', verified: false },
			loadFromCookie: vi.fn(),
			clear: vi.fn()
		};
		const response = await POST(
			event(
				{ cookie: 'pb_auth=valid' },
				{ authStore, collection: vi.fn(() => ({ authRefresh: vi.fn().mockResolvedValue(undefined) })) }
			)
		);

		expect(response.status).toBe(401);
		expect(authStore.clear).toHaveBeenCalledOnce();
	});
});
