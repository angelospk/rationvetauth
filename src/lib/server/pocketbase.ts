import PocketBase from 'pocketbase';

export const POCKETBASE_URL = 'https://rationvetauth.pockethost.io/';

export function createServerPocketBase(): PocketBase {
	return new PocketBase(POCKETBASE_URL);
}
