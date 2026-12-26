<script lang="ts">
	import { goto } from '$app/navigation';
	import { pb, loadUserData, syncServerSession } from '$lib/pocketbase.svelte';
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';
	let { text } = $props();
	const toastStore = getToastStore();
	let te: ToastSettings = {
		message: 'Δεν μπόρεσε να γίνει είσοδος μέσω Facebook. Δοκιμάστε άλλη μέθοδο',
		timeout: 3000,
		background: 'bg-red-600'
	};
	async function loginWithFacebook() {
		try {
			await pb.collection('users').authWithOAuth2({ provider: 'facebook' });
			if (!(await syncServerSession())) throw new Error('Αποτυχία συγχρονισμού σύνδεσης');
			await loadUserData();
			goto('/');
		} catch (err) {
			console.log(err);
			toastStore.trigger(te);
		}
	}
</script>

<button
	onclick={(e) => {
		e.preventDefault();
		loginWithFacebook();
	}}
	class="facebook-button text-xs sm:text-base btn flex items-center justify-center text-white transition-colors duration-200 transform bg-blue-600 rounded-md hover:bg-blue-500 focus:outline-none focus:bg-blue-500 focus:ring focus:ring-blue-700 focus:ring-opacity-50 active:bg-blue-700 px-4 py-2"
>
	<svg class="w-5 h-5 mr-2 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
		<path d="M22.675 0h-21.35C.597 0 0 .597 0 1.325v21.351C0 23.403.597 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.597 1.323-1.324V1.325C24 .597 23.403 0 22.675 0z" />
	</svg>
	{text} Facebook
</button>
