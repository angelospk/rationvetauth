<script lang="ts">
	import { onMount } from 'svelte';
	import { MIX_COLORS } from '$lib/ration/MixDisc.svelte';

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
	const R = 46; // the pie is drawn as a stroke of width 2R on a circle of radius R
	const C = 2 * Math.PI * R;
	const rows = feeds.map((f, i) => {
		const start = feeds.slice(0, i).reduce((s, g) => s + g.pct, 0);
		const y = 60 + i * 58;
		return {
			...f,
			y,
			color: MIX_COLORS[i],
			len: (f.pct / 100) * C,
			offset: -(start / 100) * C,
			path: `M178 ${y - 6} C 255 ${y - 6}, 250 ${CY}, ${CX - 2 * R + 6} ${CY}`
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

<svg
	bind:this={svgEl}
	class="hero"
	viewBox="0 0 560 400"
	role="img"
	aria-labelledby="hero-title hero-desc"
>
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
					<animateMotion dur="2.8s" begin="{(i * 0.37 + k * 0.93).toFixed(2)}s" repeatCount="indefinite">
						<mpath href="#hero-p{i}" />
					</animateMotion>
					<animate
						attributeName="opacity"
						values="0;1;1;0"
						keyTimes="0;0.15;0.85;1"
						dur="2.8s"
						begin="{(i * 0.37 + k * 0.93).toFixed(2)}s"
						repeatCount="indefinite"
					/>
				</circle>
			{/each}
		{/if}
	{/each}

	<g transform="rotate(-90 {CX} {CY})">
		<circle cx={CX} cy={CY} r={2 * R} class="ring" />
		{#each rows as r, i}
			<circle
				cx={CX}
				cy={CY}
				r={R}
				fill="none"
				stroke={r.color}
				stroke-width={2 * R}
				stroke-dasharray="{reduce ? r.len : 0} {C}"
				stroke-dashoffset={r.offset}
			>
				{#if !reduce}
					<animate
						attributeName="stroke-dasharray"
						from="0 {C}"
						to="{r.len} {C}"
						begin="{0.5 + i * 0.3}s"
						dur="0.9s"
						fill="freeze"
						calcMode="spline"
						keySplines="0.2 0 0.2 1"
					/>
				{/if}
			</circle>
		{/each}
	</g>
	<circle cx={CX} cy={CY} r="30" class="hole" />
	<text x={CX} y={CY + 5} text-anchor="middle" class="label">100 kg</text>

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
			<animate attributeName="stroke-dashoffset" from="1" to="0" begin="2s" dur="1.6s" fill="freeze" calcMode="spline" keySplines="0.3 0 0.2 1" />
		{/if}
	</path>
	<g opacity={reduce ? 1 : 0}>
		{#if !reduce}
			<animate attributeName="opacity" from="0" to="1" begin="3.3s" dur="0.5s" fill="freeze" />
		{/if}
		<circle cx="338" cy="337" r="5" class="knee" />
		{#if !reduce}
			<circle cx="338" cy="337" r="5" class="pulse">
				<animate attributeName="r" values="5;15" dur="2.2s" begin="3.6s" repeatCount="indefinite" />
				<animate attributeName="opacity" values="0.7;0" dur="2.2s" begin="3.6s" repeatCount="indefinite" />
			</circle>
		{/if}
		<text x="354" y="324" class="small strong">−12% CO₂ · +0,6% κόστος</text>
	</g>
</svg>

<style>
	.hero {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
		font-family: var(--sans);
		font-variant-numeric: tabular-nums;
	}
	.route {
		fill: none;
		stroke: var(--line);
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
	.ring {
		fill: none;
		stroke: var(--line);
		stroke-width: 1;
	}
	.hole {
		fill: var(--bg);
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
	.pulse {
		fill: none;
		stroke: var(--accent);
		stroke-width: 1.5;
	}
</style>
