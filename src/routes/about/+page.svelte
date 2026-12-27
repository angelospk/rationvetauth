<script lang="ts">
	import Architecture from "$lib/figures/Architecture.svelte";
</script>

<section class="intro">
	<h1>Λίγα λόγια για εμάς</h1>
	<div class="prose">
		<p>
			Η Κτηνιατρική Σχολή του Αριστοτελείου Πανεπιστημίου Θεσσαλονίκης είναι μία από τις κορυφαίες εκπαιδευτικές ιδρύσεις στον τομέα της κτηνιατρικής στην Ελλάδα. Ιδρύθηκε το 1950 και αποτελεί μέρος της Σχολής Θετικών Επιστημών του ΑΠΘ.
		</p>
		<p>
			Οι σπουδές στην Κτηνιατρική Σχολή καλύπτουν ένα ευρύ φάσμα θεμάτων που σχετίζονται με την υγεία, την προστασία και την ευημερία των ζώων, καθώς και τη δημόσια υγεία και την παραγωγή τροφίμων. Οι φοιτητές αποκτούν βασικές και εξειδικευμένες γνώσεις στους τομείς της κτηνιατρικής, της αναπαραγωγής, της νοσηλείας και θεραπείας ζώων, της ζωικής παραγωγής και πολλών άλλων σχετικών θεμάτων.
		</p>
		<p>
			Επιπρόσθετα, διαθέτει σύγχρονες εγκαταστάσεις, εργαστήρια και κλινικές για την πρακτική εκπαίδευση των φοιτητών. Επιπλέον, συνεργάζεται με διάφορους φορείς, ερευνητικά κέντρα και κτηνιατρικές κλινικές, προσφέροντας έτσι στους φοιτητές πολλές ευκαιρίες για πρακτική εμπειρία και έρευνα.
		</p>
		<p>
			Διαδραματίζει σημαντικό ρόλο στην εκπαίδευση των μελλοντικών γενεών κτηνιάτρων, παρέχοντάς τους τις απαραίτητες γνώσεις και δεξιότητες για την άσκηση του επαγγέλματος τους με ασφάλεια και αποτελεσματικότητα.
		</p>
		<p>
			Με την συνεχή εξέλιξη των επιστημονικών ερευνών και την εφαρμογή τεχνολογικών εξελίξεων, η σχολή επίσης προωθεί την έρευνα και την καινοτομία στον τομέα της κτηνιατρικής, συμβάλλοντας στη βελτίωση της υγείας και της ποιότητας ζωής των ζώων, στην ανάπτυξη βιώσιμων μεθόδων παραγωγής καθώς και σε ανάπτυξη νέων και πιο αποδοτικών μεθόδων εκμάθησης.
		</p>
		<p>
			Έτσι, με την βοήθεια μελών του εργαστηρίου διατροφής της κτηνιατρικής ΑΠΘ (Γιάννης και Στέλλα) αλλά και την αμέριστη βοήθεια του αναπληρωτή καθηγητή κ. Γιάννενα Ηλία προχωρήσαμε στην δημιουργία διαδικτυακής σελίδας για την διαμόρφωση των ζωοτροφών και δημιουργία σιτηρεσίων έτσι ώστε να έχουμε μεγιστοποίηση της απόδοσης των ζώων αλλά και ελαχιστοποίηση του κόστους.
		</p>
	</div>
</section>

<section id="how-it-works" class="built" aria-labelledby="built-h">
	<h2 id="built-h">Πώς είναι φτιαγμένη η εφαρμογή</h2>
	<Architecture />
	<div class="video-wrap">
		<div>
			<p class="kicker">Σύντομη ξενάγηση</p>
			<h3>Πώς φτιάχνεις ένα σιτηρέσιο</h3>
			<p>Δες ένα πλήρες παράδειγμα σε 20 δευτερόλεπτα. Το βίντεο έχει ελληνικούς υπότιτλους και δεν ξεκινά μόνο του.</p>
		</div>
		<video controls preload="none" poster="/video/how-rationvet-works-poster.jpg" aria-label="Πώς λειτουργεί το RationVet">
			<source src="/video/how-rationvet-works.mp4" type="video/mp4" />
			<track kind="captions" srclang="el" label="Ελληνικά" src="/video/how-rationvet-works.vtt" default />
			Το πρόγραμμα περιήγησης δεν υποστηρίζει βίντεο. <a href="/video/how-rationvet-works.txt">Διάβασε το κείμενο.</a>
		</video>
		<details><summary>Κείμενο βίντεο</summary><p>Διάλεξε ζώο και τροφές. Υπολόγισε το μείγμα. Έλεγξε κόστος, αποτύπωμα και απαιτήσεις. Αποθήκευσε όταν είσαι έτοιμος.</p></details>
	</div>
	<ol class="method-grid">
		<li><b>Επιλογή δεδομένων</b><p>Διαλέγεις ζώο, στάδιο, τροφές, τιμές και θρεπτικές απαιτήσεις.</p></li>
		<li><b>Γραμμικό μοντέλο</b><p>Ο solver βρίσκει ποσότητες που καλύπτουν τις απαιτήσεις και το συνολικό βάρος.</p></li>
		<li><b>Έλεγχος λύσης</b><p>Βλέπεις κάθε απαίτηση, το κόστος ανά kg και το αποτύπωμα ανά kg μείγματος.</p></li>
		<li><b>Απόφαση</b><p>Συγκρίνεις το φθηνότερο μείγμα με λύσεις χαμηλότερου αποτυπώματος.</p></li>
	</ol>
</section>

<style>
	.intro,
	.built {
		width: min(1250px, 100%);
		margin: 0 auto;
		padding: 0 16px;
		text-align: left;
		color: var(--ink);
		font: 16px/1.6 var(--sans);
	}
	.intro {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
		gap: 24px 48px;
		padding-top: 28px;
		padding-bottom: 64px;
	}
	h1 {
		font: 600 32px/1.15 var(--sans);
		letter-spacing: -0.022em;
	}
	h2 {
		font: 600 24px/1.2 var(--sans);
		letter-spacing: -0.012em;
		margin-bottom: 24px;
	}
	h3 {
		font: 600 20px/1.25 var(--sans);
	}
	.prose {
		display: grid;
		gap: 20px;
		max-width: 68ch;
		line-height: 1.65;
	}
	.built {
		padding-bottom: 32px;
	}
	.built h2 {
		border-top: 1px solid var(--line);
		padding-top: 40px;
	}
	.video-wrap {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
		gap: 20px 48px;
		align-items: start;
		margin: 48px 0;
		padding-top: 40px;
		border-top: 1px solid var(--line);
	}
	.video-wrap p {
		color: var(--muted);
		font-size: 15px;
		margin-top: 12px;
	}
	.video-wrap .kicker {
		font-size: 14px;
		margin: 0 0 4px;
	}
	.video-wrap video {
		width: 100%;
		aspect-ratio: 16/9;
		background: #0f1114;
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	.video-wrap details {
		grid-column: 2;
		color: var(--muted);
		font-size: 15px;
	}
	.video-wrap summary {
		cursor: pointer;
		color: var(--ink);
		font-weight: 500;
	}
	.method-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 32px;
		counter-reset: step;
		border-top: 1px solid var(--line);
		padding-top: 32px;
	}
	.method-grid li {
		counter-increment: step;
	}
	.method-grid li::before {
		content: counter(step);
		display: block;
		font-size: 14px;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.method-grid b {
		font-weight: 600;
	}
	.method-grid p {
		color: var(--muted);
		font-size: 15px;
		line-height: 1.5;
		margin-top: 4px;
	}
	@media (max-width: 860px) {
		.intro,
		.video-wrap {
			grid-template-columns: minmax(0, 1fr);
		}
		.intro {
			padding-top: 12px;
			padding-bottom: 48px;
		}
		.video-wrap details {
			grid-column: 1;
		}
		.method-grid {
			grid-template-columns: 1fr 1fr;
			gap: 24px;
		}
	}
	@media (max-width: 480px) {
		h1 {
			font-size: 28px;
		}
		.method-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
