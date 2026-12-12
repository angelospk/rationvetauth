import { expect, test } from '@playwright/test';

test('theme toggle switches light/dark and survives a reload', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/');
	const html = page.locator('html');
	await expect(html).toHaveAttribute('data-mode', 'dark');
	await expect(html).toHaveClass(/\bdark\b/);
	await page.getByRole('button', { name: 'Φωτεινό θέμα' }).click();
	await expect(html).toHaveAttribute('data-mode', 'light');
	await expect(html).not.toHaveClass(/\bdark\b/);
	await page.reload();
	await expect(html).toHaveAttribute('data-mode', 'light');
	await page.getByRole('button', { name: 'Σκούρο θέμα' }).click();
	await expect(html).toHaveAttribute('data-mode', 'dark');
});

test('no saved choice: the theme follows the system setting', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
});

test('one nav entry for a ration; a mode switch moves between automatic and manual', async ({
	page
}) => {
	await page.goto('/newration/linear');
	const nav = page.getByRole('navigation', { name: 'Κύρια πλοήγηση' });
	await expect(nav.getByRole('link', { name: 'Σιτηρέσιο', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
	const modes = page.getByRole('navigation', { name: 'Τρόπος σύνθεσης' });
	await expect(modes.getByRole('link', { name: /Αυτόματα/ })).toHaveAttribute('aria-current', 'page');
	await modes.getByRole('link', { name: /Χειροκίνητα/ }).click();
	await expect(page).toHaveURL(/\/newration$/);
	await expect(
		page.getByRole('navigation', { name: 'Τρόπος σύνθεσης' }).getByRole('link', { name: /Χειροκίνητα/ })
	).toHaveAttribute('aria-current', 'page');
	await expect(nav.getByRole('link', { name: 'Σιτηρέσιο', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
});

test('a solved mix continues in the manual table with the same feeds', async ({ page }) => {
	await page.goto('/newration/linear');
	await page.getByRole('combobox', { name: /^Ζώο/ }).selectOption('poultry');
	await page.getByRole('combobox', { name: /^Κατηγορία/ }).selectOption({ index: 2 });
	await page.getByRole('combobox', { name: /^Στάδιο/ }).selectOption({ index: 2 });
	for (const [name, price] of [
		['Καλαμπόκι', '0,25'],
		['Κριθάρι', '0,22'],
		['Μπιζέλι', '0,32'],
		['Σόγιας - 48', '0,45'],
		['Πίτυρα σιταριού (χονδρά)', '0,18'],
		['Σογιέλαιο', '1,10'],
		['Ανθρακικό ασβέστιο', '0,08'],
		['Φωσφορικό ασβέστιο 18', '0,70'],
		['Αλάτι', '0,10']
	]) {
		await page.getByLabel('Αναζήτηση τροφής').fill(name.slice(0, 6));
		await page.getByRole('button', { name: `＋ ${name}`, exact: true }).click();
		await page.getByLabel(`Τιμή ${name}`, { exact: true }).fill(price);
	}
	await page.getByRole('textbox', { name: /^Παρτίδα/ }).fill('200');
	await page.getByRole('button', { name: 'Βρες το φθηνότερο μείγμα' }).click();
	await expect(page.getByText('✓ Λύθηκε')).toBeVisible({ timeout: 20_000 });
	const cornKg = Number(
		(await page.locator('.mix table tr', { hasText: 'Καλαμπόκι' }).locator('td').nth(1).innerText())
			.replace(/\./g, '')
			.replace(',', '.')
	);
	expect(cornKg).toBeGreaterThan(1);
	await page.getByRole('button', { name: 'Συνέχισε χειροκίνητα' }).click();
	await expect(page).toHaveURL(/\/newration$/);
	const table = page.locator('table').first();
	await expect(table.getByText('Καλαμπόκι', { exact: true })).toBeVisible({ timeout: 20_000 });
	await expect(table.getByText('Σόγιας - 48', { exact: true })).toBeVisible();
	// same kg as the solved mix, same batch size
	const cornInput = table.locator('tr', { hasText: 'Καλαμπόκι' }).locator('input[type=number]').first();
	expect(Number(await cornInput.inputValue())).toBeCloseTo(cornKg, 1);
	await expect(table.locator('tr', { hasText: 'Σύνολο' }).locator('td').nth(1)).toHaveText(/^\s*200(\.0+)?\s*$/);
});
