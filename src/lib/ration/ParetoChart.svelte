<script lang="ts">
	import type { ParetoPoint } from './solver';

	let {
		points,
		current,
		onpick
	}: {
		points: ParetoPoint[];
		current?: { footprint: number; costPerKg: number } | null;
		onpick?: (p: ParetoPoint) => void;
	} = $props();

	const W = 360;
	const H = 210;
	const L = 52;
	const R = 344;
	const T = 18;
	const B = 160;
	const nf = (n: number, d: number) =>
		n.toLocaleString('el-GR', { minimumFractionDigits: d, maximumFractionDigits: d });

	function range(vals: number[]) {
		let lo = Math.min(...vals);
		let hi = Math.max(...vals);
		if (hi - lo < 1e-9) {
			lo -= 0.01;
			hi += 0.01;
		}
		const pad = (hi - lo) * 0.08;
		return [lo - pad, hi + pad];
	}
	let fx = $derived(range(points.map((p) => p.footprint)));
	let fy = $derived(range(points.map((p) => p.costPerKg)));
	const x = (v: number) => L + ((v - fx[0]) / (fx[1] - fx[0])) * (R - L);
	const y = (v: number) => B - ((v - fy[0]) / (fy[1] - fy[0])) * (B - T);
	let ticksY = $derived([0, 1, 2, 3].map((i) => fy[0] + ((fy[1] - fy[0]) * (i + 0.5)) / 4));
	let ticksX = $derived([0, 1, 2].map((i) => fx[0] + ((fx[1] - fx[0]) * (i + 0.5)) / 3));
	let cheapest = $derived(points[0]);
	let greenest = $derived(points[points.length - 1]);
</script>

<svg
	viewBox="0 0 {W} {H}"
	class="chart"
	role="img"
	aria-label="Καμπύλη κόστους και αποτυπώματος: {points.length} βέλτιστες λύσεις"
>
	<text x="6" y="11">Κόστος €/kg</text>
	{#each ticksY as v}
		<path d="M{L} {y(v)}H{R}" stroke="var(--line)" />
		<text x={L - 6} y={y(v) + 4} text-anchor="end">{nf(v, 3)}</text>
	{/each}
	{#each ticksX as v}
		<text x={x(v)} y={B + 16} text-anchor="middle">{nf(v, 2)}</text>
	{/each}
	<text x={(L + R) / 2} y={H - 8} text-anchor="middle">Αποτύπωμα (kg CO₂-eq/kg)</text>
	<polyline
		points={points.map((p) => `${x(p.footprint)},${y(p.costPerKg)}`).join(' ')}
		fill="none"
		stroke="var(--blue)"
		stroke-width="2.5"
		stroke-linejoin="round"
	/>
	{#each points as p, i}
		{@const end = p === cheapest || p === greenest}
		<circle
			cx={x(p.footprint)}
			cy={y(p.costPerKg)}
			r={end ? 6 : 4.5}
			fill={p === cheapest ? 'var(--ink)' : p === greenest ? 'var(--blue)' : 'var(--muted)'}
			stroke="var(--card)"
			stroke-width="1.5"
			role="button"
			tabindex="0"
			aria-label={p === cheapest
				? 'Φθηνότερο μείγμα'
				: p === greenest
					? 'Μείγμα με χαμηλότερο αποτύπωμα'
					: `Λύση ${i + 1}`}
			onclick={() => onpick?.(p)}
			onkeydown={(e) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					onpick?.(p);
				}
			}}
			style="cursor:pointer"
		>
			<title
				>{p === cheapest ? 'Φθηνότερο' : p === greenest ? 'Χαμηλότερο αποτύπωμα' : `Λύση ${i + 1}`} ·
				{nf(p.footprint, 3)} kg CO₂-eq/kg · {nf(p.costPerKg, 3)} €/kg</title
			>
		</circle>
	{/each}
	{#if current}
		<circle
			cx={x(current.footprint)}
			cy={y(current.costPerKg)}
			r="9"
			fill="none"
			stroke="var(--ink)"
			stroke-width="2.5"
		/>
	{/if}
</svg>

<style>
	.chart {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
	}
	.chart text {
		font: 500 11px var(--sans);
		fill: var(--muted);
	}
</style>
