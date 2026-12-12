<script lang="ts">
	// Four steps from inputs to the mix. Icons are drawn for this app (feed, requirements,
	// feasible region, mix disc), in line style, with one accent mark each.
	const steps = [
		{
			id: 'feeds',
			title: 'Τροφές και τιμές',
			text: 'Οι πρώτες ύλες που έχεις, με κόστος ανά κιλό και, αν θέλεις, όρια συμμετοχής.'
		},
		{
			id: 'reqs',
			title: 'Απαιτήσεις του ζώου',
			text: 'Ελάχιστα και μέγιστα θρεπτικών συστατικών για είδος, κατηγορία και στάδιο.'
		},
		{
			id: 'lp',
			title: 'Γραμμικός προγραμματισμός',
			text: 'Ο αλγόριθμος simplex ψάχνει, μέσα σε όλα τα επιτρεπτά μείγματα, το φθηνότερο.'
		},
		{
			id: 'mix',
			title: 'Φθηνότερο μείγμα',
			text: 'Κιλά ανά τροφή, κόστος, αποτύπωμα CO₂-eq και έλεγχος κάθε απαίτησης.'
		}
	];
</script>

<ol class="flow">
	{#each steps as s, i}
		<li>
			<svg class="icon" viewBox="0 0 40 40" aria-hidden="true">
				{#if s.id === 'feeds'}
					<path d="M13 36 C13 27 13 18 13 7" />
					<ellipse cx="13" cy="7.5" rx="2" ry="3.4" />
					{#each [13, 20, 27] as y}
						<ellipse cx="9.4" cy={y} rx="2.1" ry="3.9" transform="rotate(-32 9.4 {y})" />
						<ellipse cx="16.6" cy={y} rx="2.1" ry="3.9" transform="rotate(32 16.6 {y})" />
					{/each}
					<path d="M22.5 22 h8.5 l5 5 l-5 5 h-8.5 z" />
					<circle cx="26" cy="27" r="1.4" class="accent-fill" />
				{:else if s.id === 'reqs'}
					<rect x="8" y="7" width="24" height="29" rx="2" />
					<rect x="15" y="4" width="10" height="6" rx="1.5" />
					<path d="M13 14.5 l4 2 l-4 2 M13 20.5 h4" class="accent" />
					<path d="M17 24 l-4 2 l4 2 M13 30 h4" />
					<path d="M21 17.5 h7 M21 27 h7" />
				{:else if s.id === 'lp'}
					<path d="M6 34 V6 M6 34 H34" />
					<path d="M11 29 L11 16 L20 10 L30 17 L27 29 Z" class="region" />
					<path d="M4 21 L20 9.5" class="dash" />
					<circle cx="11" cy="16" r="2.4" class="accent-fill" />
				{:else}
					<circle cx="20" cy="20" r="14" />
					<path d="M20 20 L20 6 A14 14 0 0 1 33.3 24.3 Z" class="accent-fill" />
					<path d="M20 20 L9 28.7 M20 20 L26.5 32.4" />
					<circle cx="20" cy="20" r="4.5" class="hole" />
				{/if}
			</svg>
			<span class="num">{i + 1}</span>
			<h3>{s.title}</h3>
			<p>{s.text}</p>
		</li>
	{/each}
</ol>

<style>
	.flow {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 32px;
		position: relative;
		margin-top: 28px;
	}
	/* one thin rail behind the icons links the steps */
	.flow::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 24px;
		border-top: 1px solid var(--line);
	}
	li {
		position: relative;
		display: grid;
		gap: 6px;
		align-content: start;
	}
	.icon {
		width: 48px;
		height: 48px;
		padding: 4px;
		background: var(--bg);
		box-sizing: content-box;
		margin-left: -4px;
		fill: none;
		stroke: var(--ink);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.icon .accent {
		stroke: var(--accent);
	}
	.icon .accent-fill {
		fill: var(--accent);
		stroke: none;
	}
	.icon .region {
		fill: var(--card-2);
	}
	.icon .dash {
		stroke: var(--muted);
		stroke-dasharray: 2.5 2.5;
	}
	.icon .hole {
		fill: var(--bg);
	}
	.num {
		margin-top: 8px;
		font: 600 13px/1 var(--sans);
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	h3 {
		font: 600 17px/1.3 var(--sans);
		color: var(--ink);
	}
	p {
		color: var(--muted);
		max-width: 32ch;
	}
	@media (max-width: 860px) {
		.flow {
			grid-template-columns: minmax(0, 1fr);
			gap: 22px;
		}
		.flow::before {
			top: 0;
			bottom: 0;
			left: 27px;
			right: auto;
			border-top: 0;
			border-left: 1px solid var(--line);
		}
		li {
			grid-template-columns: 56px minmax(0, 1fr);
			column-gap: 14px;
			row-gap: 4px;
		}
		.icon {
			grid-row: 1 / 4;
			margin-left: 0;
		}
		.num {
			margin-top: 4px;
		}
	}
</style>
