import PocketBase from 'pocketbase';
import { PUBLIC_POCKETBASE_URL } from '$app/env/public';
import { appState } from '#lib/stores/data.svelte.ts';
import type { Feed, State } from '#lib/stores/types.ts';

const DEFAULT_POCKETBASE_URL = 'https://rationvetauth.pockethost.io/';

/**
 * Creates a new instance of PocketBase with the specified URL.
 *
 * @return {PocketBase} The new instance of PocketBase.
 */
export function createInstance() {
	return new PocketBase(PUBLIC_POCKETBASE_URL || DEFAULT_POCKETBASE_URL);
}

export const pb = createInstance();

// Reactive state for current user
export const authState = $state({ user: pb.authStore.model });

pb.authStore.onChange(() => {
	authState.user = pb.authStore.model;
});

/** Verify the browser session on the server and persist its httpOnly cookie. */
export async function syncServerSession(): Promise<boolean> {
	if (!pb.authStore.isValid) return false;
	const response = await fetch('/api/auth/sync', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ cookie: pb.authStore.exportToCookie() })
	});
	if (!response.ok) {
		pb.authStore.clear();
		return false;
	}
	return true;
}

function initFeedFields(feeds: Feed[]): Feed[] {
	feeds.forEach((x: Feed) => {
		x.weight = 0;
		x.ratio = 0;
		if (!x.price) x.price = 0;
	});
	return feeds;
}

export async function loadUserData(): Promise<void> {
	try {
		const res = await fetch('/api/me/data');
		if (res.ok) {
			const payload = (await res.json()) as { feeds?: Feed[]; rations?: State[] };
			appState.userFeeds = initFeedFields(payload.feeds || []);
			appState.userRations = payload.rations || [];
			return;
		}
		if (pb.authStore.isValid) {
			const [feeds, rations] = await Promise.all([
				pb.collection('feeds').getFullList<Feed>({ sort: '-created' }),
				pb.collection('rations').getFullList<State>({ sort: '-created' })
			]);
			appState.userFeeds = initFeedFields(feeds || []);
			appState.userRations = rations || [];
			return;
		}
		appState.userFeeds = [];
		appState.userRations = [];
	} catch (err) {
		console.error(err);
		appState.userFeeds = [];
		appState.userRations = [];
	}
}
