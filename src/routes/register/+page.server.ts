import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { checkAuthRateLimit } from '$lib/server/rateLimit';

export const actions: Actions = {
	register: async (event) => {
		const form = await event.request.formData();
		const email = form.get('email');
		const password = form.get('password');
		const passwordConfirm = form.get('passwordConfirm');
		const name = form.get('name');
		const studentValue = form.get('Student') ?? form.get('justify');
		if (!checkAuthRateLimit(event, typeof email === 'string' ? email : null)) {
			return fail(429, { message: 'Πολλές προσπάθειες. Δοκίμασε ξανά αργότερα.' });
		}
		if (
			typeof email !== 'string' ||
			typeof password !== 'string' ||
			typeof passwordConfirm !== 'string' ||
			(name !== null && typeof name !== 'string') ||
			(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
				password.length < 8 ||
				password !== passwordConfirm)
		) {
			return fail(400, { message: 'Έλεγξε email και κωδικούς' });
		}
		const data = {
			email: email.trim(),
			password,
			passwordConfirm,
			name: typeof name === 'string' ? name : '',
			Student: studentValue === '1' || studentValue === 'true'
		};
		try {
			await event.locals.pb.collection('users').create(data);
			await event.locals.pb.collection('users').requestVerification(data.email);
			return { registered: true };
		} catch {
			return fail(400, { message: 'Δεν ήταν δυνατή η εγγραφή' });
		}
	}
};
