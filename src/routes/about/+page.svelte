<script lang="ts">
	import Architecture from "$lib/figures/Architecture.svelte";
</script>

<p class="text-4xl mb-10 heading">Λίγα λόγια για εμάς</p>

<p class="text-lg mx-auto whitespace-pre-line max-w-3xl px-4 text-left text-[color:var(--ink)] overflow-hidden">
  Η Κτηνιατρική Σχολή του Αριστοτελείου Πανεπιστημίου Θεσσαλονίκης είναι μία από τις κορυφαίες εκπαιδευτικές ιδρύσεις στον τομέα της κτηνιατρικής στην Ελλάδα. Ιδρύθηκε το 1950 και αποτελεί μέρος της Σχολής Θετικών Επιστημών του ΑΠΘ.
  
  Οι σπουδές στην Κτηνιατρική Σχολή καλύπτουν ένα ευρύ φάσμα θεμάτων που σχετίζονται με την υγεία, την προστασία και την ευημερία των ζώων, καθώς και τη δημόσια υγεία και την παραγωγή τροφίμων. Οι φοιτητές αποκτούν βασικές και εξειδικευμένες γνώσεις στους τομείς της κτηνιατρικής, της αναπαραγωγής, της νοσηλείας και θεραπείας ζώων, της ζωικής παραγωγής και πολλών άλλων σχετικών θεμάτων.
  
  Επιπρόσθετα, διαθέτει σύγχρονες εγκαταστάσεις, εργαστήρια και κλινικές για την πρακτική εκπαίδευση των φοιτητών. Επιπλέον, συνεργάζεται με διάφορους φορείς, ερευνητικά κέντρα και κτηνιατρικές κλινικές, προσφέροντας έτσι στους φοιτητές πολλές ευκαιρίες για πρακτική εμπειρία και έρευνα.
  
  Διαδραματίζει σημαντικό ρόλο στην εκπαίδευση των μελλοντικών γενεών κτηνιάτρων, παρέχοντάς τους τις απαραίτητες γνώσεις και δεξιότητες για την άσκηση του επαγγέλματος τους με ασφάλεια και αποτελεσματικότητα.
  
  Με την συνεχή εξέλιξη των επιστημονικών ερευνών και την εφαρμογή τεχνολογικών εξελίξεων, η σχολή επίσης προωθεί την έρευνα και την καινοτομία στον τομέα της κτηνιατρικής, συμβάλλοντας στη βελτίωση της υγείας και της ποιότητας ζωής των ζώων, στην ανάπτυξη βιώσιμων μεθόδων παραγωγής καθώς και σε ανάπτυξη νέων και πιο αποδοτικών μεθόδων εκμάθησης. 
  
  Έτσι, με την βοήθεια μελών του εργαστηρίου διατροφής της κτηνιατρικής ΑΠΘ (Γιάννης και Στέλλα) αλλά και την αμέριστη βοήθεια του αναπληρωτή καθηγητή κ. Γιάννενα Ηλία προχωρήσαμε στην δημιουργία διαδικτυακής σελίδας για την διαμόρφωση των ζωοτροφών και δημιουργία σιτηρεσίων έτσι ώστε να έχουμε μεγιστοποίηση της απόδοσης των ζώων αλλά και ελαχιστοποίηση του κόστους.
  </p>

<section id="how-it-works" class="built" aria-labelledby="built-h">
	<h2 id="built-h">Πώς είναι φτιαγμένη η εφαρμογή</h2>
	<Architecture />
	<div class="video-wrap">
		<div>
			<p class="eyebrow">Σύντομη ξενάγηση</p>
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
	<div class="method-grid">
		<div><b>1. Επιλογή δεδομένων</b><p>Διαλέγεις ζώο, στάδιο, τροφές, τιμές και θρεπτικές απαιτήσεις.</p></div>
		<div><b>2. Γραμμικό μοντέλο</b><p>Ο solver βρίσκει ποσότητες που καλύπτουν τις απαιτήσεις και το συνολικό βάρος.</p></div>
		<div><b>3. Έλεγχος λύσης</b><p>Βλέπεις κάθε απαίτηση, το κόστος ανά kg και το αποτύπωμα ανά kg μείγματος.</p></div>
		<div><b>4. Απόφαση</b><p>Συγκρίνεις το φθηνότερο μείγμα με λύσεις χαμηλότερου αποτυπώματος.</p></div>
	</div>
</section>

<style>
	.built {
		max-width: 1100px;
		margin: 48px auto 24px;
		padding: 0 16px;
		text-align: left;
	}
	.built h2 {
		font: 650 22px/1.2 var(--sans);
		letter-spacing: -0.012em;
		color: var(--ink);
		margin-bottom: 16px;
	}
	.method-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:24px}.method-grid>div{border:1px solid var(--line);border-radius:var(--radius);padding:16px;background:var(--surface)}.method-grid b{font-size:15px}.method-grid p{color:var(--muted);font-size:14px;margin-top:8px}@media(max-width:760px){.method-grid{grid-template-columns:1fr 1fr}}@media(max-width:480px){.method-grid{grid-template-columns:1fr}}
	.video-wrap{display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1.3fr);gap:20px;align-items:start;margin:28px 0;padding:20px;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface)}.video-wrap h3{margin:0;font:650 21px/1.2 var(--sans);color:var(--ink)}.video-wrap p{color:var(--muted);font-size:14px}.video-wrap .eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:12px;color:var(--accent);font-weight:700;margin:0 0 6px}.video-wrap video{width:100%;border-radius:10px;background:#0b1220;aspect-ratio:16/9}.video-wrap details{grid-column:1/-1;color:var(--muted);font-size:14px}.video-wrap summary{cursor:pointer;color:var(--ink);font-weight:650}@media(max-width:760px){.video-wrap{grid-template-columns:1fr}}
</style>
