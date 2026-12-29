import type { PageServerLoad } from './$types';
import { createServerPocketBase } from '#lib/server/pocketbase.ts';

const SETTINGS_RECORD_ID = 'ucz1zj2wgphtqc3';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.Student) {
		return { examLock: false };
	}
	try {
		const pb = createServerPocketBase();
		const settings = await pb.collection('settings').getOne(SETTINGS_RECORD_ID);
		return { examLock: Boolean(settings?.test) };
	} catch {
		// Fail closed for student accounts if exam settings cannot be verified.
		return { examLock: true };
	}
};
