import { expect, test } from '@playwright/test';

test.describe('consistent public UI', () => {
 test('home points to detailed method and keeps the solver CTA', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Νέο σιτηρέσιο' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Αναλυτικά η μέθοδος' })).toHaveAttribute('href', '/about#how-it-works');
 });
 test('about page shows the detailed solver diagram', async ({ page }) => {
  await page.goto('/about');
  await expect(page.locator('#how-it-works')).toBeVisible();
  await expect(page.getByAltText(/Διάγραμμα της ροής/)).toBeVisible();
  await expect(page.getByText('Το μέγιστο αποτύπωμα είναι πραγματικός περιορισμός.')).toBeVisible();
  await expect(page.locator('video[aria-label="Πώς λειτουργεί το RationVet"]')).toBeVisible();
 });
 test('automatic and manual workspaces use the same mode navigation', async ({ page }) => {
  for (const route of ['/newration/linear', '/newration']) {
   await page.goto(route);
   const modes = page.getByRole('navigation', { name: 'Τρόπος σύνθεσης' });
   await expect(modes).toBeVisible();
   await expect(modes.getByRole('link', { name: /Υπολογισμός/ })).toBeVisible();
   await expect(modes.getByRole('link', { name: /Χειροκίνητη σύνθεση/ })).toBeVisible();
  }
 });
 test('manual table explains its add controls', async ({ page }) => {
  await page.goto('/newration');
  await expect(page.getByText('Προσαρμογή πίνακα')).toBeVisible();
  await page.getByRole('button', { name: /Δημόσια τροφή/ }).click();
  await expect(page.getByText('Αναζήτηση δημόσιας τροφής')).toBeVisible();
  await page.getByRole('button', { name: /Θρεπτική στήλη/ }).click();
  await expect(page.getByText('Πρόσθεσε θρεπτική στήλη')).toBeVisible();
 });
 test('login and registration explain an existing session clearly', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('Σύνδεση σε λογαριασμό')).toBeVisible();
  await page.goto('/register');
  await expect(page.getByRole('heading', { name: /Δημιουργία Λογαριασμού/ })).toBeVisible();
 });
});
