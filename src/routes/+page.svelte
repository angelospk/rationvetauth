<script lang="ts">
	import { authState } from '$lib/pocketbase.svelte';
	import HeroMix from '$lib/HeroMix.svelte';
	import LoginComponent from './login/LoginComponent.svelte';

	const steps = [
		{
			title: 'Απαιτήσεις του ζώου',
			text: 'Διάλεξε είδος, κατηγορία και στάδιο. Οι ελάχιστες και μέγιστες τιμές θρεπτικών συστατικών συμπληρώνονται από πίνακες αναφοράς.'
		},
		{
			title: 'Τροφές και τιμές',
			text: 'Πρόσθεσε τις τροφές που έχεις, με την τιμή τους ανά κιλό και, αν θέλεις, όρια συμμετοχής στο μείγμα.'
		},
		{
			title: 'Κόστος ή αποτύπωμα',
			text: 'Ο γραμμικός προγραμματισμός βρίσκει το φθηνότερο μείγμα. Η καμπύλη δείχνει πόσο CO₂-eq γλιτώνεις για λίγο μεγαλύτερο κόστος.'
		}
	];
</script>

<div class="home">
	<section class="hero">
		<div class="copy">
			<p class="eyebrow">Κτηνιατρική Σχολή ΑΠΘ</p>
			<h1>Το φθηνότερο σιτηρέσιο που καλύπτει τις ανάγκες του ζώου.</h1>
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
		<h2 id="steps-h">Πώς δουλεύει</h2>
		<ol>
			{#each steps as s, i}
				<li>
					<span class="num">{i + 1}</span>
					<h3>{s.title}</h3>
					<p>{s.text}</p>
				</li>
			{/each}
		</ol>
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
		font: 700 clamp(30px, 4.4vw, 50px) / 1.08 var(--sans);
		letter-spacing: -0.03em;
		max-width: 16ch;
		text-wrap: balance;
	}
	h2 {
		font: 650 24px/1.2 var(--sans);
		letter-spacing: -0.015em;
	}
	h3 {
		font: 600 17px/1.3 var(--sans);
	}
	.eyebrow,
	.muted,
	.steps p,
	.lead {
		color: var(--muted);
	}
	.eyebrow {
		font-size: 13px;
		font-weight: 600;
		letter-spacing: 0.06em;
		margin-bottom: 14px;
	}
	.lead {
		font-size: 18px;
		max-width: 46ch;
		margin-top: 18px;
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
		margin-top: 30px;
	}
	.primary {
		display: inline-flex;
		align-items: center;
		min-height: 52px;
		padding: 0 32px;
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: 700;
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
	.steps ol {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 40px;
		margin-top: 24px;
	}
	.steps li {
		display: grid;
		gap: 8px;
		align-content: start;
	}
	.num {
		font: 600 14px/1 var(--sans);
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.steps p {
		max-width: 38ch;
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
		margin-top: 10px;
		max-width: 44ch;
	}
	.quick {
		display: flex;
		gap: 28px;
		flex-wrap: wrap;
	}
	.login {
		max-width: 460px;
		overflow: hidden;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}

	/* LoginComponent ships light Tailwind styles; match it to the dark palette here. */
	.login :global(input) {
		background: var(--card-2) !important;
		color: var(--ink) !important;
		border-color: var(--line) !important;
	}
	.login :global(p),
	.login :global(label) {
		color: var(--muted) !important;
		font-size: 15px !important;
	}
	.login :global(.text-3xl) {
		color: var(--ink) !important;
		font-size: 22px !important;
		font-weight: 650;
	}
	.login :global(button.w-full) {
		background: var(--accent) !important;
		color: var(--accent-ink) !important;
		font-weight: 700;
		font-size: 16px !important;
	}
	.login :global(.space-x-5) {
		flex-wrap: wrap;
		gap: 12px;
	}
	.login :global(.space-x-5 > *) {
		margin: 0 !important;
	}
	.login :global(a) {
		color: var(--ink) !important;
		text-decoration: underline;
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
		.steps ol {
			grid-template-columns: 1fr;
			gap: 28px;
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
