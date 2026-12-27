<script lang="ts">
	import { clipboard, getToastStore } from '@skeletonlabs/skeleton';
	import { authState, pb } from '$lib/pocketbase.svelte';
	import type { State } from '$lib/stores/types';
	import { appState } from './stores/data.svelte';
	import { page } from '$app/stores';
	const toastStore = getToastStore();
	let record = $state<State>();
	let copied = $state(false);
	let { currentState = $bindable(), currentDate = $bindable() } = $props();
	async function saveRation() {
		const ration = {
			...currentState,
			date: currentDate,
			user: authState.user?.id,
			producerName: currentState.producerName || authState.user?.name
		};
		try {
			const created = await pb.collection('rations').create<State>(ration);
			record = created;
			appState.userRations = [...appState.userRations, created];
			toastStore.trigger({ message: 'Το σιτηρέσιο αποθηκεύτηκε.', background: 'bg-green-600' });
		} catch {
			toastStore.trigger({
				message: 'Δεν μπόρεσε να αποθηκευτεί το σιτηρέσιο.',
				background: 'bg-red-600'
			});
		}
	}
	function copy() {
		copied = true;
		setTimeout(() => (copied = false), 1200);
	}
</script>

<div class="save-actions print:hidden" aria-label="Ενέργειες σιτηρεσίου">
	<button class="action" onclick={() => window.print()}
		><span aria-hidden="true">⎙</span><strong>Εκτύπωση</strong><small>Καθαρό PDF ή χαρτί</small
		></button
	>
	<button class="action" onclick={saveRation} disabled={!authState.user}
		><span aria-hidden="true">▣</span><strong>Αποθήκευση</strong><small
			>{authState.user ? 'Στον λογαριασμό σου' : 'Συνδέσου πρώτα'}</small
		></button
	>
	<details class="share">
		<summary class="action"
			><span aria-hidden="true">↗</span><strong>Διαμοιρασμός</strong><small
				>Άνοιξε μετά την αποθήκευση</small
			></summary
		>
		<div class="share-pop">
			{#if record?.id}<p>Αντέγραψε τον σύνδεσμο του σιτηρεσίου.</p>
				<code>{$page.url.origin}/ration/{record.id}</code><button
					class="copy"
					use:clipboard={`${$page.url.origin}/ration/${record.id}`}
					onclick={copy}>{copied ? 'Αντιγράφηκε ✓' : 'Αντιγραφή συνδέσμου'}</button
				>{:else}<p>Αποθήκευσε πρώτα το σιτηρέσιο.</p>{/if}
		</div>
	</details>
</div>

<style>
	.save-actions {
		display: flex;
		gap: 10px;
		align-items: stretch;
		justify-content: center;
		flex-wrap: wrap;
		margin: 18px auto;
		max-width: 760px;
	}
	.action {
		display: grid;
		grid-template-columns: auto 1fr;
		column-gap: 9px;
		align-items: center;
		text-align: left;
		min-width: 170px;
		padding: 10px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--ink);
		cursor: pointer;
	}
	.action span {
		grid-row: 1 / 3;
		font-size: 22px;
		color: var(--accent);
	}
	.action strong {
		font-size: 14px;
	}
	.action small {
		color: var(--muted);
		font-size: 11px;
	}
	.action:hover:not(:disabled) {
		border-color: var(--accent);
	}
	.action:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.share {
		position: relative;
	}
	.share summary {
		list-style: none;
	}
	.share summary::-webkit-details-marker {
		display: none;
	}
	.share-pop {
		position: absolute;
		bottom: calc(100% + 8px);
		right: 0;
		width: min(340px, 90vw);
		padding: 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--card-2);
		box-shadow: 0 12px 30px rgb(0 0 0 / 0.15);
		z-index: 5;
	}
	.share-pop p {
		margin: 0 0 8px;
		color: var(--muted);
		font-size: 13px;
	}
	code {
		display: block;
		overflow-wrap: anywhere;
		color: var(--ink);
		font-size: 12px;
		margin-bottom: 10px;
	}
	.copy {
		border: 1px solid var(--accent);
		padding: 7px 10px;
		color: var(--accent);
	}
	@media print {
		.save-actions {
			display: none !important;
		}
	}
</style>
