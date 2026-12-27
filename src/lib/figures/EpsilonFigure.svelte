<script lang="ts">
	// Schematic of the epsilon-constraint method (Haimes 1971) with N = 8 intervals.
	const N = 8;
	const X0 = 62; // F_min
	const X1 = 330; // F_max
	const KNEE = 3;
	const pts = Array.from({ length: N + 1 }, (_, k) => {
		const x = X1 - (k * (X1 - X0)) / N;
		const t = (X1 - x) / (X1 - X0);
		return { k, x, y: 168 - 138 * Math.pow(t, 2.6) };
	});
</script>

<figure class="eps">
	<div class="steps">
		<p class="tag">α · Όρια αποτυπώματος</p>
		<ol>
			<li><b>Ελάχιστο κόστος</b> → το αποτύπωμά του είναι το F<sub>max</sub></li>
			<li><b>Ελάχιστο αποτύπωμα</b> → το χαμηλότερο εφικτό F<sub>min</sub></li>
			<li>
				Για k = 0 … N: <span class="formula"
					>ε<sub>k</sub> = F<sub>max</sub> − k·(F<sub>max</sub> − F<sub>min</sub>)/N</span
				>
			</li>
			<li><b>Ελάχιστο κόστος</b> με F(x) ≤ ε<sub>k</sub> και όλες τις απαιτήσεις</li>
		</ol>
	</div>
	<div class="chartcol">
		<p class="tag">β · Καμπύλη κόστους–αποτυπώματος</p>
		<svg
			viewBox="0 0 360 214"
			role="img"
			aria-label="Σχηματική καμπύλη Pareto κόστους και αποτυπώματος με 9 σημεία"
		>
			<path d="M40 14 V182 H350" class="axis" />
			<path d="M{X0} 182 V{pts[N].y} H40 M{X1} 182 V{pts[0].y}" class="guide" />
			<polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} class="curve" />
			{#each pts as p}
				<circle
					cx={p.x}
					cy={p.y}
					r={p.k === KNEE ? 5 : 3.6}
					class={p.k === KNEE ? 'knee' : p.k === 0 || p.k === N ? 'end' : 'pt'}
				/>
			{/each}
			<text x={X0 + 10} y={pts[N].y + 4}>ελάχιστο αποτύπωμα</text>
			<text x={pts[KNEE].x - 8} y={pts[KNEE].y + 20} text-anchor="end">σημείο συμβιβασμού</text>
			<text x={X1} y={pts[0].y - 22} text-anchor="end">ελάχιστο κόστος</text>
			<text x={X0} y="198" text-anchor="middle">F<tspan dy="3" font-size="9">min</tspan></text>
			<text x={X1} y="198" text-anchor="middle">F<tspan dy="3" font-size="9">max</tspan></text>
			<text x="195" y="212" text-anchor="middle" class="title">Αποτύπωμα F(x)</text>
			<text x="14" y="98" text-anchor="middle" class="title" transform="rotate(-90 14 98)"
				>Κόστος C(x)</text
			>
		</svg>
	</div>
	<figcaption>Σχήμα 1. Η μέθοδος ε-περιορισμού [3], σχηματικά με N = 8 διαστήματα.</figcaption>
</figure>

<style>
	.eps {
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		gap: 28px;
		align-items: start;
		margin: 14px 0 18px;
		max-width: 900px;
		color: var(--muted);
		font-size: 13px;
	}
	.tag {
		color: var(--ink);
		font-weight: 600;
		margin-bottom: 8px;
	}
	ol {
		list-style: decimal;
		padding-left: 20px;
		display: grid;
		gap: 6px;
	}
	b {
		color: var(--ink);
		font-weight: 600;
	}
	.formula {
		display: block;
		margin-top: 4px;
		color: var(--ink);
		font-style: italic;
	}
	svg {
		display: block;
		width: 100%;
		max-width: 440px;
		height: auto;
		overflow: visible;
	}
	text {
		fill: var(--muted);
		font: 500 11px var(--sans);
	}
	.title {
		fill: var(--ink);
		font-weight: 600;
	}
	.axis {
		fill: none;
		stroke: var(--muted);
	}
	.guide {
		fill: none;
		stroke: var(--line);
		stroke-dasharray: 3 3;
	}
	.curve {
		fill: none;
		stroke: var(--blue);
		stroke-width: 2;
	}
	.pt {
		fill: var(--bg);
		stroke: var(--blue);
		stroke-width: 1.5;
	}
	.end {
		fill: var(--blue);
	}
	.knee {
		fill: var(--accent);
		stroke: var(--bg);
		stroke-width: 2;
	}
	figcaption {
		grid-column: 1 / -1;
		font-size: 12.5px;
	}
	@media (max-width: 700px) {
		.eps {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
