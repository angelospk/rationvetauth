<script lang="ts">
 import type { Feed } from '$lib/stores/types';
 import { goto } from '$app/navigation';
 import { appState } from '$lib/stores/data.svelte';
 import { loadUserData } from '$lib/pocketbase.svelte';
 import { onMount } from 'svelte';
 let loaded = $state(false);
 onMount(async () => { await loadUserData(); loaded = true; });
 function totalWeight(selfeeds: Feed[] = []) { return selfeeds.reduce((acc, curr) => acc + (Number(curr.weight) || 0), 0); }
 function openRation(id: string | null) { if (id) goto('/ration/' + id); }
</script>
<svelte:head><title>Τα σιτηρέσιά μου · Σιτηρέσια</title></svelte:head>
<div class="page-head">
 <div><p class="eyebrow">Ο λογαριασμός μου</p><h1>Τα σιτηρέσιά μου</h1><p>Τα αποθηκευμένα μείγματα και οι τελευταίες αλλαγές τους.</p></div>
 <a class="koumpi" href="/newration/linear">Νέο σιτηρέσιο</a>
</div>
{#if !loaded}
 <p class="empty">Φόρτωση σιτηρεσιών…</p>
{:else if appState.userRations.length === 0}
 <div class="empty card"><h2>Δεν έχεις αποθηκευμένο σιτηρέσιο</h2><p>Λύσε ένα μείγμα και πάτησε «Αποθήκευση» για να το βρεις εδώ.</p><a class="koumpi" href="/newration/linear">Φτιάξε το πρώτο σου σιτηρέσιο</a></div>
{:else}
 <div class="grid">
  {#each appState.userRations as ration}
   <button onclick={() => openRation(ration?.id || '')}>
    <div class="card-head"><h2>{ration.rationName || 'Σιτηρέσιο χωρίς τίτλο'}</h2><time>{ration.updated || ration.date || ''}</time></div>
    <p><strong>Παραγωγός</strong> {ration.producerName || '—'}</p>
    <p><strong>Βάρος</strong> {totalWeight(ration.tableState?.selfeeds)} kg</p>
    <span>Άνοιγμα σιτηρεσίου →</span>
   </button>
  {/each}
 </div>
{/if}
<style>
 .page-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;text-align:left;width:min(1100px,100%);margin:0 auto 28px;padding:12px 16px 0} h1{font:650 clamp(30px,5vw,48px)/1.1 var(--sans);letter-spacing:-.03em}.eyebrow{color:var(--accent);font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}.page-head p:not(.eyebrow){color:var(--muted);margin-top:8px}.empty{max-width:1100px;margin:32px auto;padding:32px;text-align:left}.empty h2{font-size:22px}.empty p{color:var(--muted);margin:8px 0 20px}.grid{max-width:1100px;margin:auto;padding:0 16px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.grid button{text-align:left;color:var(--ink);border:1px solid var(--line);background:var(--surface);border-radius:var(--radius);padding:18px;transition:transform .15s ease,border-color .15s ease}.grid button:hover{transform:translateY(-2px);border-color:var(--accent)}.card-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.card-head h2{font-size:19px}.card-head time{font-size:12px;color:var(--muted);white-space:nowrap}.grid p{margin-top:12px;color:var(--muted)}.grid strong{color:var(--ink);font-weight:600;margin-right:4px}.grid span{display:block;color:var(--accent);font-weight:600;margin-top:18px}@media(max-width:850px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.page-head{display:grid;align-items:start}.page-head .koumpi{width:100%;text-align:center}.grid{grid-template-columns:1fr}}
</style>
