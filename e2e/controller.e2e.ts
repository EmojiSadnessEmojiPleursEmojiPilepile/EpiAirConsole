import { expect, test, type Page } from '@playwright/test';
import { joinFromPhone, openConsole } from './helpers.ts';

// Une seule console pour le fichier : le serveur limite la création de salons.
test.describe.configure({ mode: 'serial' });
let consolePage: Page;
let code: string;

test.beforeAll(async ({ browser }) => {
  consolePage = await browser.newPage();
  code = await openConsole(consolePage);
});

test.afterAll(() => consolePage.close());

test('un téléphone rejoint le salon par le QR code', async ({ page }) => {
  await joinFromPhone(page, code, 'Zoé');
  await expect(page.getByText("Tu es l'hôte du salon.")).toBeVisible();
  await expect(page.getByText(/^Simulée/)).toHaveCount(0);
  await expect(consolePage.locator('.chip').first()).toHaveText('Zoé (hôte)');
});

test('le téléphone garde sa place après un rechargement', async ({ page }) => {
  await joinFromPhone(page, code, 'Malo');
  const players = consolePage.locator('.chip');
  await expect(players).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.me-name')).toHaveText('Malo');
  await expect(players).toHaveCount(2);
});
