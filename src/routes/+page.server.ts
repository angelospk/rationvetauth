import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loginUser } from '#lib/server/auth.ts';
import { checkAuthRateLimit } from '#lib/server/rateLimit.ts';

export const load: PageServerLoad = ({ url }) => ({ comingFrom: url.href });

export const actions: Actions = {
	login: async (event) => {
		const form = await event.request.formData();
		const email = form.get('email');
		const password = form.get('password');
		if (!checkAuthRateLimit(event, typeof email === 'string' ? email : null)) {
			return fail(429, { message: 'Πολλές προσπάθειες. Δοκίμασε ξανά αργότερα.' });
		}
		if (typeof email !== 'string' || typeof password !== 'string') {
			return fail(400, { message: 'Συμπλήρωσε email και κωδικό' });
		}
		try {
			const result = await loginUser(event.locals.pb, email.trim(), password);
			return result.verified ? { verified: true } : { verified: false, email };
		} catch {
			event.locals.pb.authStore.clear();
			return fail(401, { message: 'Μη έγκυρο email ή κωδικός' });
		}
	},
	logout: async ({ locals }) => {
		locals.pb.authStore.clear();
		throw redirect(303, '/');
	}
};
