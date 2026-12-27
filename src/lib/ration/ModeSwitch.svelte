<script lang="ts">
	// Two ways to build the same ration; this switch sits at the top of both pages.
	let { current, onbeforechange }: { current: 'auto' | 'manual'; onbeforechange?: () => void } =
		$props();
	const modes = [
		{
			id: 'auto',
			href: '/newration/linear',
			title: 'Υπολογισμός',
			note: 'βρίσκει το φθηνότερο μείγμα'
		},
		{ id: 'manual', href: '/newration', title: 'Χειροκίνητη σύνθεση', note: 'βάζεις εσύ τα κιλά' }
	] as const;
</script>

<nav class="modes" aria-label="Τρόπος σύνθεσης">
	{#each modes as m}
		<a
			href={m.href}
			onclick={() => onbeforechange?.()}
			aria-current={current === m.id ? 'page' : undefined}
		>
			<b>{m.title}</b><span>{m.note}</span>
		</a>
	{/each}
</nav>

<style>
	.modes {
		display: inline-grid;
		grid-template-columns: 1fr 1fr;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 3px;
		gap: 3px;
		max-width: 100%;
		text-align: left;
	}
	@media print {
		.modes {
			display: none !important;
		}
	}
	a {
		display: grid;
		gap: 1px;
		padding: 7px 14px;
		min-height: 44px;
		border-radius: 2px;
		color: var(--muted);
		font: 13px/1.3 var(--sans);
	}
	a b {
		font-size: 15px;
		font-weight: 600;
	}
	a:hover {
		color: var(--ink);
	}
	a[aria-current='page'] {
		background: var(--card-2);
		color: var(--ink);
		box-shadow: inset 0 -2px 0 var(--accent);
	}
	a[aria-current='page'] span {
		color: var(--muted);
	}
</style>
