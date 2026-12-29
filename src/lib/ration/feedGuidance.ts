import type { Feed } from '#lib/stores/types.ts';

export type FeedGuidance = {
	min: number;
	max: number;
	reason: string;
	source: string;
	sourceUrl: string;
};

/** Conservative formulation hints. They are starting points for review, not animal-specific prescriptions. */
export function guidanceForFeed(feed: Feed): FeedGuidance {
	const name = (feed.Title ?? '').toLocaleLowerCase('el');
	const protein = Number((feed as any).CrudeProtein);
	const ash = Number((feed as any).Ash);
	const calcium = Number((feed as any).Calcium);
	const mineral = /αλάτι|salt|ασβέστι|ανθρακ|φωσφορ|premix|πρόμιγμα|mineral/.test(name);
	if (mineral || (Number.isFinite(ash) && ash > 100 && Number.isFinite(calcium) && calcium > 5)) {
		return {
			min: 0,
			max: 5,
			reason: 'Μεταλλικό ή συμπληρωματικό υλικό. Κράτησέ το χαμηλά και έλεγξε την ετικέτα.',
			source: 'Έλεγχος εκκίνησης · NRC και Feed Tables',
			sourceUrl:
				'https://nap.nationalacademies.org/catalog/2114/nutrient-requirements-of-poultry-ninth-revised-edition-1994'
		};
	}
	if (Number.isFinite(protein) && protein >= 300) {
		return {
			min: 0,
			max: 30,
			reason: 'Συμπυκνωμένη πηγή πρωτεΐνης. Το όριο αποφεύγει υπερβολική συμμετοχή.',
			source: 'Εύρος εκκίνησης · NRC και Feed Tables',
			sourceUrl:
				'https://nap.nationalacademies.org/catalog/2114/nutrient-requirements-of-poultry-ninth-revised-edition-1994'
		};
	}
	return {
		min: 0,
		max: 60,
		reason: 'Βασική τροφή. Το όριο αφήνει χώρο για συμπληρωματικές τροφές και έλεγχο ισορροπίας.',
		source: 'Εύρος εκκίνησης · INRAE-CIRAD-AFZ Feed Tables',
		sourceUrl: 'https://feedtables.com/'
	};
}
