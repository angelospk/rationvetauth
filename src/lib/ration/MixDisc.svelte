<script lang="ts" module>
	export const MIX_COLORS = [
		'#f4bd65',
		'#94c8ed',
		'#dc896b',
		'#e8dbab',
		'#92a9ad',
		'#b4a189',
		'#f8f6f2',
		'#a3c58f',
		'#c79bd1',
		'#7fb7a8'
	];
</script>

<script lang="ts">
	// Sunflower (golden-angle) disc: each grain belongs to the feed whose
	// angular share it falls in, so a feed's share of the disc = its % of the mix.
	let { shares, label }: { shares: number[]; label: string } = $props();
	let canvas: HTMLCanvasElement | undefined = $state();

	$effect(() => {
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const size = canvas.width;
		const c = size / 2;
		const total = shares.reduce((s, v) => s + v, 0) || 1;
		const pcts = shares.map((v) => (100 * v) / total);
		ctx.clearRect(0, 0, size, size);
		let seed = 97;
		const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		const count = 2400;
		for (let j = 0; j < count; j++) {
			const a = j * 2.39996323;
			const r = Math.sqrt((j + 0.5) / count) * c * 0.956;
			let pct = ((a / (Math.PI * 2)) % 1) * 100;
			let i = 0;
			while (i < pcts.length - 1 && pct > pcts[i]) pct -= pcts[i++];
			ctx.save();
			ctx.translate(c + r * Math.sin(a), c - r * Math.cos(a));
			ctx.rotate(a + rnd() * 0.65);
			ctx.scale(size / 1000, size / 1000);
			ctx.fillStyle = MIX_COLORS[i % MIX_COLORS.length];
			ctx.globalAlpha = 0.72 + 0.28 * rnd();
			ctx.beginPath();
			ctx.ellipse(0, 0, 6 + rnd() * 1.7, 9 + rnd() * 1.4, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = '#14171b';
			ctx.globalAlpha = 0.45;
			ctx.beginPath();
			ctx.ellipse(0, 0, 0.85, 6, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		}
	});
</script>

<canvas bind:this={canvas} width="400" height="400" role="img" aria-label={label}></canvas>

<style>
	canvas {
		width: 100%;
		max-width: 200px;
		aspect-ratio: 1;
		display: block;
	}
</style>
