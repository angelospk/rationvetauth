import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) throw redirect(303, '/login');
	return { user: locals.user };
};

export const actions: Actions = {
	changepass: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { message: 'Απαιτείται σύνδεση' });
		const form = await request.formData();
		const oldPassword = form.get('oldpassword');
		const password = form.get('password');
		const passwordConfirm = form.get('passwordConfirm');
		if (
			typeof oldPassword !== 'string' ||
			typeof password !== 'string' ||
			typeof passwordConfirm !== 'string' ||
			oldPassword.length === 0 ||
			password.length < 8 ||
			password !== passwordConfirm
		) {
			return fail(400, { message: 'Έλεγξε τον παλιό και τον νέο κωδικό (τουλάχιστον 8 χαρακτήρες).' });
		}
		try {
			await locals.pb.collection('users').update(locals.user.id, {
				oldPassword,
				password,
				passwordConfirm
			});
			return { success: true };
		} catch {
			return fail(400, { message: 'Ο κωδικός δεν άλλαξε!' });
		}
	}
};
