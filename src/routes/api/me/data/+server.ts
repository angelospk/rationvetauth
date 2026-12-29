import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { Feed, State } from '#lib/stores/types.ts';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		return json({ error: 'Απαιτείται σύνδεση' }, { status: 401 });
	}
	try {
		const [feeds, rations] = await Promise.all([
			locals.pb.collection('feeds').getFullList<Feed>({ sort: '-created' }),
			locals.pb.collection('rations').getFullList<State>({ sort: '-created' })
		]);
		return json(
			{ feeds, rations },
			{ headers: { 'Cache-Control': 'private, no-store' } }
		);
	} catch {
		return json({ error: 'Αποτυχία φόρτωσης δεδομένων χρήστη' }, { status: 502 });
	}
};
