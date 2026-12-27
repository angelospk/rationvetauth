<script lang="ts">
	import { onMount } from 'svelte';
	import MixDisc, { MIX_COLORS } from '$lib/ration/MixDisc.svelte';

	// Illustrative broiler mix (% of the feed), not a solver result.
	const feeds = [
		{ name: 'Καλαμπόκι', pct: 55 },
		{ name: 'Σόγιας 48', pct: 26 },
		{ name: 'Κριθάρι', pct: 10 },
		{ name: 'Μπιζέλι', pct: 6 },
		{ name: 'Ιχνοστοιχεία', pct: 3 }
	];
	const CX = 420;
	const CY = 160;
	const R = 100; // the grain disc sits on this circle, as an HTML layer over the svg
	const shares = feeds.map((f) => f.pct);
	const rows = feeds.map((f, i) => {
		const y = 60 + i * 58;
		return {
			...f,
			y,
			color: MIX_COLORS[i],
			path: `M178 ${y - 6} C 255 ${y - 6}, 250 ${CY}, ${CX - R - 6} ${CY}`
		};
	});

	let reduce = $state(false);
	let svgEl: SVGSVGElement | undefined = $state();
	onMount(() => {
		reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (!svgEl || typeof IntersectionObserver === 'undefined') return;
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) {
				svgEl?.unpauseAnimations?.();
			} else {
				svgEl?.pauseAnimations?.();
			}
		});
		observer.observe(svgEl);
		return () => observer.disconnect();
	});
</script>

<div class="hero">
	<svg bind:this={svgEl} viewBox="0 0 560 400" role="img" aria-labelledby="hero-title hero-desc">
		<title id="hero-title">Από τις τροφές στο μείγμα</title>
		<desc id="hero-desc">
			Πέντε τροφές ρέουν σε ένα μείγμα. Από κάτω, η καμπύλη κόστους και αποτυπώματος δείχνει ότι
			λίγο ακριβότερο μείγμα μπορεί να έχει αισθητά μικρότερο αποτύπωμα.
		</desc>

		{#each rows as r, i}
			<path id="hero-p{i}" d={r.path} class="route" />
			<rect x="16" y={r.y - 13} width="10" height="10" fill={r.color} />
			<text x="36" y={r.y - 3} class="label">{r.name}</text>
			<text x="36" y={r.y + 17} class="pct">{r.pct}%</text>
			{#if !reduce}
				{#each [0, 1, 2] as k}
					<circle r="3.2" fill={r.color} opacity="0">
						<animateMotion dur="2.8s" begin="{(i * 0.37 + k * 0.93).toFixed(2)}s" repeatCount="3">
							<mpath href="#hero-p{i}" />
						</animateMotion>
						<animate
							attributeName="opacity"
							values="0;1;1;0"
							keyTimes="0;0.15;0.85;1"
							dur="2.8s"
							begin="{(i * 0.37 + k * 0.93).toFixed(2)}s"
							repeatCount="3"
						/>
					</circle>
				{/each}
			{/if}
		{/each}

		<text x={CX} y="40" text-anchor="middle" class="small">Παράδειγμα για 100 kg</text>

		<!-- cost–footprint curve -->
		<g class="axes">
			<path d="M290 296 V382 H540" />
		</g>
		<text x="290" y="288" class="small">κόστος</text>
		<text x="540" y="398" text-anchor="end" class="small">αποτύπωμα CO₂-eq</text>
		<path
			d="M302 302 C 330 352, 400 366, 532 372"
			pathLength="1"
			class="curve"
			stroke-dasharray="1"
			stroke-dashoffset={reduce ? 0 : 1}
		>
			{#if !reduce}
				<animate
					attributeName="stroke-dashoffset"
					from="1"
					to="0"
					begin="0.6s"
					dur="0.9s"
					fill="freeze"
					calcMode="spline"
					keySplines="0.3 0 0.2 1"
				/>
			{/if}
		</path>
		<g opacity={reduce ? 1 : 0}>
			{#if !reduce}
				<animate attributeName="opacity" from="0" to="1" begin="1.4s" dur="0.5s" fill="freeze" />
			{/if}
			<circle cx="338" cy="337" r="5" class="knee" />
			<text x="356" y="312" class="small strong">Λίγο ακριβότερο,</text>
			<text x="356" y="333" class="small strong">μικρότερο αποτύπωμα</text>
		</g>
	</svg>
	<div class="disc">
		<MixDisc {shares} label="Μείγμα: {feeds.map((f) => `${f.name} ${f.pct}%`).join(', ')}" />
	</div>
</div>

<style>
	.hero {
		position: relative;
	}
	/* same centre and radius as CX, CY, R in the 560 × 400 viewBox */
	.disc {
		position: absolute;
		left: 57.143%;
		top: 15%;
		width: 35.714%;
	}
	.disc :global(.disc) {
		max-width: none;
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
		font-family: var(--sans);
		font-variant-numeric: tabular-nums;
	}
	.route {
		fill: none;
		stroke: var(--muted);
		stroke-opacity: 0.55;
		stroke-width: 1;
		stroke-dasharray: 2 5;
	}
	.label {
		fill: var(--ink);
		font-size: 20px;
		font-weight: 600;
	}
	.pct,
	.small {
		fill: var(--muted);
		font-size: 16px;
		font-weight: 500;
	}
	.strong {
		fill: var(--ink);
		font-weight: 600;
	}
	.axes path {
		fill: none;
		stroke: var(--line);
	}
	.curve {
		fill: none;
		stroke: var(--blue);
		stroke-width: 2.5;
		stroke-linecap: round;
	}
	.knee {
		fill: var(--accent);
		stroke: var(--bg);
		stroke-width: 2;
	}
	@media (max-width: 600px) {
		.label {
			font-size: 22px;
		}
		.pct,
		.small {
			font-size: 18px;
		}
	}
</style>
