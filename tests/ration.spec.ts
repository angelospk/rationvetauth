import { expect, test, type Page } from '@playwright/test';

// Real end-to-end use of the ration workspace. Needs the public feed table
// (PocketBase) to answer, like the app itself.

const FEEDS: [string, string][] = [
	['Καλαμπόκι', '0,25'],
	['Κριθάρι', '0,22'],
	['Μπιζέλι', '0,32'],
	['Σόγιας - 48', '0,45'],
	['Πίτυρα σιταριού (χονδρά)', '0,18'],
	['Σογιέλαιο', '1,10'],
	['Ανθρακικό ασβέστιο', '0,08'],
	['Φωσφορικό ασβέστιο 18', '0,70'],
	['Αλάτι', '0,10']
];

async function setUp(page: Page) {
	await page.goto('/newration/linear');
	await page.getByRole('combobox', { name: /^Ζώο/ }).selectOption('poultry');
	await page.getByRole('combobox', { name: /^Κατηγορία/ }).selectOption({ index: 2 }); // broilers
	await page.getByRole('combobox', { name: /^Στάδιο/ }).selectOption({ index: 2 }); // 2 to 5 weeks
	for (const [name, price] of FEEDS) {
		await page.getByLabel('Αναζήτηση τροφής').fill(name.slice(0, 6));
		await page.getByRole('button', { name: `＋ ${name}`, exact: true }).click();
		await page.getByLabel(`Τιμή ${name}`, { exact: true }).fill(price);
	}
}

test('solves a broiler ration, meets every requirement, shows the cost-footprint curve', async ({
	page
}) => {
	await setUp(page);
	await page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' }).click();
	await expect(page.getByText('✓ Λύθηκε')).toBeVisible({ timeout: 20_000 });
	const checks = page.locator('details', { hasText: 'Έλεγχος απαιτήσεων' });
	await expect(checks.getByText('✗')).toHaveCount(0);
	await expect(page.getByRole('img', { name: /Καμπύλη κόστους/ })).toBeVisible();

	// changing a price marks the result as stale
	await page.getByLabel('Τιμή Καλαμπόκι', { exact: true }).fill('0,26');
	await expect(page.getByText('Χρειάζεται νέος υπολογισμός')).toBeVisible();

	// least-footprint end of the curve has a lower footprint and a higher cost
	await page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' }).click();
	await expect(page.getByText('✓ Λύθηκε')).toBeVisible();
	const read = async (label: string) =>
		Number(
			(await page.locator('.stats > div', { hasText: label }).locator('strong').innerText())
				.replace(/[^\d,]/g, '')
				.replace(',', '.')
		);
	const cost0 = await read('Κόστος παρτίδας');
	const fp0 = await read('Αποτύπωμα');
	await page.getByRole('button', { name: 'Ελάχιστο αποτύπωμα' }).click();
	await expect(page.getByText('✓ Λύθηκε')).toBeVisible();
	await expect.poll(() => read('Αποτύπωμα')).toBeLessThan(fp0);
	expect(await read('Κόστος παρτίδας')).toBeGreaterThan(cost0);
});

test('an impossible requirement is reported with its cause, not a fake mix', async ({ page }) => {
	await setUp(page);
	await page.getByRole('tab', { name: /Απαιτήσεις/ }).click();
	await page.getByLabel(/^Τιμή για [OΟ][AΑ][OΟ]$/).fill('600');
	await page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' }).click();
	await expect(page.getByText('✗ Ανέφικτο')).toBeVisible({ timeout: 20_000 });
	await expect(page.getByText(/[OΟ][AΑ][OΟ]: απαιτείται ≥ 600, μέγιστο εφικτό/)).toBeVisible();
	await expect(page.getByText('Κόστος παρτίδας')).toHaveCount(0); // no mix is shown
});

test('a feed without a price is named, never treated as free', async ({ page }) => {
	await setUp(page);
	await page.getByLabel('Τιμή Αλάτι', { exact: true }).fill('');
	await page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' }).click();
	await expect(page.getByText('Λείπει τιμή (€/kg) για: Αλάτι')).toBeVisible({ timeout: 20_000 });
});

test('phone width: no horizontal scroll and the solve button stays reachable', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await setUp(page);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
	await expect(page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' })).toBeInViewport();
});

test('switching animal drops the old template; a negative footprint is rejected', async ({ page }) => {
	await setUp(page);
	await page.getByRole('combobox', { name: /^Ζώο/ }).selectOption('swine');
	await expect(page.getByRole('tab', { name: /Απαιτήσεις/ })).toHaveText(/Απαιτήσεις\s*0/);
	await page.getByRole('combobox', { name: /^Ζώο/ }).selectOption('poultry');
	await page.getByRole('combobox', { name: /^Κατηγορία/ }).selectOption({ index: 2 });
	await page.getByRole('combobox', { name: /^Στάδιο/ }).selectOption({ index: 2 });
	await page.getByLabel('Αποτύπωμα Αλάτι', { exact: true }).fill('-1');
	await page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' }).click();
	await expect(page.getByText('Το αποτύπωμα για «Αλάτι» δεν μπορεί να είναι αρνητικό.')).toBeVisible();
});
