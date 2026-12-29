import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { loginAdmin } from '#lib/server/auth.ts';
import { checkAuthRateLimit } from '#lib/server/rateLimit.ts';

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
			await loginAdmin(event.locals.pb, email.trim(), password);
			return { admin: true };
		} catch {
			event.locals.pb.authStore.clear();
			return fail(401, { message: 'Μη έγκυρη σύνδεση διαχειριστή' });
		}
	}
};
