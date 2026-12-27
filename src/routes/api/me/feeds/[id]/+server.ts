import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ request, locals, params }) => {
	if (!locals.user) return json({ error: 'Απαιτείται σύνδεση' }, { status: 401 });
	try {
		const body = await request.json();
		const record = await locals.pb.collection('feeds').getOne(params.id);
		if (record.user !== locals.user.id)
			return json({ error: 'Δεν έχεις δικαίωμα αλλαγής αυτής της τροφής' }, { status: 403 });
		const forbidden = new Set([
			'id',
			'collectionId',
			'collectionName',
			'created',
			'updated',
			'user'
		]);
		const data = Object.fromEntries(
			Object.keys(body)
				.filter((key) => !forbidden.has(key))
				.map((key) => [key, body[key]])
		);
		return json(await locals.pb.collection('feeds').update(params.id, data));
	} catch {
		return json({ error: 'Η αλλαγή της τροφής απέτυχε' }, { status: 502 });
	}
};

export const DELETE: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) return json({ error: 'Απαιτείται σύνδεση' }, { status: 401 });
	try {
		const record = await locals.pb.collection('feeds').getOne(params.id);
		if (record.user !== locals.user.id)
			return json({ error: 'Δεν έχεις δικαίωμα διαγραφής αυτής της τροφής' }, { status: 403 });
		await locals.pb.collection('feeds').delete(params.id);
		return new Response(null, { status: 204 });
	} catch {
		return json({ error: 'Η διαγραφή της τροφής απέτυχε' }, { status: 502 });
	}
};
