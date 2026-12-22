import type { Actions } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }): Promise<{ ration_id: string }> => {
	return { ration_id: url.searchParams.get('id') || '' };
}

export const actions: Actions = {
	sendemail: async ({ request }) => {
		const email = (await request.formData()).get('email');
		return { e: typeof email === 'string' ? email : '' };
	}
};
