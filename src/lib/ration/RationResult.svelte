<script lang="ts">
	import type { State } from '#lib/stores/types.ts';
	let { ration }: { ration: State } = $props();
	const solver = $derived((ration.tableState as any)?.solver);
	const rows = $derived((ration.tableState as any)?.selfeeds ?? []);
	const requirements = $derived(solver?.requirements ?? []);
	const checks = $derived(requirements.filter((r: any) => typeof r.achieved === 'number'));
	const passed = $derived(checks.filter((r: any) => r.ok !== false).length);
	const sourceLabel = (row: any) => row.footprint == null ? 'λείπει αποτύπωμα' : row.proxy ? 'κατά προσέγγιση' : 'καταχωρισμένο';
</script>

<section class="result-summary" aria-labelledby="result-summary-title">
	<div class="summary-head">
		<div>
			<p class="eyebrow">Κοινή προβολή αποτελέσματος</p>
			<h2 id="result-summary-title">Τι δείχνει αυτό το σιτηρέσιο</h2>
		</div>
		<span class="status" class:warn={solver && checks.length && passed < checks.length}>
			{#if !solver}Χωρίς στοιχεία ελέγχου{:else if checks.length}{passed}/{checks.length} απαιτήσεις{:else}Έτοιμο για έλεγχο{/if}
		</span>
	</div>
	<div class="metrics" aria-label="Σύνοψη αποτελέσματος">
		<div><span>Κόστος</span><strong>{solver?.costPerKg != null ? `${Number(solver.costPerKg).toFixed(3)} €/kg` : '—'}</strong></div>
		<div><span>Αποτύπωμα</span><strong>{solver?.footprint != null ? `${Number(solver.footprint).toFixed(3)} kg CO₂-eq/kg` : '—'}</strong></div>
		<div><span>Βάρος</span><strong>{ration.totalWeight ? `${ration.totalWeight} kg` : '—'}</strong></div>
	</div>
	{#if rows.length}
		<div class="sources">
			<strong>Προέλευση τιμών αποτυπώματος</strong>
			<ul>{#each rows as row}<li>{row.Title ?? 'Τροφή'} · {sourceLabel(row)}</li>{/each}</ul>
		</div>
	{/if}
	<p class="note">Το αποτέλεσμα είναι εργαλείο υπολογισμού. Ο κτηνίατρος ή διατροφολόγος ελέγχει τις τελικές ανάγκες του ζώου.</p>
</section>

<style>
	.result-summary{max-width:1100px;margin:24px auto;padding:20px;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);color:var(--ink)}
	.summary-head{display:flex;justify-content:space-between;gap:16px;align-items:start}.eyebrow{margin:0 0 5px;color:var(--accent);font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.summary-head h2{margin:0;font:650 21px/1.2 var(--sans)}
	.status{padding:6px 10px;border-radius:999px;background:var(--card-2);font-size:13px;font-weight:650;white-space:nowrap}.status.warn{color:#a16207}
	.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px}.metrics div{padding:12px;border:1px solid var(--line);border-radius:10px}.metrics span{display:block;color:var(--muted);font-size:13px}.metrics strong{display:block;margin-top:5px;font-size:18px}
	.sources{margin-top:16px;color:var(--muted);font-size:13px}.sources ul{display:flex;flex-wrap:wrap;gap:8px 18px;margin:7px 0 0;padding-left:18px}.note{margin:16px 0 0;color:var(--muted);font-size:13px}
	@media(max-width:600px){.summary-head{display:block}.status{display:inline-block;margin-top:12px}.metrics{grid-template-columns:1fr}.result-summary{margin:16px 0;padding:16px}}
</style>
