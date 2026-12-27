<script lang="ts">
	import { authState, pb, loadUserData } from '$lib/pocketbase.svelte';
	import {
		Accordion,
		AccordionItem,
		getModalStore
	} from '@skeletonlabs/skeleton';
	import EditObject from '$lib/EditObject.svelte';
	import { appState } from '$lib/stores/data.svelte';
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ModalSettings, ToastSettings } from '@skeletonlabs/skeleton';
	import { onMount } from 'svelte';
	import type { Feed } from '$lib/stores/types';
	import FeedDetails from '$lib/FeedDetails.svelte';
	const modalStore = getModalStore();
	let loaded = $state(false);
	const modal: ModalSettings = {
		type: 'component',
		body: 'Επέλεξε από τη λίστα τροφή για να φορτωθεί ως πρότυπο!',
		component: 'modalTrofes',
		response(r) {
			console.log(r);
			empty = r;
		},
		buttonTextCancel: 'Ακύρωση'
	};
	onMount(async () => { await loadUserData(); loaded = true; });
	function createEmpty(): Partial<Feed> {
		let empty: Partial<Feed> = {};
		for (let x of m) {
			(empty as any)[x.Title] = 0;
		}
		empty.Title = '';
		return empty;
	}
	let m: any = $derived(appState.metrics.filter((x) => x.cat));

	const toastStore = getToastStore();
	let te: ToastSettings = {
		message: 'This message will auto-hide after 3 seconds.',
		timeout: 1000
	};
	let detailed = $state(true);
	let empty = $state(createEmpty());
	const saveChanges = async () => {
		try {
			empty.user = authState.user?.id;
			const record = await pb.collection('feeds').create(empty);
			console.log('epistrofi:', record);
			try {
				appState.userFeeds = [record, ...appState.userFeeds];
				empty = createEmpty();
			} catch (err) {
				console.log(err);
			}
			te.message = 'Αποθηκεύτηκε επιτυχώς!';
			toastStore.trigger(te);
		} catch (err) {
			te.message = 'Η αποθήκευση απέτυχε!';
			toastStore.trigger(te);
			console.log(err);
		}
	};
</script>



	<svelte:head><title>Οι τροφές μου · Σιτηρέσια</title></svelte:head>
<div class="page-head">
	<div><p class="eyebrow">Ο λογαριασμός μου</p><h1>Οι τροφές μου</h1><p>Δικές σου τιμές και αναλύσεις που μπορείς να χρησιμοποιήσεις σε κάθε νέο σιτηρέσιο.</p></div>
	<a class="koumpi" href="/newration/linear">Χρήση σε νέο σιτηρέσιο</a>
	<div id="as" title="Εμφάνιση πλήρους ονόματος ή συντομογραφίας των χημικών συστάσεων">
		<label class="toggle card p-2 text-xs">
			<input class="checkbox" type="checkbox" bind:checked={detailed} />
			<p>Πλήρης ανάλυση</p>
		</label>
	</div>
</div>
{#if !loaded}<p class="empty">Φόρτωση τροφών…</p>{:else if appState.userFeeds.length === 0}<div class="empty card"><h2>Δεν έχεις δική σου τροφή</h2><p>Πρόσθεσε μία τροφή για να κρατήσεις τις δικές σου τιμές.</p></div>{/if}
<div>
<Accordion >
		{#each appState.userFeeds as da, i}
			<AccordionItem>
				{#snippet lead()}
					<svg
						class="w-6 h-6 text-[color:var(--ink)]"
						aria-hidden="true"
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 20 18"
					>
						<path
							stroke="currentColor"
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M4.109 17H1v-2a4 4 0 0 1 4-4h.87M10 4.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm7.95 2.55a2 2 0 0 1 0 2.829l-6.364 6.364-3.536.707.707-3.536 6.364-6.364a2 2 0 0 1 2.829 0Z"
						/>
					</svg>
				{/snippet}
				{#snippet summary()}
					<div class="flex justify-start">
						<p class="text-black ml-auto">{da?.Title}</p>
						<div class="text-xs ml-auto">{da.updated}</div>
					</div>
				{/snippet}
				{#snippet content()}
					<EditObject
						{detailed}
						bind:objectData={appState.userFeeds[i]}
						metrics={m}
						bind:records={appState.userFeeds}
					/>
				{/snippet}
			</AccordionItem>
		{/each}
		<hr />
		<AccordionItem>
			{#snippet lead()}
				<svg
					class="w-6 h-6 text-[color:var(--ink)]"
					aria-hidden="true"
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 20 18"
				>
					<path
						stroke="currentColor"
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M13 8h6m-3 3V5m-6-.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 11h3a4 4 0 0 1 4 4v2H1v-2a4 4 0 0 1 4-4Z"
					/>
				</svg>
			{/snippet}
			{#snippet summary()}
				<p class="text-center mr-[9rem]">Φτιάξε Νέα Τροφή!</p>
			{/snippet}
			{#snippet content()}
				<div class="card p-3">
					<div class="flex-container">
						<div class="flex justify-center w-full">
							<button
								aria-label="Πρότυπη ζωοτροφή"
								title="Βάλε μια από τις γνωστές τροφές ως πρότυπο!"
								class="koumpi mt-2"
								id="b2"
								onclick={() => {
									modalStore.trigger(modal);
								}}>Πρότυπο τροφής</button
							>
							<button
								aria-label="Κενή ζωοτροφή"
								class="sm:ml-3"
								onclick={() => {
									empty = createEmpty();
								}}
							>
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
						<div class="form-item mx-auto sm:mx-0 sm:mr-3">
							<p>Τίτλος:</p>
							<input class="rounded-lg ml-1" type="text" bind:value={empty.Title} />
						</div>
						<FeedDetails {detailed} metrics={m} bind:objectData={empty} />
						<button class="my-3 koumpi" onclick={saveChanges}>Αποθήκευση</button>
					</div>
				</div>
			{/snippet}
		</AccordionItem>
		<!-- ... -->
	</Accordion>
</div>

<style>
.page-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;text-align:left;width:min(1100px,100%);margin:0 auto 28px;padding:12px 16px 0}.page-head h1{font:650 clamp(30px,5vw,48px)/1.1 var(--sans);letter-spacing:-.03em}.eyebrow{color:var(--accent);font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}.page-head p:not(.eyebrow){color:var(--muted);margin-top:8px;max-width:60ch}.toggle{display:flex;align-items:center;gap:8px;white-space:nowrap}.empty{max-width:1100px;margin:32px auto;padding:24px;text-align:left}.empty h2{font-size:22px}.empty p{color:var(--muted);margin-top:8px}@media(max-width:640px){.page-head{display:grid;align-items:start}.page-head .koumpi{width:100%;text-align:center}}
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
