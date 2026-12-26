import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Μη έγκυρο σώμα αιτήματος' }, { status: 400 });
	}

	if (!body || typeof body !== 'object' || Array.isArray(body) || typeof (body as { cookie?: unknown }).cookie !== 'string') {
		return json({ error: 'Μη έγκυρα δεδομένα σύνδεσης' }, { status: 400 });
	}

	const cookie = (body as { cookie: string }).cookie;
	if (cookie.length > 10_000 || !/(?:^|;\s*)pb_auth=/.test(cookie)) {
		return json({ error: 'Μη έγκυρα δεδομένα σύνδεσης' }, { status: 400 });
	}

	try {
		locals.pb.authStore.loadFromCookie(cookie);
		if (!locals.pb.authStore.isValid || locals.pb.authStore.isAdmin) {
			locals.pb.authStore.clear();
			return json({ error: 'Μη έγκυρη σύνδεση' }, { status: 401 });
		}
		await locals.pb.collection('users').authRefresh();
		if (!locals.pb.authStore.model?.verified) {
			locals.pb.authStore.clear();
			return json({ error: 'Απαιτείται επιβεβαίωση email' }, { status: 401 });
		}
		return json({ user: { id: locals.pb.authStore.model.id } });
	} catch {
		locals.pb.authStore.clear();
		return json({ error: 'Μη έγκυρη σύνδεση' }, { status: 401 });
	}
};
