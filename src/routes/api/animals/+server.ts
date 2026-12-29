import { animals } from '#lib/animaldata.js';

type SimplifiedAnimals = Record<string, Record<string, string[]>>;
const simplifiedAnimals: SimplifiedAnimals = {};
for (const [animalType, animalData] of Object.entries(animals)) {
	simplifiedAnimals[animalType] = {};
	for (const [category, categoryData] of Object.entries(animalData)) {
		simplifiedAnimals[animalType][category] = Object.keys(categoryData);
	}
}
const body = JSON.stringify(simplifiedAnimals);

export const GET = async () =>
	new Response(body, {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'public, max-age=86400, s-maxage=86400'
		}
	});
