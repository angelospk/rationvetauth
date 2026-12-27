<script lang="ts">
	import EpsilonFigure from '$lib/figures/EpsilonFigure.svelte';
	let { visible = true } = $props();
	// Sources behind the numbers on this page. DOIs checked on Crossref, 2026-12-12.
	const refs = [
		{
			what: 'Θρεπτική σύσταση δημόσιων τροφών και πρότυπα απαιτήσεων',
			cite: 'Φλώρου-Πανέρη Π., Χρηστάκη Ε., Γιάννενας Η. (2013). Ζωοτροφές και καταρτισμός σιτηρεσίων. Θεσσαλονίκη: Τζίολα.'
		},
		{
			what: 'Αποτύπωμα άνθρακα τροφών (Climate change, ILCD· kg CO₂-eq/kg ως έχει)',
			cite: 'Wilfart A., Espagnol S., Dauguet S., Tailleur A., et al. (2016). ECOALIM: A dataset of environmental impacts of feed ingredients used in French animal production. PLOS ONE, 11(12), e0167343.',
			doi: '10.1371/journal.pone.0167343',
			url: 'https://feedtables.com/content/climate-change-ilcd',
			urlLabel: 'INRAE-CIRAD-AFZ Feed Tables'
		},
		{
			what: 'Μέθοδος ε-περιορισμού για την καμπύλη κόστους–αποτυπώματος',
			cite: 'Haimes Y. Y., Lasdon L. S., Wismer D. A. (1971). On a bicriterion formulation of the problems of integrated system identification and system optimization. IEEE Transactions on Systems, Man, and Cybernetics, SMC-1(3), 296–297.',
			doi: '10.1109/TSMC.1971.4308298'
		},
		{
			what: 'Πολυκριτηριακή σύνθεση ζωοτροφών με περιβαλλοντικούς δείκτες',
			cite: 'Garcia-Launay F., Dusart L., Espagnol S., Laisse-Redoux S., et al. (2018). Multiobjective formulation is an effective method to reduce environmental impacts of livestock feeds. British Journal of Nutrition, 120(11), 1298–1309.',
			doi: '10.1017/S0007114518002672'
		},
		{
			what: '',
			cite: 'Mackenzie S. G., Leinonen I., Ferguson N., Kyriazakis I. (2016). Towards a methodology to formulate sustainable diets for livestock: accounting for environmental impact in diet formulation. British Journal of Nutrition, 115(10), 1860–1874.',
			doi: '10.1017/S0007114516000763'
		},
		{
			what: '',
			cite: 'Méda B., Garcia-Launay F., Dusart L., Ponchant P., et al. (2021). Reducing environmental impacts of feed using multiobjective formulation: what benefits at the farm gate for pig and broiler production? Animal, 15(1), 100024.',
			doi: '10.1016/j.animal.2020.100024'
		},
		{
			what: 'Βάσεις για ανάγκες και ασφαλή σύνθεση πτηνοτροφών',
			cite: 'National Research Council (1994). Nutrient Requirements of Poultry, 9th revised edition.',
			url: 'https://nap.nationalacademies.org/catalog/2114/nutrient-requirements-of-poultry-ninth-revised-edition-1994',
			urlLabel: 'National Academies Press'
		},
		{
			what: 'Βάσεις για ανάγκες και ασφαλή σύνθεση χοιροτροφών',
			cite: 'National Research Council (2012). Nutrient Requirements of Swine, 11th revised edition.',
			url: 'https://nap.nationalacademies.org/catalog/13298/nutrient-requirements-of-swine-eleventh-revised-edition',
			urlLabel: 'National Academies Press'
		},
		{
			what: 'Επίλυση γραμμικού προγράμματος (simplex)',
			cite: 'GNU Linear Programming Kit (GLPK), A. Makhorin· μεταγλώττιση σε WebAssembly: glpk.js, J. Vaillant.',
			url: 'https://www.gnu.org/software/glpk/',
			urlLabel: 'gnu.org/software/glpk'
		}
	];
</script>

{#if visible}<section class="refs" aria-labelledby="refs-h">
		<h2 id="refs-h">Πηγές &amp; μεθοδολογία</h2>
		<p class="method">
			Το μείγμα προκύπτει από γραμμικό πρόγραμμα: ελαχιστοποίηση του κόστους (ή του αποτυπώματος)
			υπό τους περιορισμούς θρεπτικών συστατικών ανά kg μείγματος και τα όρια συμμετοχής κάθε
			τροφής. Η καμπύλη κόστους–αποτυπώματος υπολογίζεται με τη μέθοδο ε-περιορισμού [3]: κάθε
			σημείο είναι το φθηνότερο μείγμα με αποτύπωμα έως ένα όριο. Το αποτύπωμα αφορά την παραγωγή
			των τροφών («από το λίκνο ως την πύλη»), όχι τις εκπομπές του ζώου.
		</p>
		<EpsilonFigure />
		<ol>
			{#each refs as r}
				<li>
					{#if r.what}<span class="what">{r.what}.</span>{/if}
					{r.cite}
					{#if r.doi}<a href="https://doi.org/{r.doi}" target="_blank" rel="noopener">doi:{r.doi}</a
						>{/if}
					{#if r.url}<a href={r.url} target="_blank" rel="noopener">{r.urlLabel}</a>{/if}
				</li>
			{/each}
		</ol>
	</section>{/if}

<style>
	.refs {
		text-align: left;
		border-top: 1px solid var(--line);
		margin-top: 28px;
		padding-top: 18px;
		color: var(--muted);
		font-size: 12.5px;
		line-height: 1.55;
	}
	h2 {
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink);
		margin-bottom: 8px;
	}
	.method {
		max-width: 80ch;
		margin-bottom: 10px;
	}
	ol {
		list-style: decimal;
		padding-left: 22px;
		display: grid;
		gap: 4px;
		max-width: 110ch;
	}
	.what {
		color: var(--ink);
	}
	a {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-color: var(--line);
		text-underline-offset: 2px;
		margin-left: 4px;
		overflow-wrap: anywhere;
	}
</style>
