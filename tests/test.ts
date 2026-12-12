import { expect, test } from '@playwright/test';

test('index page has expected content', async ({ page }) => {
	await page.goto('/');
	await expect(
		page.getByRole('heading', { level: 1, name: /φθηνότερο σιτηρέσιο/ })
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Νέο σιτηρέσιο' }).first()).toBeVisible();
	await expect(page.getByRole('img', { name: 'Από τις τροφές στο μείγμα' })).toBeVisible();
});
