import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) throw redirect(303, '/login');
	return { user: locals.user };
};

export const actions: Actions = {
	profile: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { message: 'Απαιτείται σύνδεση' });
		const form = await request.formData();
		const name = form.get('name');
		const phone = form.get('phone');
		const postalCode = form.get('postalCode');
		if (
			typeof name !== 'string' ||
			typeof phone !== 'string' ||
			typeof postalCode !== 'string' ||
			name.length > 100 ||
			phone.length > 30 ||
			(postalCode !== '' && !/^\d{5}$/.test(postalCode.trim()))
		) {
			return fail(400, { message: 'Μη έγκυρα στοιχεία προφίλ' });
		}
		try {
			const cleanPostalCode = postalCode.trim();
			try {
				await locals.pb
					.collection('users')
					.update(locals.user.id, {
						name: name.trim(),
						phone: phone.trim(),
						postalCode: cleanPostalCode
					});
			} catch {
				// Some older PocketBase schemas stored the postal code as a number.
				await locals.pb
					.collection('users')
					.update(locals.user.id, {
						name: name.trim(),
						phone: phone.trim(),
						postalCode: cleanPostalCode ? Number(cleanPostalCode) : null
					});
			}
			return { success: true };
		} catch {
			return fail(500, { message: 'Δεν ήταν δυνατή η αποθήκευση του προφίλ' });
		}
	}
};
