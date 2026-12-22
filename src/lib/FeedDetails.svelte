<script lang="ts">
	import type { Feed, Column } from "./stores/types";

	let { objectData = $bindable(), metrics, detailed } = $props();

	let basicMetrics = $derived(metrics.filter((x: Column) => x.cat === 'Βασικοί Δείκτες Χημικής Σύστασης'));
	let mineralMetrics = $derived(metrics.filter((x: Column) => x.cat === 'Μέταλλα'));
	let energyMetrics = $derived(metrics.filter((x: Column) => x.cat === 'Δείκτες Ενέργειας'));
	let aminoMetrics = $derived(metrics.filter((x: Column) => x.cat === 'Αμινοξέα'));
</script>
		{#if detailed}
			<p class="underline w-full">Βασικοί Δείκτες Χημικής Σύστασης: <small >(g/kg)</small></p>
		{/if}
		{#each basicMetrics as metric}
			<div class="form-item">
				<p class="">{detailed ? metric?.labelgr : metric?.gr}</p>
				<input
					class="rounded-lg ml-2"
					type="number"
					aria-label={metric?.labelgr || metric?.gr || metric?.Title}
					bind:value={objectData[metric.Title]}
					step="0.3"
					min="0"
				/>
			</div>
			<!-- {/if} -->
		{/each}
		<br />
		{#if detailed}
			<p class="underline w-full">Μέταλλα: <small>(g/kg)</small></p> 
		{/if}
		{#each mineralMetrics as metric}
			<!-- {#if key != 'user' && key != 'updated' && ke != 'created' && key != 'Title' && key != 'id' && key != 'collectionId' && key != 'collectionName'} -->
			<div class="form-item">
				<p>{detailed ? metric?.labelgr : metric?.gr}</p>
				<input
					class="rounded-lg ml-2"
					type="number"
					aria-label={metric?.labelgr || metric?.gr || metric?.Title}
					bind:value={objectData[metric.Title]}
					step="0.3"
					min="0"
				/>
			</div>
			<!-- {/if} -->
		{/each}
		{#if detailed}
			<p class="underline w-full">Δείκτες Ενέργειας: <small >(kcal/kg)</small></p>
		{/if}
		{#each energyMetrics as metric}
			<div class="form-item">
				<p>{detailed ? metric?.labelgr : metric?.gr}</p>
				<input
					class="rounded-lg ml-2"
					type="number"
					aria-label={metric?.labelgr || metric?.gr || metric?.Title}
					bind:value={objectData[metric.Title]}
					step="0.3"
					min="0"
				/>
			</div>
			<!-- {/if} -->
		{/each}
		{#if detailed}
			<p class="underline w-full">Αμινοξέα: <small >(g/kg)</small></p>
		{/if}
		{#each aminoMetrics as metric}
			<div class="form-item">
				<p>{detailed ? metric?.labelgr : metric?.gr}</p>
				<input
					class="rounded-lg ml-2"
					type="number"
					aria-label={metric?.labelgr || metric?.gr || metric?.Title}
					bind:value={objectData[metric.Title]}
					step="0.3"
					min="0"
				/>
			</div>
			<!-- {/if} -->
		{/each}

<style>

	.form-item {
		display: flex;
		align-items: center;
	}

	/* input[type='number'] {
		width: 5rem;
	} */
</style>
