import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { joinFromPhone, openConsole } from '../helpers.ts';

// Critères WCAG 2.2 A et AA que axe sait contrôler ; le reste se vérifie à la main.
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: Page) {
  return (await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations;
}

test('les écrans de la manette n’ont aucune erreur d’accessibilité détectable', async ({
  page,
  browser,
}) => {
  const consolePage = await browser.newPage();
  const code = await openConsole(consolePage);

  await page.goto(`/controller/?room=${code}`);
  expect(await violations(page)).toEqual([]);

  await joinFromPhone(page, code, 'Zoé');
  expect(await violations(page)).toEqual([]);

  await page.getByRole('button', { name: "Options d'accessibilité" }).click();
  expect(await violations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: 'Compte' }).click();
  expect(await violations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: "Menu d'hôte" }).click();
  await expect(page.getByLabel(/Jeu de test/)).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await consolePage.close();
});
