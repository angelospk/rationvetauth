<script lang="ts" module>
	export const MIX_COLORS = [
		'#f4bd65',
		'#94c8ed',
		'#dc896b',
		'#e8dbab',
		'#92a9ad',
		'#b4a189',
		'#6f7d8c',
		'#a3c58f',
		'#c79bd1',
		'#7fb7a8'
	];

	const GRAIN_COUNT = 2400;
	const GRAIN_RADIUS_NORM = new Float32Array(GRAIN_COUNT);
	const GRAIN_SIN = new Float32Array(GRAIN_COUNT);
	const GRAIN_COS = new Float32Array(GRAIN_COUNT);
	const GRAIN_PCT = new Float32Array(GRAIN_COUNT);
	const GRAIN_ROT_COS = new Float32Array(GRAIN_COUNT);
	const GRAIN_ROT_SIN = new Float32Array(GRAIN_COUNT);
	const GRAIN_ALPHA = new Float32Array(GRAIN_COUNT);
	const GRAIN_RX = new Float32Array(GRAIN_COUNT);
	const GRAIN_RY = new Float32Array(GRAIN_COUNT);

	{
		let seed = 97;
		const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		for (let j = 0; j < GRAIN_COUNT; j++) {
			const a = j * 2.39996323;
			const rot = a + rnd() * 0.65;
			GRAIN_RADIUS_NORM[j] = Math.sqrt((j + 0.5) / GRAIN_COUNT) * 0.956;
			GRAIN_SIN[j] = Math.sin(a);
			GRAIN_COS[j] = Math.cos(a);
			GRAIN_PCT[j] = ((a / (Math.PI * 2)) % 1) * 100;
			GRAIN_ROT_COS[j] = Math.cos(rot);
			GRAIN_ROT_SIN[j] = Math.sin(rot);
			GRAIN_ALPHA[j] = 0.72 + 0.28 * rnd();
			GRAIN_RX[j] = 6 + rnd() * 1.7;
			GRAIN_RY[j] = 9 + rnd() * 1.4;
		}
	}
</script>

<script lang="ts">
	// Sunflower (golden-angle) disc: each grain belongs to the feed whose
	// angular share it falls in, so a feed's share of the disc = its % of the mix.
	// `empty` draws the same grains in one quiet tone, before there is a mix.
	let { shares, label, empty = false }: { shares: number[]; label: string; empty?: boolean } =
		$props();
	let canvas: HTMLCanvasElement | undefined = $state();

	$effect(() => {
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const size = canvas.width;
		const c = size / 2;
		const scale = size / 1000;
		const total = shares.reduce((s, v) => s + v, 0) || 1;
		const pcts = shares.map((v) => (100 * v) / total);
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, size, size);
		for (let j = 0; j < GRAIN_COUNT; j++) {
			const r = GRAIN_RADIUS_NORM[j] * c;
			let pct = GRAIN_PCT[j];
			let i = 0;
			while (i < pcts.length - 1 && pct > pcts[i]) pct -= pcts[i++];
			const tx = c + r * GRAIN_SIN[j];
			const ty = c - r * GRAIN_COS[j];
			const rc = GRAIN_ROT_COS[j] * scale;
			const rs = GRAIN_ROT_SIN[j] * scale;
			ctx.setTransform(rc, rs, -rs, rc, tx, ty);
			ctx.fillStyle = empty ? '#8b8f96' : MIX_COLORS[i % MIX_COLORS.length];
			ctx.globalAlpha = empty ? GRAIN_ALPHA[j] * 0.35 : GRAIN_ALPHA[j];
			ctx.beginPath();
			ctx.ellipse(0, 0, GRAIN_RX[j], GRAIN_RY[j], 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = '#14171b';
			ctx.globalAlpha = empty ? 0.2 : 0.45;
			ctx.beginPath();
			ctx.ellipse(0, 0, 0.85, 6, 0, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
	});
</script>

<div class="disc" role="img" aria-label={label}>
	<canvas bind:this={canvas} width="600" height="600" aria-hidden="true"></canvas>
</div>

<style>
	.disc {
		width: 100%;
		max-width: 200px;
		aspect-ratio: 1;
	}
	canvas {
		width: 100%;
		height: 100%;
		display: block;
	}
</style>
