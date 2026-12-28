import PocketBase from 'pocketbase';
import { env } from '$env/dynamic/public';

export const POCKETBASE_URL = env.PUBLIC_POCKETBASE_URL || 'https://rationvetauth.pockethost.io/';

export function createServerPocketBase(): PocketBase {
	return new PocketBase(POCKETBASE_URL);
}
