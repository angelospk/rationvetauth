<script lang="ts">
 import { getModalStore } from '@skeletonlabs/skeleton';
 import type { Feed } from './stores/types';
 import { appState } from './stores/data.svelte';
 const modalStore = getModalStore();
 let selectedId = $state('');
 let feeds = $derived([...appState.userFeeds, ...appState.feeds]);
 let selected = $derived(feeds.find((feed) => feed.id === selectedId));
 function choose() { if (selected && $modalStore[0]?.response) $modalStore[0].response(selected as Feed); modalStore.close(); }
</script>
{#if $modalStore[0]}
 <div class="modal-shell">
  <header><div><p class="eyebrow">Κατάλογος τροφών</p><h2>{$modalStore[0].title ?? 'Διάλεξε πρότυπο'}</h2></div><button class="close" aria-label="Κλείσιμο" onclick={() => modalStore.close()}>×</button></header>
  <p class="intro">Διάλεξε μία γνωστή τροφή για να ξεκινήσεις. Μπορείς να αλλάξεις όλες τις τιμές πριν την αποθήκευση.</p>
  <label for="feed-template">Πρότυπο τροφής</label>
  <select id="feed-template" bind:value={selectedId} size="6">
   <option value="" disabled>Επίλεξε τροφή</option>
   {#each feeds as feed}<option value={feed.id}>{feed.Title}{feed.user ? ' · δική μου' : ''}</option>{/each}
  </select>
  <footer><button class="secondary" onclick={() => modalStore.close()}>Ακύρωση</button><button class="primary" disabled={!selected} onclick={choose}>Χρήση προτύπου</button></footer>
 </div>
{/if}
<style>
 .modal-shell{width:min(560px,calc(100vw - 32px));padding:22px;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius);display:grid;gap:12px;text-align:left}.modal-shell header{display:flex;justify-content:space-between;gap:16px}.modal-shell h2{font-size:22px}.eyebrow{color:var(--accent);font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}.intro,.modal-shell label{color:var(--muted);font-size:14px}.modal-shell select{width:100%;background:var(--bg);color:var(--ink);border:1px solid var(--line);padding:8px}.close{font-size:26px;color:var(--muted);min-width:44px;min-height:44px}.close:hover{color:var(--ink)}footer{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}footer button{min-height:44px;padding:8px 14px;border:1px solid var(--line);border-radius:var(--radius)}.primary{background:var(--accent);color:var(--accent-ink);font-weight:700}.secondary{background:transparent;color:var(--ink)}button:disabled{opacity:.5;cursor:not-allowed}
</style>
