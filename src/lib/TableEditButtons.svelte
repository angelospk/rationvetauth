<script lang="ts">
 import { getModalStore } from '@skeletonlabs/skeleton';
 import { InputChip, Autocomplete } from '@skeletonlabs/skeleton';
 import type { AutocompleteOption, ModalSettings } from '@skeletonlabs/skeleton';
 import { fly } from 'svelte/transition';
 import type { Feed } from './stores/types';
 import { normalizeGreek } from './greekfuncts';

 let { currentUser = null, inputChipList = $bindable([] as string[]), inputChipListUser = $bindable([] as string[]), inputmlist = $bindable([] as string[]), autocompleteOptions = [] as AutocompleteOption<string, unknown>[], metricsAutocomplete = [] as AutocompleteOption<string, unknown>[], userFoodAutocomplete = [] as AutocompleteOption<string, unknown>[] } = $props();
 const modalStore = getModalStore();
 const modal: ModalSettings = { type: 'component', component: 'modalTr', title: 'Οι δικές μου τροφές', body: 'Επίλεξε μια τροφή για να την ελέγξεις ή να την επεξεργαστείς.' };
 let panel = $state<'public' | 'user' | 'metrics' | null>(null);
 let inputChip = $state('');
 let inputMetric = $state('');
 const toggle = (next: typeof panel) => { panel = panel === next ? null : next; };
 function add<T>(event: CustomEvent<AutocompleteOption<string, unknown>>, list: T[], set: (value: T[]) => void) { if (!list.includes(event.detail.value as T)) set([...list, event.detail.value as T]); }
 function validate(value: string, options: AutocompleteOption<string, unknown>[], list: string[]) { return options.some((x) => x.label === value) && !list.includes(value); }
</script>

<section class="table-actions print:hidden" aria-label="Προσθήκη στοιχείων στον πίνακα">
 <div class="action-heading"><div><strong>Προσαρμογή πίνακα</strong><span>Πρόσθεσε τροφές ή στήλες πριν συμπληρώσεις τις ποσότητες.</span></div><span class="count">{inputChipList.length + inputChipListUser.length} τροφές · {inputmlist.length} πρόσθετες στήλες</span></div>
 <div class="action-row">
  <button class:active={panel === 'public'} aria-expanded={panel === 'public'} onclick={() => toggle('public')}><b>＋</b><span>Δημόσια τροφή</span><small>Από τον κατάλογο</small></button>
  <button class:active={panel === 'user'} aria-expanded={panel === 'user'} onclick={() => toggle('user')} disabled={!currentUser}><b>＋</b><span>Δική μου τροφή</span><small>{currentUser ? 'Από τον λογαριασμό' : 'Χρειάζεται σύνδεση'}</small></button>
  <button class:active={panel === 'metrics'} aria-expanded={panel === 'metrics'} onclick={() => toggle('metrics')}><b>＋</b><span>Θρεπτική στήλη</span><small>Για τον πίνακα</small></button>
  {#if currentUser}<button class="secondary" onclick={() => modalStore.trigger(modal)}><span>Διαχείριση τροφών</span><small>Επιλογή και έλεγχος</small></button>{/if}
 </div>
 {#if panel === 'public'}
  <div class="panel" transition:fly={{ y: -8, duration: 150 }}><label for="public-feed">Αναζήτηση δημόσιας τροφής</label><InputChip id="public-feed" bind:input={inputChip} bind:value={inputChipList} name="δημόσια τροφή" validation={(v) => validate(v, autocompleteOptions, inputChipList)} placeholder="π.χ. καλαμπόκι"/><Autocomplete bind:input={inputChip} options={autocompleteOptions} denylist={inputChipList} on:selection={(e) => add(e, inputChipList, (v) => inputChipList = v)} /></div>
 {:else if panel === 'user'}
  <div class="panel" transition:fly={{ y: -8, duration: 150 }}><label for="user-feed">Αναζήτηση δικής μου τροφής</label><InputChip id="user-feed" bind:input={inputChip} bind:value={inputChipListUser} name="δική μου τροφή" validation={(v) => validate(v, userFoodAutocomplete, inputChipListUser)} placeholder="π.χ. μείγμα στάβλου"/><Autocomplete bind:input={inputChip} options={userFoodAutocomplete} denylist={inputChipListUser} on:selection={(e) => add(e, inputChipListUser, (v) => inputChipListUser = v)} /></div>
 {:else if panel === 'metrics'}
  <div class="panel" transition:fly={{ y: -8, duration: 150 }}><label for="metric">Πρόσθεσε θρεπτική στήλη</label><InputChip id="metric" bind:input={inputMetric} bind:value={inputmlist} name="θρεπτική στήλη" validation={(v) => validate(v, metricsAutocomplete, inputmlist)} placeholder="π.χ. Λυσίνη"/><Autocomplete bind:input={inputMetric} options={metricsAutocomplete} denylist={inputmlist} on:selection={(e) => add(e, inputmlist, (v) => inputmlist = v)} /></div>
 {/if}
</section>

<style>
 .table-actions{max-width:1100px;margin:18px auto 0;padding:16px;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);text-align:left}.action-heading{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.action-heading strong{display:block;color:var(--ink);font-size:17px}.action-heading span{display:block;color:var(--muted);font-size:13px;margin-top:3px}.count{white-space:nowrap}.action-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:14px}.action-row button{min-height:62px;padding:10px 12px;border:1px solid var(--line);border-radius:var(--radius);background:var(--card-2);color:var(--ink);text-align:left}.action-row button:hover:not(:disabled),.action-row button.active{border-color:var(--accent);background:var(--bg)}.action-row button b{color:var(--accent);font-size:20px;float:right}.action-row button span,.action-row button small{display:block}.action-row button small{color:var(--muted);font-size:12px;margin-top:3px}.action-row button:disabled{opacity:.55;cursor:not-allowed}.action-row .secondary{background:transparent}.panel{margin-top:12px;padding:14px;border-top:1px solid var(--line);display:grid;gap:8px}.panel label{color:var(--muted);font-size:13px;font-weight:600}@media(max-width:720px){.action-row{grid-template-columns:1fr 1fr}.action-heading{display:grid}.count{white-space:normal}}@media(max-width:420px){.action-row{grid-template-columns:1fr}}
</style>
