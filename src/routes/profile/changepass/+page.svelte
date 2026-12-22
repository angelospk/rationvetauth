<script lang="ts">
	import { enhance } from '$app/forms';
	import LoadingCircles from '$lib/Loading Circles.svelte';
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';

	const toastStore = getToastStore();
	let loading = $state(false);
	let password = $state('');
	let passwordConfirm = $state('');
	let oldPassword = $state('');
</script>

<form
	method="POST"
	action="?/changepass"
	use:enhance={() => {
		loading = true;
		return async ({ result }) => {
			loading = false;
			if (result.type === 'success') {
				oldPassword = '';
				password = '';
				passwordConfirm = '';
				const t: ToastSettings = {
					message: 'Επιτυχής αλλαγή κωδικού!',
					timeout: 3000,
					background: 'bg-green-600'
				};
				toastStore.trigger(t);
			} else {
				const msg =
					result.type === 'failure' && typeof result.data?.message === 'string'
						? result.data.message
						: 'Ο κωδικός δεν άλλαξε!';
				const t: ToastSettings = {
					message: msg,
					timeout: 3000,
					background: 'bg-red-600'
				};
				toastStore.trigger(t);
			}
		};
	}}
	class="mt-8 max-w-lg mx-auto"
>
	<div class="mt-6">
		<div class="text-center mb-2">
			<h1 class="text-xl underline">Αλλαγή κωδικού</h1>
		</div>
		<label for="oldpassword" class="block text-center">Παλιός</label>
		<input
			type="password"
			bind:value={oldPassword}
			name="oldpassword"
			id="oldpassword"
			placeholder="Παλιός Κωδικός"
			required
			class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
		/>
		<hr class="my-3" />
		<label for="password" class="block text-center">Νέος</label>
		<input
			type="password"
			bind:value={password}
			name="password"
			id="password"
			placeholder="Νέος Κωδικός"
			required
			class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
		/>
		<label for="passwordConfirm" class="sr-only">Επαλήθευση Νέου Κωδικού</label>
		<input
			type="password"
			bind:value={passwordConfirm}
			name="passwordConfirm"
			id="passwordConfirm"
			placeholder="Επαλήθευση Νέου Κωδικού"
			required
			class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
		/>
	</div>

	<div class="mt-6">
		{#if !loading}
			<button type="submit" class="w-full px-4 py-2 koumpi">Αλλαγή κωδικού</button>
		{:else}
			<LoadingCircles />
		{/if}
	</div>
</form>
