<script lang="ts">
	import AccordionSaveShare from '../../lib/AccordionSaveShare.svelte';
	import EditableTable from '$lib/EditableTable.svelte';
	import { authState, pb } from '$lib/pocketbase.svelte';
	import type { State } from '$lib/stores/types';
	import RationInfo from '$lib/RationInfo.svelte';
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import ModeSwitch from '$lib/ration/ModeSwitch.svelte';

	let record = $state<State>();
	let loadedTable = $state(false);
	let currentState = $state<State>({
		rationName: '',
		producerName: '',
		totalWeight: 0,
		tableState: { selfeeds: [], extraCols: [] }
	} as unknown as State);
	let rationName = $state('');
	let producerName = $state(authState.user?.name || '');
	let currentDate = $state<string>(new Date().toISOString().split('T')[0]);

	onMount(() => {
		// A mix handed over from the automatic page ("Συνέχισε χειροκίνητα"), read once.
		try {
			const raw = sessionStorage.getItem('rv.handoff');
			if (raw) {
				sessionStorage.removeItem('rv.handoff');
				record = JSON.parse(raw) as State;
				rationName = record.rationName ?? '';
				producerName = record.producerName ?? producerName;
				loadedTable = true;
			}
		} catch {
			/* no handoff: start with an empty table */
		}
	});
	async function loadration() {
		try {
			record = await pb.collection('rations').getOne($page.data.ration_id);
		} catch (error) {
			console.log(error);
		}
		loadedTable = true;
		rationName = record?.rationName ?? '';
		producerName = record?.producerName ?? '';
	}

	$effect(() => {
		if ($page.data?.ration_id) {
			loadration().then(() => console.log('loaded'));
		}
	});
</script>

<div class="hide-scrollbar">
	<div class="mtitle print:hidden">
		<h1>Νέο σιτηρέσιο</h1>
		<ModeSwitch current="manual" />
	</div>
	<form id="FeedRationForm" onsubmit={(e) => e.preventDefault()}>
		<div class="step print:hidden">
			<h2>Βήμα 1: Γενικές Πληροφορίες</h2>
		</div>

		<div class="info">
			Συμπληρώστε μόνο αν έχετε σκοπό να αποθηκεύσετε ή να αποστείλετε το σιτηρέσιο.
		</div>
		<RationInfo bind:rationName bind:producerName bind:currentDate editable={true} />
		<!-- <GeneralInfo bind:rationName={rationName} bind:producerName={producerName} bind:currentDate /> -->

		<hr />

		<div class="step print:hidden">
			<h2>Βήμα 2: Εισαγωγή Τροφών</h2>
		</div>
		<div class="hidden print:block text-center text-lg my-3">Πίνακας Σιτηρεσίου</div>
		<div class="info">
			Σημείωση: Προσθέστε τροφές πατώντας στο "Δημόσιες Τροφές".<br />
		</div>

		{#if !loadedTable}
			<EditableTable bind:rationName bind:producerName bind:currentState />
		{:else}
			<EditableTable stage2Read={record} bind:rationName bind:producerName bind:currentState />
		{/if}
		<div class="step print:hidden">
			<h2>Βήμα 3: Αποθήκευση / Διαμοιρασμός</h2>
		</div>
		<div class="info">
			Επιλέξτε μια ή και περισσότερες από τις παρακάτω επιλογές.<br />
		</div>
		<AccordionSaveShare bind:currentState bind:currentDate></AccordionSaveShare>
	</form>
	<hr class="my-3" />
	<p class="srcnote print:hidden">
		1. Πηγή Δημόσιων Τροφών: Π. Φλώρου-Πανέρη, Ε. Χρηστάκη, και Η. Γιάννενας, Ζωοτροϕές και
		καταρτισµός σιτηρεσίων. Θεσσαλονίκη: Τζίολα, 2013
	</p>
</div>

<style lang="postcss">
	.mtitle {
		display: grid;
		gap: 14px;
		justify-items: start;
		text-align: left;
		width: min(1250px, 100%);
		margin: 0 auto;
		padding: 18px 16px 26px;
	}
	.mtitle h1 {
		font: 650 32px/1.15 var(--sans);
		letter-spacing: -0.022em;
		color: var(--ink);
	}
	.step h2 {
		font: 650 22px/1.2 var(--sans);
		letter-spacing: -0.012em;
		color: var(--ink);
		margin: 26px 0 6px;
	}
	.info,
	.srcnote {
		color: var(--muted);
		font-size: 14px;
		margin-bottom: 12px;
	}
	.srcnote {
		font-size: 12.5px;
	}
	@media (max-width: 600px) {
		.mtitle h1 {
			font-size: 26px;
		}
	}
</style>
