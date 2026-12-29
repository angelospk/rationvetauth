import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseSavedRationInput } from '#lib/server/rationInput.ts';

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
	const input = parseSavedRationInput(body);
	if (!input) {
		return json({ error: 'Μη έγκυρα δεδομένα σιτηρεσίου' }, { status: 400 });
	}
	try {
		const saved = await locals.pb.collection('rations').create({
			rationName: input.rationName,
			producerName: input.producerName,
			date: input.date,
			totalWeight: input.totalWeight,
			tableState: input.tableState,
			user: locals.user.id
		});
		return json(saved, { status: 201 });
	} catch {
		return json({ error: 'Αποτυχία αποθήκευσης σιτηρεσίου' }, { status: 502 });
	}
};
