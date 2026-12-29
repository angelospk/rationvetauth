<script lang="ts">
	import { authState } from '#lib/pocketbase.svelte.ts';
	import HeroMix from '#lib/HeroMix.svelte';
	import HowItWorks from '#lib/figures/HowItWorks.svelte';
	import LoginComponent from './login/LoginComponent.svelte';

</script>

<div class="home">
	<section class="hero">
		<div class="copy">
			<p class="eyebrow"><img src="https://www.auth.gr/wp-content/uploads/cropped-LogoAUTHblack300ppi.jpg" alt="" width="28" height="28" /> Κτηνιατρική Σχολή ΑΠΘ</p>
			<h1>Το φθηνότερο σιτηρέσιο που καλύπτει τις ανάγκες του ζώου</h1>
			<p class="lead">
				Διάλεξε ζώο και τροφές, βάλε τιμές. Η εφαρμογή υπολογίζει το μείγμα με το ελάχιστο κόστος και
				δείχνει το περιβαλλοντικό του αποτύπωμα.
			</p>
			<div class="cta">
				<a class="primary" href="/newration/linear">Νέο σιτηρέσιο</a>
				<a class="secondary" href="#steps">Πώς δουλεύει</a>
			</div>
		</div>
		<div class="art">
			<HeroMix />
		</div>
	</section>

	<section id="steps" class="steps" aria-labelledby="steps-h">
		<div class="steps-head">
			<h2 id="steps-h">Πώς δουλεύει</h2>
			<a class="secondary" href="/about#how-it-works">Αναλυτικά η μέθοδος</a>
		</div>
		<HowItWorks />
	</section>

	<section class="account" aria-labelledby="account-h">
		{#if authState.user}
			<h2 id="account-h">Καλώς ήρθες{authState.user.name ? `, ${authState.user.name}` : ''}</h2>
			<nav class="quick" aria-label="Ο λογαριασμός μου">
				<a href="/feeds">Οι τροφές μου</a>
				<a href="/rations">Τα σιτηρέσιά μου</a>
				<a href="/profile">Το προφίλ μου</a>
			</nav>
		{:else}
			<div>
				<h2 id="account-h">Λογαριασμός</h2>
				<p class="muted">
					Ο υπολογισμός δουλεύει χωρίς σύνδεση. Με λογαριασμό αποθηκεύεις σιτηρέσια και δικές σου
					τροφές.
				</p>
			</div>
			<div class="login">
				<LoginComponent />
			</div>
		{/if}
	</section>
</div>

<style>
	.home {
		width: min(1250px, 100%);
		margin: 0 auto;
		padding: 0 16px 64px;
		text-align: left;
		color: var(--ink);
		font: 16px/1.5 var(--sans);
	}
	h1 {
		font: 600 clamp(32px, 4.4vw, 52px) / 1.08 var(--sans);
		letter-spacing: -0.025em;
		max-width: 16ch;
		text-wrap: balance;
	}
	h2 {
		font: 600 24px/1.2 var(--sans);
		letter-spacing: -0.015em;
	}
	.eyebrow,
	.muted,
	.lead {
		color: var(--muted);
	}
	.eyebrow {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		font-weight: 500;
		margin-bottom: 16px;
	}
	.eyebrow img { border-radius: 50%; object-fit: cover; }
	.lead {
		font-size: 18px;
		max-width: 46ch;
		margin-top: 20px;
	}
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		gap: 48px;
		align-items: center;
		padding: 56px 0 64px;
	}
	.cta {
		display: flex;
		gap: 20px;
		align-items: center;
		flex-wrap: wrap;
		margin-top: 32px;
	}
	.primary {
		display: inline-flex;
		align-items: center;
		min-height: 52px;
		padding: 0 32px;
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: 600;
		border-radius: var(--radius);
	}
	.primary:hover {
		filter: brightness(1.07);
	}
	.secondary,
	.quick a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-weight: 600;
		text-decoration: underline;
		text-decoration-color: var(--line);
		text-underline-offset: 4px;
	}
	.secondary:hover,
	.quick a:hover {
		text-decoration-color: currentColor;
	}
	.steps {
		border-top: 1px solid var(--line);
		padding: 40px 0;
	}
	.steps-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 4px 24px;
		flex-wrap: wrap;
	}
	.account {
		border-top: 1px solid var(--line);
		padding-top: 40px;
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		gap: 48px;
		align-items: start;
	}
	.account p {
		margin-top: 12px;
		max-width: 44ch;
	}
	.quick {
		display: flex;
		gap: 28px;
		flex-wrap: wrap;
	}
	.login {
		max-width: 460px;
		width: 100%;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}

	@media (max-width: 860px) {
		.hero,
		.account {
			grid-template-columns: minmax(0, 1fr);
			gap: 32px;
		}
		.hero {
			padding: 32px 0 40px;
		}
	}
	@media (max-width: 600px) {
		.lead {
			font-size: 17px;
		}
		.primary {
			width: 100%;
			justify-content: center;
		}
	}
</style>
