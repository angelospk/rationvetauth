<script lang="ts">
	import AccordionSaveShare from '../../lib/AccordionSaveShare.svelte';
	import EditableTable from '#lib/EditableTable.svelte';
	import { authState } from '#lib/pocketbase.svelte.ts';
	import type { State } from '#lib/stores/types.ts';
	import RationInfo from '#lib/RationInfo.svelte';
	import { onMount } from 'svelte';
	import ModeSwitch from '#lib/ration/ModeSwitch.svelte';

	let { data } = $props();
	let record = $state<State | undefined>();
	let loadedTable = $state(false);
	let initializedId = $state<string | null>(null);
	let hasMounted = $state(false);
	let currentState = $state<State>({
		rationName: '',
		producerName: '',
		totalWeight: 0,
		tableState: { selfeeds: [], extraCols: [] }
	} as unknown as State);
	let rationName = $state('');
	let producerName = $state(authState.user?.name || '');
	let currentDate = $state<string>(new Date().toISOString().split('T')[0]);
	function saveManualDraft() {
		try {
			sessionStorage.setItem(
				'rv.manual-draft',
				JSON.stringify({ currentState, rationName, producerName, currentDate })
			);
			sessionStorage.setItem(
				'rv.handoff',
				JSON.stringify({ ...currentState, rationName, producerName, date: currentDate })
			);
		} catch {
			/* ignore */
		}
	}
	function restoreManualDraft() {
		try {
			const raw = sessionStorage.getItem('rv.manual-draft');
			if (!raw) return;
			const d = JSON.parse(raw);
			currentState = d.currentState ?? currentState;
			rationName = d.rationName ?? '';
			producerName = d.producerName ?? producerName;
			currentDate = d.currentDate ?? currentDate;
		} catch {
			/* ignore */
		}
	}

	onMount(() => {
		if (data.ration) {
			hasMounted = true;
			return;
		}
		restoreManualDraft();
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
		initializedId = '';
		hasMounted = true;
	});

	$effect(() => {
		if (!hasMounted) return;
		const id = data.ration_id || '';
		if (initializedId === id) return;
		initializedId = id;
		if (data.ration) {
			record = data.ration;
			rationName = data.ration.rationName ?? '';
			producerName = data.ration.producerName ?? '';
			currentDate = data.ration.date ?? currentDate;
			loadedTable = true;
			return;
		}
		if (id) return;
		record = undefined;
		loadedTable = false;
	});
</script>

<div class="hide-scrollbar">
	<div class="mtitle print:hidden">
		<h1>Νέο σιτηρέσιο</h1>
		<ModeSwitch current="manual" onbeforechange={saveManualDraft} />
	</div>
	<form id="FeedRationForm" onsubmit={(e) => e.preventDefault()}>
		<div class="step print:hidden">
			<h2>Στοιχεία σιτηρεσίου</h2>
		</div>

		<div class="info">Τα στοιχεία αυτά εμφανίζονται στην αποθήκευση και στην εκτύπωση.</div>
		<RationInfo bind:rationName bind:producerName bind:currentDate editable={true} />
		<!-- <GeneralInfo bind:rationName={rationName} bind:producerName={producerName} bind:currentDate /> -->

		<hr />

		<div class="step print:hidden">
			<h2>Τροφές και ποσότητες</h2>
		</div>
		<div class="hidden print:block text-center text-lg my-3">Πίνακας Σιτηρεσίου</div>
		<div class="info">
			Πρόσθεσε δημόσιες ή δικές σου τροφές και συμπλήρωσε κιλά ή ποσοστά.<br />
		</div>

		{#key data.ration_id || 'new'}
			{#if !loadedTable}
				<EditableTable bind:rationName bind:producerName bind:currentState />
			{:else}
				<EditableTable stage2Read={record} bind:rationName bind:producerName bind:currentState />
			{/if}
		{/key}
		<div class="step print:hidden">
			<h2>Αποθήκευση και διαμοιρασμός</h2>
		</div>
		<div class="info">
			Επιλέξτε μια ή και περισσότερες από τις παρακάτω επιλογές.<br />
		</div>
		<AccordionSaveShare bind:currentState bind:currentDate></AccordionSaveShare>
	</form>
	<hr class="my-3 print:hidden" />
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
