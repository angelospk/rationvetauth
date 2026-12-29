import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { State } from '#lib/stores/types.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) throw error(401, 'Απαιτείται σύνδεση');
	try {
		const ration = await locals.pb.collection('rations').getOne<State>(params.id);
		return { ration, isAdmin: locals.isAdmin };
	} catch {
		throw error(404, 'Το σιτηρέσιο δεν βρέθηκε');
	}
};
