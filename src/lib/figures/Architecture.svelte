<figure class="arch">
 <img class="diagram" src="/figures/ration-context.svg" alt="Διάγραμμα της ροής από τους χρήστες και τα δεδομένα έως την επίλυση σιτηρεσίου" width="864" height="672" />
 <div class="explain">
  <h3>Τι γίνεται στην πράξη</h3>
  <p>Οι τροφές και οι απαιτήσεις γίνονται ένα μαθηματικό μοντέλο. Ο GLPK δοκιμάζει τους επιτρεπτούς συνδυασμούς και κρατά τη λύση που καλύπτει τους στόχους με το μικρότερο κόστος.</p>
  <p>Το μέγιστο αποτύπωμα είναι πραγματικός περιορισμός. Το μοντέλο ελέγχει ότι το σταθμισμένο άθροισμα των τιμών CO₂-eq δεν ξεπερνά το όριο.</p>
  <p class="note">Η επίλυση τρέχει στον browser. Ο server κρατά μόνο τα δεδομένα λογαριασμού.</p>
 </div>
</figure>
<style>
	.arch {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 32px 48px;
		align-items: center;
		color: var(--muted);
		font: 16px/1.55 var(--sans);
		text-align: left;
	}
	/* the svg reads the page's color-scheme, so it follows the theme switch */
	.diagram {
		width: 100%;
		height: auto;
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	.explain {
		display: grid;
		gap: 12px;
		max-width: 52ch;
	}
	.explain h3 {
		color: var(--ink);
		font: 600 20px/1.25 var(--sans);
	}
	.note {
		border-top: 1px solid var(--line);
		padding-top: 12px;
		font-size: 14px;
	}
	@media (max-width: 860px) {
		.arch {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
