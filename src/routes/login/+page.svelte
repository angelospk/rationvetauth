<script lang="ts">
	import LoginComponent from './LoginComponent.svelte';
	import { authState } from '$lib/pocketbase.svelte';
</script>

{#if authState.user}
	<p>Είσαι ήδη εγγεγραμμένος!</p>
	<a
		href="/"
		class="my-3 btn btn-lg w-full variant-ghost-surface hover:underline hover:variant-filled-primary"
		>Επιστροφή στην Αρχική</a
	>
{:else}
	<LoginComponent cl="card max-w-lg mx-auto " />
{/if}
