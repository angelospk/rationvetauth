import PocketBase from 'pocketbase';
import { PUBLIC_POCKETBASE_URL } from '$app/env/public';

export const POCKETBASE_URL = PUBLIC_POCKETBASE_URL || 'https://rationvetauth.pockethost.io/';

export function createServerPocketBase(): PocketBase {
	return new PocketBase(POCKETBASE_URL);
}
