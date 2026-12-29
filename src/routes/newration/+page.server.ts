import { error, type Actions } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { State } from '#lib/stores/types.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	const rationId = url.searchParams.get('id')?.trim() || '';
	if (!rationId) return { ration_id: '', ration: null };
	try {
		const ration = await locals.pb.collection('rations').getOne<State>(rationId);
		return { ration_id: rationId, ration };
	} catch {
		throw error(404, 'Το σιτηρέσιο δεν βρέθηκε ή δεν είναι δημόσιο');
	}
};

export const actions: Actions = {
	sendemail: async ({ request }) => {
		const email = (await request.formData()).get('email');
		return { e: typeof email === 'string' ? email : '' };
	}
};
