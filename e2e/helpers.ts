import { expect, type FrameLocator, type Page } from '@playwright/test';

// Ouvre la console et rend le code du salon.
export async function openConsole(page: Page): Promise<string> {
  await page.goto('/');
  const code = page.locator('.code');
  await expect(code).toHaveText(/^\d{4} \d{4}$/);
  return (await code.textContent())!.replace(/\D/g, '');
}

export async function enableDevMode(page: Page): Promise<void> {
  await page.getByLabel('Mode développeur').check();
  await expect(page.getByRole('heading', { name: 'Simulateur de manettes' })).toBeVisible();
}

export function simulated(page: Page, slot: number): FrameLocator {
  return page.frameLocator(`iframe[title="Manette simulée ${slot}"]`);
}

// Ajoute une manette simulée et la fait rejoindre le salon avec ce pseudo.
export async function addSimulatedController(
  page: Page,
  slot: number,
  nickname: string,
): Promise<FrameLocator> {
  await page.getByRole('button', { name: 'Ajouter une manette' }).click();
  const controller = simulated(page, slot);
  await controller.getByLabel('Pseudo').fill(nickname);
  await controller.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(controller.getByRole('heading', { name: 'Salon', exact: true })).toBeVisible();
  return controller;
}

// Un téléphone ouvre l'adresse du QR code et rejoint le salon.
export async function joinFromPhone(page: Page, code: string, nickname: string): Promise<void> {
  await page.goto(`/controller/?room=${code}`);
  // Le champ affiche le code en deux groupes de 4 chiffres.
  await expect(page.getByLabel('Code du salon')).toHaveValue(
    `${code.slice(0, 4)} ${code.slice(4)}`,
  );
  await page.getByLabel('Pseudo').fill(nickname);
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(page.locator('.me-name')).toHaveText(nickname);
}
