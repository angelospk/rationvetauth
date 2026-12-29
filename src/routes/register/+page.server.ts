import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { checkAuthRateLimit } from '#lib/server/rateLimit.ts';

export const actions: Actions = {
	register: async (event) => {
		const form = await event.request.formData();
		const email = form.get('email');
		const password = form.get('password');
		const passwordConfirmEntry = form.get('passwordConfirm');
		const passwordConfirm =
			typeof passwordConfirmEntry === 'string' ? passwordConfirmEntry : null;
		const name = form.get('name');
		const studentValue = form.get('Student') ?? form.get('justify');
		if (!checkAuthRateLimit(event, typeof email === 'string' ? email : null)) {
			return fail(429, { message: 'Πολλές προσπάθειες. Δοκίμασε ξανά αργότερα.' });
		}
		if (
			typeof email !== 'string' ||
			typeof password !== 'string' ||
			passwordConfirm === null ||
			(name !== null && typeof name !== 'string') ||
			(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
				password.length < 8 ||
				password !== passwordConfirm)
		) {
			return fail(400, { message: 'Έλεγξε email και κωδικούς' });
		}
		const data = {
			email: email.trim().toLowerCase(),
			password,
			passwordConfirm,
			name: typeof name === 'string' ? name : '',
			Student: studentValue === '1' || studentValue === 'true'
		};
		let user;
		try {
			user = await event.locals.pb.collection('users').create(data);
		} catch {
			return fail(400, { message: 'Δεν ήταν δυνατή η εγγραφή' });
		}

		// SMTP can be unavailable even when PocketBase creates the account.
		// Do not report a false registration failure in that case. The login
		// screen already has a resend-verification action.
		try {
			await event.locals.pb.collection('users').requestVerification(data.email);
			return { registered: true, verificationSent: true };
		} catch {
			return { registered: true, verificationSent: false, email: user.email ?? data.email };
		}
	}
};
