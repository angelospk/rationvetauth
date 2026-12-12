<script lang="ts">
	import { onMount } from 'svelte';

	// app.html sets data-mode before first paint; this button only flips and saves it.
	let mode = $state<'light' | 'dark'>('dark');
	onMount(() => {
		mode = document.documentElement.dataset.mode === 'light' ? 'light' : 'dark';
	});

	function toggle() {
		mode = mode === 'dark' ? 'light' : 'dark';
		const root = document.documentElement;
		root.dataset.mode = mode;
		root.classList.toggle('dark', mode === 'dark');
		document
			.querySelector('meta[name="theme-color"]')
			?.setAttribute('content', mode === 'dark' ? '#14171b' : '#f6f4ef');
		try {
			localStorage.setItem('rv.theme', mode);
		} catch {
			/* storage blocked: the choice lasts for this page only */
		}
	}
</script>

<button
	class="theme"
	onclick={toggle}
	aria-label={mode === 'dark' ? 'Φωτεινό θέμα' : 'Σκούρο θέμα'}
	title={mode === 'dark' ? 'Φωτεινό θέμα' : 'Σκούρο θέμα'}
>
	<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
		{#if mode === 'dark'}
			<circle cx="12" cy="12" r="4.5" />
			<path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
		{:else}
			<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
		{/if}
	</svg>
</button>

<style>
	.theme {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		color: var(--muted);
		background: transparent;
		border: 0;
		cursor: pointer;
	}
	.theme:hover {
		color: var(--ink);
	}
	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
