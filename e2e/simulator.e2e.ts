import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import { addSimulatedController, enableDevMode, openConsole, simulated } from './helpers.ts';

const NICKNAMES = ['Zoé', 'Malo', 'Inès', 'Sacha'];

// Une seule console pour le fichier : le serveur limite la création de salons.
test.describe.configure({ mode: 'serial' });
let page: Page;
const controllers: FrameLocator[] = [];

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await openConsole(page);
  await enableDevMode(page);
});

test.afterAll(() => page.close());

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
