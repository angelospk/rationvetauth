<script lang="ts">
	import { clipboard, getToastStore } from '@skeletonlabs/skeleton';
	import { authState, pb } from '#lib/pocketbase.svelte.ts';
	import type { State } from '#lib/stores/types.ts';
	import { appState } from './stores/data.svelte';
	import { page } from '$app/state';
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
		><span class="icon" aria-hidden="true"
			><svg viewBox="0 0 24 24"
				><path
					d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"
				/></svg
			></span
		><strong>Εκτύπωση</strong><small>Καθαρό PDF ή χαρτί</small></button
	>
	<button class="action" onclick={saveRation} disabled={!authState.user}
		><span class="icon" aria-hidden="true"
			><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zM8 8h8v8H8z" /></svg></span
		><strong>Αποθήκευση</strong><small
			>{authState.user ? 'Στον λογαριασμό σου' : 'Συνδέσου πρώτα'}</small
		></button
	>
	<details class="share">
		<summary class="action"
			><span class="icon" aria-hidden="true"
				><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 13v6H5V6h6" /></svg></span
			><strong>Διαμοιρασμός</strong><small>Άνοιξε μετά την αποθήκευση</small></summary
		>
		<div class="share-pop">
			{#if record?.id}<p>Αντέγραψε τον σύνδεσμο του σιτηρεσίου.</p>
				<code>{page.url.origin}/ration/{record.id}</code><button
					class="copy"
					use:clipboard={`${page.url.origin}/ration/${record.id}`}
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
	.action .icon {
		grid-row: 1 / 3;
		width: 22px;
		height: 22px;
		color: var(--accent);
	}
	.action .icon svg {
		width: 100%;
		height: 100%;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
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
