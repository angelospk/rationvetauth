import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

const SETTINGS_ID = 'ucz1zj2wgphtqc3';

type Settings = { test?: boolean };

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.isAdmin) return { settings: null };
	try {
		const settings = await locals.pb.collection('settings').getOne<Settings>(SETTINGS_ID);
		return { settings: { test: Boolean(settings.test) } };
	} catch {
		return { settings: null };
	}
};

export const actions: Actions = {
	updateSettings: async ({ request, locals }) => {
		if (!locals.isAdmin) return fail(403, { message: 'Δεν επιτρέπεται η πρόσβαση' });
		const value = (await request.formData()).get('test');
		const test = value === 'true' || value === '1' || value === 'on';
		try {
			await locals.pb.collection('settings').update(SETTINGS_ID, { test });
			return { updated: true, test };
		} catch {
			return fail(500, { message: 'Δεν ήταν δυνατή η αποθήκευση των ρυθμίσεων' });
		}
	},
	logout: async ({ locals }) => {
		locals.pb.authStore.clear();
		throw redirect(303, '/admin');
	}
};
