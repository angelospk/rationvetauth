<script lang="ts">
	import AccordionSaveShare from '../../lib/AccordionSaveShare.svelte';

	import EditableTable from '$lib/EditableTable.svelte';
	import {
		Accordion,
		AccordionItem,
		getToastStore,
		type PopupSettings,
		type ToastSettings
	} from '@skeletonlabs/skeleton';
	// Your Svelte component
	import { authState, pb } from '$lib/pocketbase.svelte';
	import type { State } from '$lib/stores/types';
	import RationInfo from '$lib/RationInfo.svelte';
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import ModeSwitch from '$lib/ration/ModeSwitch.svelte';
	const toastStore = getToastStore();
	let te: ToastSettings = {
		message: 'Δεν μπόρεσε να αποθηκευτεί το σιτηρέσιο.',
		timeout: 3000,
		background: 'bg-green-600'
	};
	const popupHover: PopupSettings = {
		event: 'hover',
		target: 'popupHover',
		placement: 'bottom'
	};
	let send2Email: string;
	let record = $state<State>();
	let loadedTable = $state(false);
	let currentState = $state<State>({
		rationName: '',
		producerName: '',
		totalWeight: 0,
		tableState: { selfeeds: [], extraCols: [] }
	} as State);
	let rationName = $state('');
	let producerName = $state(authState.user?.name || '');
	let currentDate = $state<string>(new Date().toISOString().split('T')[0]);

	async function saveRation() {
		let ration2save = { ...currentState };
		ration2save.date = currentDate;
		ration2save.user = authState.user?.id;
		if (ration2save.producerName == '') ration2save.producerName = authState.user?.name;
		console.log(ration2save);
		try {
			const record = await pb.collection('rations').create(ration2save);
			te.message = 'Ο πίνακας σιτηρεσίου αποθηκεύτηκε επιτυχώς!';
			te.background = 'bg-green-600';
			toastStore.trigger(te);
		} catch (error) {
			console.log(error);
			// te.message=+"Πληροφορίες: ".concat(error)
			te.background = 'bg-red-600';
			toastStore.trigger(te);
		}
	}
	let mounted = $state(false);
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
		mounted = true;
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
	const print = () => {
		window.print();
	};

	$effect(() => {
		if ($page.data?.ration_id) {
			loadration().then(() => console.log('loaded'));
		}
	});
</script>

<div class="hide-scrollbar">
	{#if mounted}
		<div class="mtitle print:hidden">
			<h1>Νέο σιτηρέσιο</h1>
			<ModeSwitch current="manual" />
		</div>
	{/if}
	{#if mounted}
		<form
			in:fly={{ y: 200, duration: 1000 }}
			id="FeedRationForm"
			onsubmit={(e) => e.preventDefault()}
		>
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
			<div class="info" style="">
				Σημείωση: Προσθέστε τροφές πατώντας στο "Δημόσιες Τροφές".<br />
			</div>

			{#if !loadedTable}
				<EditableTable bind:rationName bind:producerName bind:currentState />
			{:else}
				<EditableTable stage2Read={record} bind:rationName bind:producerName bind:currentState />
			{/if}
			<!-- {(currentState)} -->
			<div class="step print:hidden">
				<h2>Βήμα 3: Αποθήκευση / Διαμοιρασμός</h2>
			</div>
			<div class="info" style="">
				Επιλέξτε μια ή και περισσότερες από τις παρακάτω επιλογές.<br />
			</div>
			<AccordionSaveShare bind:currentState bind:currentDate></AccordionSaveShare>
		</form>
		<hr class="my-3" />
		<p class="srcnote print:hidden">
			1. Πηγή Δημόσιων Τροφών: Π. Φλώρου-Πανέρη, Ε. Χρηστάκη, και Η. Γιάννενας, Ζωοτροϕές και
			καταρτισµός σιτηρεσίων. Θεσσαλονίκη: Τζίολα, 2013
		</p>
	{/if}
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
