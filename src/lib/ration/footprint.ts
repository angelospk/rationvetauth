// Carbon footprint of feed ingredients, kg CO2-eq per kg as fed.
// Source: INRAE-CIRAD-AFZ Feed Tables, environmental data from the ECOALIM
// dataset (Wilfart et al. 2016, PLOS ONE 11(12): e0167343), indicator
// "Climate change (ILCD)", https://feedtables.com/content/climate-change-ilcd
// (values checked against that page on 2026-12-12).
//
// Assumptions (one per ingredient, so results are reproducible):
// - Cereals and pulses: origin France, conventional, "ex storage agency".
// - Imported soybean products and palm products: Brazil/Malaysia,
//   "average deforestation", "ex port of delivery". Without land-use change
//   soybean meal 48 is 0.582 instead of 1.385 — the largest sensitivity in the data.
// - Sunflower meal: Ukraine, dehulled, ex port (usual import for Greece).
// - `proxy: true` = no row for this exact feed; the nearest row is used.
// Feeds that are not listed have no value: the user enters one, or the
// footprint is not computed.

export const FOOTPRINT_SOURCE =
	'INRAE-CIRAD-AFZ Feed Tables / ECOALIM, Climate change (ILCD), kg CO₂-eq/kg ως έχει';
export const FOOTPRINT_SOURCE_URL = 'https://feedtables.com/content/climate-change-ilcd';

export interface FootprintEntry {
	/** kg CO2-eq per kg feed, as fed */
	value: number;
	/** row of the source table that was used */
	ref: string;
	proxy?: boolean;
}

export const FOOTPRINTS: Record<string, FootprintEntry> = {
	Καλαμπόκι: { value: 0.443, ref: 'Maize, FR, ex storage agency' },
	Κριθάρι: { value: 0.374, ref: 'Barley, FR, ex storage agency' },
	Βρώμη: { value: 0.496, ref: 'Oats, FR, ex storage agency' },
	'Σιτάρι (μαλακό)': { value: 0.41, ref: 'Wheat, soft, FR, ex storage agency' },
	'Σιτάρι (σκληρό)': { value: 0.41, ref: 'Wheat, soft, FR, ex storage agency', proxy: true },
	Τριτικάλι: { value: 0.477, ref: 'Triticale, FR, ex storage agency' },
	Σόργο: { value: 0.35, ref: 'Sorghum, FR, ex storage agency' },
	Μπιζέλι: { value: 0.189, ref: 'Pea, FR, ex storage agency' },
	Κουκί: { value: 0.178, ref: 'Faba bean, white flowers, FR, ex storage agency' },
	Σόγια: {
		value: 1.399,
		ref: 'Soybean, whole, extruded, BR processed in FR, average deforestation'
	},
	'Λούπινο λευκό': { value: 0.284, ref: 'Lupin, white, FR, ex storage agency' },
	'Λούπινο κίτρινο': { value: 0.284, ref: 'Lupin, white, FR, ex storage agency', proxy: true },
	'Σπέρματα ηλίανθου': { value: 0.536, ref: 'Sunflower seed, whole, FR, ex storage agency' },
	'Σπέρματα λιναριού': { value: 0.895, ref: 'Linseed, whole, FR, ex storage agency' },
	'Σόγιας - 44': {
		value: 1.385,
		ref: 'Soybean meal 48, BR, average deforestation, ex port',
		proxy: true
	},
	'Σόγιας - 48': { value: 1.385, ref: 'Soybean meal 48, BR, average deforestation, ex port' },
	Ηλίανθου: { value: 0.554, ref: 'Sunflower meal, dehulled, Ukraine, ex port' },
	Λιναριού: { value: 0.568, ref: 'Linseed meal, oil > 5%, FR, ex factory' },
	Ελαιοκράμβης: { value: 0.383, ref: 'Rapeseed meal, oil < 5%, FR, ex factory' },
	Φοινικακαρίων: {
		value: 3.009,
		ref: 'Palm kernel meal, MY, average deforestation, ex port'
	},
	'Πίτυρα σιταριού (χονδρά)': { value: 0.073, ref: 'Wheat bran, FR, ex factory' },
	'Πίτυρα σιταριού (ψιλά)': { value: 0.092, ref: 'Wheat middlings, FR, ex factory' },
	'Άλευρα γλουτένης 60': { value: 1.635, ref: 'Corn gluten meal, FR, ex factory' },
	'Κτηνοτροφική γλουτένη-20': { value: 0.346, ref: 'Corn gluten feed, FR, ex factory' },
	Καλαμποκόπιτα: { value: 0.217, ref: 'Maize germ meal, oil 5-20%, FR, ex factory', proxy: true },
	'Πολτός ζαχαροτεύτλων': { value: 0.233, ref: 'Beet pulp, dried, FR, ex factory' },
	'Μελάσα ζαχαροτεύτλων': { value: 0.097, ref: 'Molasses, beet, FR, ex factory' },
	'Κρεατάλευρο - 50%': { value: 0.257, ref: 'Processed animal proteins, pig, FR', proxy: true },
	'Κρεατάλευρο - 60%': { value: 0.257, ref: 'Processed animal proteins, pig, FR', proxy: true },
	'Κρεατάλευρο - 70%': { value: 0.257, ref: 'Processed animal proteins, pig, FR', proxy: true },
	'Υπολείμματα πτηνοσφαγείων': {
		value: 0.436,
		ref: 'Processed animal proteins, poultry 60-70%, FR',
		proxy: true
	},
	'Ανθρακικό ασβέστιο': { value: 0.042, ref: 'Calcium carbonate, EU, > 63 µm' },
	Σόδα: { value: 0.195, ref: 'Sodium bicarbonate, EU, ex factory' },
	Αλάτι: { value: 0.121, ref: 'Sodium chloride, FR, ex factory' },
	'Φωσφορικό ασβέστιο 18': { value: 1.33, ref: 'Dicalcium phosphate dihydrate, FR' },
	'Φωσφορικό ασβέστιο 22': { value: 1.258, ref: 'Monocalcium phosphate, FR', proxy: true },
	'Φωσφορικό ασβέστιο 24': { value: 1.258, ref: 'Monocalcium phosphate, FR', proxy: true },
	Σογιέλαιο: { value: 3.38, ref: 'Soybean oil, BR, average deforestation, ex port' },
	Ηλιέλαιο: { value: 1.132, ref: 'Sunflower oil, FR, no dehulling, ex factory' },
	'Ζωικό λίπος': { value: 0.661, ref: 'Lard, FR, ex factory', proxy: true },
	'Φυτικό λίπος κοκκοφοίνικα': {
		value: 4.777,
		ref: 'Palm oil, MY, average deforestation, ex port',
		proxy: true
	}
};

export function footprintOf(title: string | undefined): FootprintEntry | undefined {
	return title ? FOOTPRINTS[title] : undefined;
}
