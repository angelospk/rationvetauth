import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) {
		return json({ error: 'Απαιτείται σύνδεση' }, { status: 401 });
	}
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Μη έγκυρο σώμα αιτήματος' }, { status: 400 });
	}
	if (!body || typeof body !== 'object' || Array.isArray(body)) {
		return json({ error: 'Μη έγκυρα δεδομένα σιτηρεσίου' }, { status: 400 });
	}
	const record = body as Record<string, unknown>;
	try {
		const saved = await locals.pb.collection('rations').create({
			rationName: typeof record.rationName === 'string' ? record.rationName.slice(0, 200) : '',
			producerName: typeof record.producerName === 'string' ? record.producerName.slice(0, 200) : '',
			date: typeof record.date === 'string' ? record.date.slice(0, 40) : '',
			totalWeight: typeof record.totalWeight === 'number' ? record.totalWeight : 0,
			tableState: record.tableState ?? {},
			user: locals.user.id
		});
		return json(saved, { status: 201 });
	} catch {
		return json({ error: 'Αποτυχία αποθήκευσης σιτηρεσίου' }, { status: 502 });
	}
};
