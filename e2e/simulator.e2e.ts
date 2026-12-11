import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import {
  addSimulatedController,
  enableDevMode,
  joinFromPhone,
  openConsole,
  simulated,
} from './helpers.ts';

const NICKNAMES = ['Zoé', 'Malo', 'Inès', 'Sacha'];

// Une seule console pour le fichier : le serveur limite la création de salons.
test.describe.configure({ mode: 'serial' });
let page: Page;
let code: string;
const controllers: FrameLocator[] = [];

test.beforeAll(async ({ browser }) => {
  // axe demande une page ouverte dans un contexte créé par le test.
  page = await (await browser.newContext()).newPage();
  code = await openConsole(page);
  await enableDevMode(page);
});

test.afterAll(() => page.context().close());

test('une partie se joue avec 4 manettes simulées', async () => {
  for (const [index, nickname] of NICKNAMES.entries()) {
    controllers.push(await addSimulatedController(page, index + 1, nickname));
  }
  const chips = page.locator('.chip');
  await expect(chips).toHaveCount(4);
  for (const chip of await chips.all()) await expect(chip).toContainText('Simulée');
  await expect(controllers[1]!.getByText('Simulée 2')).toBeVisible();

  // Le premier joueur est l'hôte : il choisit et lance le jeu depuis son menu d'hôte.
  const host = controllers[0]!;
  await host.getByRole('button', { name: "Menu d'hôte" }).click();
  await host.getByLabel(/Jeu de test/).check();
  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  await host.getByRole('button', { name: 'Fermer' }).click();

  const game = page.frameLocator('iframe[title="Jeu en cours"]');
  await expect(game.locator('#status')).toHaveText('Prêt : 4 joueurs');
  for (const [index, controller] of controllers.entries()) {
    await controller.getByRole('button', { name: 'Appuyer' }).click();
    await expect(game.locator('#inputs')).toContainText(`${NICKNAMES[index]} appuie`);
  }
});

test('les manettes simulées gardent leur session après un rechargement', async () => {
  // Recharge chaque manette simulée, comme un téléphone qui recharge sa page.
  for (const slot of NICKNAMES.keys()) {
    const frame = page.frame({ url: new RegExp(`sim=${slot + 1}$`) })!;
    await frame.goto(frame.url());
  }
  const game = page.frameLocator('iframe[title="Jeu en cours"]');
  await expect(page.locator('.chip')).toHaveCount(4);
  for (const [index, nickname] of NICKNAMES.entries()) {
    // La partie continue : chaque manette retrouve son bouton, sous son propre pseudo.
    await simulated(page, index + 1)
      .getByRole('button', { name: 'Appuyer' })
      .click();
    await expect(game.locator('#inputs li').last()).toHaveText(`${nickname} appuie`);
  }
});

test('le journal montre, filtre, met en pause et exporte les messages', async () => {
  const log = page.getByRole('region', { name: 'Journal des messages' });
  const lines = log.getByRole('list').getByRole('listitem');
  await log.getByLabel('Type').selectOption('player:input');
  await log.getByLabel('Joueur').selectOption({ label: 'Malo' });
  await simulated(page, 2).getByRole('button', { name: 'Appuyer' }).click();
  await expect(lines.first()).toContainText('Console → jeu');
  await expect(lines.first()).toContainText('Malo');
  // Un appui donne deux lignes : k « down » puis k « up », la plus récente en haut. Le « up »
  // arrive en dernier : on l'attend avant de compter les lignes.
  await expect(lines.first()).toContainText('"k":"up"');
  await expect(lines.nth(1)).toContainText('"k":"down"');
  for (const line of await lines.all()) await expect(line).toContainText('player:input');

  // En pause, un nouvel appui n'ajoute aucune ligne.
  const count = await lines.count();
  await log.getByRole('button', { name: 'Mettre le journal en pause' }).click();
  await simulated(page, 2).getByRole('button', { name: 'Appuyer' }).click();
  await expect(page.frameLocator('iframe[title="Jeu en cours"]').locator('#inputs li')).toHaveCount(
    NICKNAMES.length * 2 + 2,
  );
  await expect(lines).toHaveCount(count);
  await log.getByRole('button', { name: 'Reprendre le journal' }).click();

  const download = page.waitForEvent('download');
  await log.getByRole('button', { name: 'Exporter en JSON' }).click();
  const exported = JSON.parse(await readFile(await (await download).path(), 'utf8')) as {
    type: string;
  }[];
  expect(exported.length).toBe(count);
  expect(exported.every(({ type }) => type === 'player:input')).toBe(true);

  // Le panneau se parcourt au clavier : la liste reçoit le focus pour défiler.
  await expect(log.getByRole('list')).toHaveAttribute('tabindex', '0');
  const results = await new AxeBuilder({ page })
    .include('.message-log')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('la latence de chaque joueur est affichée et mise à jour', async ({ browser }) => {
  const panel = page.getByRole('region', { name: 'Latence' });
  const row = (nickname: string) => panel.getByRole('row').filter({ hasText: nickname });
  const value = /([0-9]+ ms|< 1 ms)/;

  // Manette simulée : mesure exacte, de l'appui à la remise au jeu.
  await simulated(page, 1).getByRole('button', { name: 'Appuyer' }).click();
  await expect(row('Zoé')).toContainText('Exacte');
  await expect(row('Zoé')).toContainText(value);

  // Téléphone : mesure estimée à partir des pings toutes les 2 s.
  const phone = await browser.newPage();
  await joinFromPhone(phone, code, 'Lina');
  await expect(row('Lina')).toContainText('Estimée', { timeout: 6000 });
  await expect(row('Lina')).toContainText(value);
  await phone.close();
});

test('la partie se termine, puis se quitte depuis la console et depuis le menu d’hôte', async () => {
  const game = page.frameLocator('iframe[title="Jeu en cours"]');
  const host = simulated(page, 1);
  const menu = host.getByRole('button', { name: "Menu d'hôte" });

  // Le jeu termine la partie : écran des résultats, puis retour au lobby depuis la console.
  await game.getByRole('button', { name: 'Terminer la partie' }).click();
  await expect(page.locator('iframe[title="Jeu en cours"]')).toHaveCount(0);
  await expect(page.getByText('Partie terminée.')).toBeVisible();
  await page.getByRole('button', { name: 'Retour au lobby' }).click();
  await expect(page.getByText('Partie terminée.')).toHaveCount(0);

  // La console arrête une partie en cours, après confirmation.
  await menu.click();
  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  await host.getByRole('button', { name: 'Fermer' }).click();
  await expect(game.locator('#status')).toContainText('Prêt');
  await page.getByRole('button', { name: 'Quitter la partie' }).click();
  await page.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('iframe[title="Jeu en cours"]')).toHaveCount(0);

  // L'hôte arrête la partie depuis son menu, après confirmation.
  await menu.click();
  await host.getByRole('button', { name: 'Lancer la partie' }).click();
  await expect(game.locator('#status')).toContainText('Prêt');
  await host.getByRole('button', { name: 'Quitter la partie' }).click();
  await host.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('iframe[title="Jeu en cours"]')).toHaveCount(0);
  await expect(host.getByRole('button', { name: 'Lancer la partie' })).toBeVisible();
});
