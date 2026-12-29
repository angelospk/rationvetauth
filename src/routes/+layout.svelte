<script lang="ts">
	import '../app.postcss';
	import {
		AppShell,
		Modal,
		Toast,
		initializeStores,
		popup,
		storePopup,
		type ModalComponent,
		type PopupSettings
	} from '@skeletonlabs/skeleton';
	import { computePosition, autoUpdate, offset, shift, flip, arrow, inline } from '@floating-ui/dom';
	import { page } from '$app/state';
	import { goto, invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import { pb, authState, loadUserData } from '#lib/pocketbase.svelte.ts';
	import { appState } from '#lib/stores/data.svelte.ts';
	import type { Feed } from '#lib/stores/types.ts';
	import ModalExampleList from '#lib/ModalListaTrofes.svelte';
	import ModalTrofes from '#lib/ModalTrofes.svelte';
	import ThemeToggle from '#lib/ThemeToggle.svelte';

	initializeStores();
	let { children, data } = $props();

	$effect(() => {
		if (data?.user) {
			authState.user = data.user;
		} else if (!pb.authStore.model) {
			authState.user = null;
		}
	});

	async function logout() {
		pb.authStore.clear();
		authState.user = null;
		appState.userFeeds = [];
		appState.userRations = [];
		await fetch('/api/auth/logout', { method: 'POST' });
		await invalidateAll();
		await goto('/');
	}

	onMount(() => {
		pb.autoCancellation(false);
		const loadPublicData = async () => {
			try {
				const [res, pricesRes] = await Promise.all([fetch('/api/data'), fetch('/api/feed-prices')]);
				if (res.ok) {
					const dat = await res.json();
					const fs: Feed[] = dat.d.pub;
					fs.forEach((x: Feed) => {
						x.weight = 0;
						x.ratio = 0;
						if (!x.price) x.price = 0;
					});
					appState.feeds = fs;
					appState.metrics = dat.d.orologies;
				}
				if (pricesRes.ok) {
					const prices = await pricesRes.json();
					appState.marketPrices = prices.items ?? [];
				}
			} catch (err) {
				console.error(err);
			} finally {
				appState.loadedTables = true;
			}
		};
		void loadPublicData();
		if (authState.user || data?.user) {
			void loadUserData();
		}
	});

	storePopup.set({ computePosition, autoUpdate, offset, shift, flip, arrow, inline });
	const popupUser: PopupSettings = {
		event: 'click',
		target: 'popupUser',
		placement: 'bottom-end'
	};

	const modalRegistry: Record<string, ModalComponent> = {
		modalTrofes: { ref: ModalExampleList },
		modalTr: { ref: ModalTrofes }
	};
</script>

<svelte:head>
	<title>Διαδικτυακή Εφαρμογή Επίλυσης Σιτηρεσιών</title>
</svelte:head>

<Toast />
<Modal components={modalRegistry} height="h-30" class="overflow-y-scroll " />
<!-- App Shell -->
<AppShell regionPage="min-h-[93vh] print:min-h-0">
	<svelte:fragment slot="header">
		<header class="topbar print:hidden">
			<a href="/" class="brand" aria-label="Αρχική">
				<svg class="mark" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="var(--line)" stroke-width="1.5" /><path d="M12 12 L12 1 A11 11 0 0 1 22.5 15.2 Z" fill="var(--accent)" /><path d="M12 12 L22.5 15.2 A11 11 0 0 1 6 21.3 Z" fill="var(--blue)" opacity=".85" /><circle cx="12" cy="12" r="3.2" fill="var(--bg)" /></svg>
				<span>Σιτηρέσια</span>
			</a>
			<nav aria-label="Κύρια πλοήγηση">
				<a href="/newration/linear" aria-current={page.url.pathname.startsWith('/newration') ? 'page' : undefined}>Σιτηρέσιο</a>
				{#if authState.user}
					<a href="/feeds" aria-current={page.url.pathname.startsWith('/feeds') ? 'page' : undefined}>Τροφές</a>
					<a href="/rations" aria-current={page.url.pathname.startsWith('/ration') ? 'page' : undefined}>Σιτηρέσια μου</a>
				{/if}
				<a href="/about" aria-current={page.url.pathname === '/about' ? 'page' : undefined}>Πληροφορίες</a>
				{#if authState.user}
					<button aria-label="Μενού χρήστη" class="user" use:popup={popupUser}>
						<svg width="22" height="22" aria-hidden="true" viewBox="0 0 20 20" fill="currentColor"><path d="M10 0a10 10 0 1 0 10 10A10.011 10.011 0 0 0 10 0Zm0 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm0 13a8.949 8.949 0 0 1-4.951-1.488A3.987 3.987 0 0 1 9 13h2a3.987 3.987 0 0 1 3.951 3.512A8.949 8.949 0 0 1 10 18Z"/></svg>
					</button>
					<div class="card p-2 z-20 text-base" data-popup="popupUser">
						<ol class="space-y-1">
							<li><a class="hover:underline" href="/profile">Προφίλ</a></li>
							<li><button class="hover:underline" onclick={logout}>Αποσύνδεση</button></li>
						</ol>
					</div>
				{:else}
					<a href="/#account-h">Σύνδεση</a>
				{/if}
			</nav>
			<ThemeToggle />
		</header>

		{#if authState.user?.name == ''}
			<div
				class="w-fit text-center mx-auto bg-red-500 bg-opacity-50 rounded-xl shadow-xl mt-1 text-lg print:hidden"
			>
				<span class="ml-2 mr-2"
					>Άλλαξε το όνομα και τα στοιχεία επικοινωνίας σου <a class="underline" href="/profile"
						>στο Προφίλ σου</a
					>.
				</span>
			</div>
		{/if}
	</svelte:fragment>
	<!-- Page Route Content -->
	<div
		class="container h-full mx-auto md:w-full flex justify-center text-center items-center my-5 overflow-x-clip hide-scrollbar"
	>
		<div class="w-full">
			{@render children()}
		</div>
	</div>
	<svelte:fragment slot="pageFooter">
		<footer
			class="pageFooter p-4 text-center text-[color:var(--ink)] print:text-xs print:text-black"
		>
			<div class="flex-col">
				<div
					class="w-16 h-16 sm:w-24 sm:h-24 mx-auto my-1 print:h-12 print:w-12"
				>
					<img
						class="rounded-full"
						src="https://www.auth.gr/wp-content/uploads/cropped-LogoAUTHblack300ppi.jpg"
						alt="Λογότυπο ΑΠΘ"
						width="96"
						height="96"
						loading="lazy"
						decoding="async"
					/>
				</div>
				<div class="text-xs sm:text-base">
					<div class="inline-flex gap-x-1"><p>Εργαστήριο Διατροφής </p><a class="hover:underline" href="https://www.vet.auth.gr"
						>Κτηνιατρικής </a
					>
					<p class="whitespace-pre-line"> & </p><a class="hover:underline" href="https://www.ee.auth.gr">ΤΗΜΜΥ ΑΠΘ</a></div><br />
					<div class="text-[color:var(--ink)] print:hidden">
						© {new Date().getFullYear()} | Αναπτύχθηκε με
						<a class="underline" href="https://kit.svelte.dev/"
							>SvelteKit</a
						>
						και
						<a class="underline" href="https://pocketbase.io">PocketBase</a
						>
					</div>
					<div class="hidden italic print:block">
						© {new Date().getFullYear()} | Δημιουργήθηκε στο:
						<a href={page.url.toString()}>{page.url.origin}</a>
					</div>
				</div>
			</div>
		</footer>
	</svelte:fragment>
</AppShell>

<style>
	.topbar {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-wrap: wrap;
		padding: 8px max(16px, calc((100vw - 1250px) / 2 + 16px));
		border-bottom: 1px solid var(--line);
		background: var(--bg);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		font: 600 19px/1 var(--sans);
		letter-spacing: -0.02em;
		color: var(--ink);
		min-height: 44px;
	}
	.mark {
		display: block;
		flex: none;
	}
	nav {
		display: flex;
		align-items: center;
		gap: 4px;
		overflow-x: auto;
		max-width: 100%;
		scrollbar-width: none;
		margin-left: auto;
	}
	.topbar :global(.theme) {
		margin-right: -12px;
	}
	nav a,
	nav .user {
		white-space: nowrap;
		padding: 8px 12px;
		min-height: 44px;
		display: flex;
		align-items: center;
		color: var(--muted);
		font-size: 15px;
		border-bottom: 2px solid transparent;
	}
	nav a:hover,
	nav .user:hover {
		color: var(--ink);
	}
	nav a[aria-current='page'] {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}
	/* phones: name and theme on one row, links on the next, both on the page edge */
	@media (max-width: 600px) {
		.topbar {
			padding-bottom: 0;
		}
		.brand {
			margin-right: auto;
		}
		nav {
			order: 3;
			width: calc(100% + 24px);
			max-width: none;
			margin: 0 -12px;
		}
	}
	@media print {
		:global(.topbar), :global(.table-actions), :global(.tbtns), :global([data-popup]),
		:global(.save-actions), :global(.mtitle), :global(.step), :global(.info) { display:none !important; }
		:global(body), :global(.container) { background:white !important; }
		:global(.pageFooter) { display:block !important; break-inside: avoid; }
	}
</style>
