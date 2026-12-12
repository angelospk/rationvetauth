<script lang="ts">
	// How the app is built. Boxes are HTML so the text stays readable on a phone.
	const core = [
		{ name: 'Σενάριο', note: 'ζώο, τροφές, τιμές' },
		{ name: 'Κατασκευή LP', note: 'μεταβλητές και περιορισμοί' },
		{ name: 'GLPK', note: 'WebAssembly σε Web Worker' },
		{ name: 'Έλεγχος', note: 'απαιτήσεις και αιτίες' }
	];
</script>

<figure class="arch">
	<div class="browser">
		<p class="label">Φυλλομετρητής</p>
		<div class="box ui">
			<b>Διεπαφή (SvelteKit)</b>
			<span>Επιλογή τροφών, απαιτήσεις, αποτέλεσμα και καμπύλη κόστους–αποτυπώματος</span>
		</div>
		<p class="link">↓ σενάριο · ↑ λύση και έλεγχος</p>
		<div class="core">
			<p class="label">Πυρήνας υπολογισμού</p>
			<ol>
				{#each core as c}
					<li class="box"><b>{c.name}</b><span>{c.note}</span></li>
				{/each}
			</ol>
			<p class="note">Ελαχιστοποίηση κόστους και μέθοδος ε-περιορισμού, χωρίς server</p>
		</div>
	</div>
	<div class="data">
		<div class="box">
			<b>PocketBase</b>
			<span>Δημόσιος πίνακας τροφών · τροφές χρήστη · αποθηκευμένα σιτηρέσια</span>
			<small>ανάγνωση / εγγραφή</small>
		</div>
		<div class="box static">
			<b>Αποτύπωμα τροφών</b>
			<span>INRAE-CIRAD-AFZ / ECOALIM, kg CO₂-eq ανά kg τροφής</span>
			<small>στατικά δεδομένα, μέσα στην εφαρμογή</small>
		</div>
	</div>
	<figcaption>Η επίλυση τρέχει ολόκληρη στον φυλλομετρητή. Ο server κρατά μόνο δεδομένα.</figcaption>
</figure>

<style>
	.arch {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
		color: var(--muted);
		font: 14px/1.45 var(--sans);
		text-align: left;
	}
	.browser {
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 16px;
		display: grid;
		gap: 10px;
	}
	.label {
		color: var(--ink);
		font-weight: 650;
	}
	.box {
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		padding: 10px 12px;
		display: grid;
		gap: 2px;
	}
	.box b {
		color: var(--ink);
		font-weight: 600;
	}
	.link,
	.note,
	small {
		font-size: 12.5px;
	}
	.link {
		text-align: center;
	}
	.core {
		background: var(--card-2);
		border-radius: var(--radius);
		padding: 12px;
		display: grid;
		gap: 10px;
	}
	.core ol {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 8px;
		counter-reset: s;
	}
	.core li:nth-child(3) {
		border-style: dashed;
		border-color: var(--accent);
	}
	.data {
		display: grid;
		gap: 12px;
	}
	.static {
		border-style: dashed;
	}
	figcaption {
		grid-column: 1 / -1;
		font-size: 12.5px;
	}
	@media (max-width: 760px) {
		.arch {
			grid-template-columns: minmax(0, 1fr);
		}
		.core ol {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
