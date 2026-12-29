<script lang="ts">
	import LoginComponent from './LoginComponent.svelte';
	import { authState } from '#lib/pocketbase.svelte.ts';
</script>

{#if authState.user}
	<p>Είσαι ήδη συνδεδεμένος.</p>
	<a
		href="/"
		class="my-3 btn btn-lg w-full variant-ghost-surface hover:underline hover:variant-filled-primary"
		>Επιστροφή στην Αρχική</a
	>
{:else}
	<div class="px-4">
		<LoginComponent cl="card max-w-[460px] mx-auto" />
	</div>
{/if}
