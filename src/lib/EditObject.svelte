<script lang="ts">
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';
	import { getModalStore } from '@skeletonlabs/skeleton';
	import type { ModalSettings } from '@skeletonlabs/skeleton';
	import type { Column, Feed } from './stores/types';
	import FeedDetails from './FeedDetails.svelte';
	import { appState } from './stores/data.svelte';
	const modalStore = getModalStore();

	let { detailed, records = $bindable([]), objectData = $bindable(), metrics } = $props();
	let marketPrice = $state('');
	let priceSource = $state('');
	let priceUpdated = $state('');
	const priceKey = () => `rv.market-price:${objectData?.id ?? objectData?.Title ?? ''}`;
	$effect(() => {
		if (objectData?.id || objectData?.Title) {
			try {
				const saved = JSON.parse(localStorage.getItem(priceKey()) || '{}');
				const publicPrice = appState.marketPrices.find((item) => item.feed === objectData?.id);
				marketPrice = saved.price ?? (publicPrice?.price != null ? String(publicPrice.price) : '');
				priceSource = saved.source ?? '';
				priceSource ||= publicPrice?.source ?? '';
				priceUpdated = saved.updated ?? publicPrice?.observedAt?.slice(0, 10) ?? '';
			} catch { /* local storage can be unavailable */ }
		}
	});
	function saveMarketPrice() {
		try {
			localStorage.setItem(priceKey(), JSON.stringify({ price: marketPrice, source: priceSource, updated: priceUpdated || new Date().toISOString().slice(0, 10) }));
			priceUpdated ||= new Date().toISOString().slice(0, 10);
			te.message = 'Η τιμή αγοράς ενημερώθηκε.';
			toastStore.trigger(te);
		} catch { /* local storage can be unavailable */ }
	}
	function priceIsStale() {
		if (!priceUpdated) return false;
		return Date.now() - new Date(priceUpdated).getTime() > 7 * 86400000;
	}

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
		<div class="market-price" aria-label="Τιμή αγοράς">
			<strong>Τιμή αγοράς</strong>
			<label>€/kg<input type="number" min="0" step="0.01" bind:value={marketPrice} placeholder="—" /></label>
			<label>Πηγή<input bind:value={priceSource} placeholder="π.χ. τιμολόγιο ή αγορά" /></label>
			<label>Ενημέρωση<input type="date" bind:value={priceUpdated} /></label>
			<button class="secondary" type="button" onclick={saveMarketPrice}>Αποθήκευση τιμής</button>
			{#if priceUpdated}<small>Τελευταία ενημέρωση: {priceUpdated}{priceIsStale() ? ' · χρειάζεται έλεγχο' : ''}</small>{/if}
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
	.market-price { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; align-items: end; width: 100%; padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: color-mix(in srgb, var(--accent) 5%, var(--bg)); }
	.market-price strong, .market-price small { grid-column: 1 / -1; color: var(--muted); }
	.market-price label { display: grid; gap: 4px; color: var(--muted); font-size: 12px; }
	.market-price input { min-width: 0; }
</style>
