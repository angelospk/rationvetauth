import type PocketBase from 'pocketbase';

export type AuthResult = { verified: boolean; email: string };

export async function loginUser(pb: PocketBase, email: string, password: string): Promise<AuthResult> {
	if (!email || !password) throw new Error('Συμπλήρωσε email και κωδικό');
	await pb.collection('users').authWithPassword(email, password);
	const verified = Boolean(pb.authStore.model?.verified);
	if (!verified) {
		pb.authStore.clear();
	}
	return { verified, email };
}

export async function loginAdmin(pb: PocketBase, email: string, password: string): Promise<void> {
	if (!email || !password) throw new Error('Συμπλήρωσε email και κωδικό');
	await pb.admins.authWithPassword(email, password);
	if (!pb.authStore.isAdmin) throw new Error('Μη έγκυρη σύνδεση διαχειριστή');
}
