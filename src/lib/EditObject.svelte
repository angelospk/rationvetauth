<script lang="ts">
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';
	import { getModalStore } from '@skeletonlabs/skeleton';
	import type { ModalSettings } from '@skeletonlabs/skeleton';
	import type { Column, Feed } from './stores/types';
	import FeedDetails from './FeedDetails.svelte';
	const modalStore = getModalStore();

	let { detailed, records = $bindable([]), objectData = $bindable(), metrics } = $props();

	const modal: ModalSettings = {
		type: 'confirm',
		// Data
		title: 'Παρακαλώ Επιβεβαιώστε για Διαγραφή',
		body: 'Αφού διαγραφεί η τροφή, δεν θα μπορούν να εμφανίζονται σωστά οι πίνακες διαμόρφωση σιτηρεσίων που τη χρησιμοποιούν. Είστε σίγουροι ότι θέλετε να τη διαγράψετε;',
		buttonTextConfirm: 'Επιβεβαίωση',
		buttonTextCancel: 'Ακύρωση',
		// TRUE if confirm pressed, FALSE if cancel pressed
		response: async (r: boolean) => {
			if (r) {
				try {
					const response = await fetch(`/api/me/feeds/${objectData.id}`, { method: 'DELETE' });
					if (!response.ok) throw new Error(await response.text());
					records = records.filter((x) => x.id != objectData.id);
					te.message = 'Διαγράφτηκε!';
					toastStore.trigger(te);
				} catch (err) {
					te.message = 'Η διαγραφή απέτυχε!';
					toastStore.trigger(te);
					console.log(err);
				}
			}
		}
	};

	const toastStore = getToastStore();
	let te: ToastSettings = {
		message: 'This message will auto-hide after 3 seconds.',
		timeout: 1000
	};
	async function del() {
		modalStore.close();
		modalStore.trigger(modal);
	}
	async function test() {}
	const saveChanges = async () => {
		try {
			const response = await fetch(`/api/me/feeds/${objectData.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(objectData)
			});
			if (!response.ok) throw new Error(await response.text());
			const updated = await response.json();
			objectData = updated;
			te.message = 'Αποθηκεύτηκε επιτυχώς!';
			toastStore.trigger(te);
		} catch (err) {
			te.message = 'Η αποθήκευση απέτυχε!';
			toastStore.trigger(te);
			console.log(err);
		}
	};
</script>

<div class="card p-3 bg-opacity-10">
	<div class="flex-container">
		<div class="form-item mx-auto flex justify-between">
			<div class="flex w-">
				<p class="text-black">Τίτλος:</p>
				<input class="rounded-lg" type="text" bind:value={objectData.Title} />
			</div>
			<button aria-label="Διαγραφή ζωοτροφής" class="sm:ml-3" onclick={del}>
				<svg
					class="w-6 h-6 text-red-800 dark:text-white"
					aria-hidden="true"
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 18 20"
				>
					<path
						stroke="currentColor"
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M1 5h16M7 8v8m4-8v8M7 1h4a1 1 0 0 1 1 1v3H6V2a1 1 0 0 1 1-1ZM3 5h12v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5Z"
					/>
				</svg>
			</button>
		</div>
		<FeedDetails {detailed} {metrics} bind:objectData />
	</div>
	<button
		class="mt-3 koumpi"
		onclick={(e) => {
			e.preventDefault();
			saveChanges();
		}}>Αποθήκευση</button
	>
</div>

<style>
	.flex-container {
		display: flex;
		flex-wrap: wrap; /* Allow items to wrap to a new line */
		gap: 1rem; /* Adjust the gap between items */
	}

	.form-item {
		display: flex;
		align-items: center;
	}
</style>
