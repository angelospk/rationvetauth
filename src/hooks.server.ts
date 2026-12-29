import type { Handle } from '@sveltejs/kit/hooks';
import type { RecordModel } from 'pocketbase';
import { createServerPocketBase } from '#lib/server/pocketbase.ts';

function decodeJwtPayload(token: string): Record<string, unknown> | null {
	const parts = token.split('.');
	if (parts.length !== 3 || !parts.every((part) => part.length > 0)) return null;
	try {
		const encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
		const padded = encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=');
		const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as unknown;
		if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
		return payload as Record<string, unknown>;
	} catch {
		return null;
	}
}

function hasWellFormedAuthToken(pb: ReturnType<typeof createServerPocketBase>): boolean {
	if (!pb.authStore.isValid || !pb.authStore.token || !pb.authStore.model?.id) return false;
	const payload = decodeJwtPayload(pb.authStore.token);
	if (!payload || typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) return false;
	if (typeof payload.id === 'string' && payload.id !== pb.authStore.model.id) return false;
	return true;
}

const authPaths = new Set(['/login', '/register', '/admin', '/']);

export const handle: Handle = async ({ event, resolve }) => {
	const pb = createServerPocketBase();
	event.locals.pb = pb;
	const cookieHeader = event.request.headers.get('cookie') ?? '';
	const hasAuthCookie = /(?:^|;\s*)pb_auth=/.test(cookieHeader);
	let invalidCookie = false;

	if (hasAuthCookie) {
		try {
			pb.authStore.loadFromCookie(cookieHeader);
		} catch {
			invalidCookie = true;
			pb.authStore.clear();
		}

		if (!hasWellFormedAuthToken(pb)) {
			invalidCookie = true;
			pb.authStore.clear();
		} else {
			// Verify JWT signature & active session server-side with PocketBase.
			// Never trust decoded JWT claims (such as type: "admin") without server verification.
			try {
				if (pb.authStore.isAdmin) {
					await pb.admins.authRefresh();
				} else {
					await pb.collection('users').authRefresh();
					if (!pb.authStore.model?.verified) {
						invalidCookie = true;
						pb.authStore.clear();
					}
				}
			} catch {
				invalidCookie = true;
				pb.authStore.clear();
			}
		}
	}

	const initialToken = pb.authStore.token;
	event.locals.isAdmin = Boolean(pb.authStore.isValid && pb.authStore.isAdmin);
	event.locals.user =
		pb.authStore.isValid && !event.locals.isAdmin && pb.authStore.model?.verified
			? (structuredClone(pb.authStore.model) as RecordModel)
			: null;

	const response = await resolve(event);
	const shouldExport = invalidCookie || initialToken !== pb.authStore.token || authPaths.has(event.url.pathname);
	if (shouldExport) {
		response.headers.append(
			'set-cookie',
			pb.authStore.exportToCookie({
				httpOnly: true,
				sameSite: 'lax',
				path: '/',
				secure: event.url.protocol === 'https:'
			})
		);
	}
	return response;
};
