import type { PublicPlayer } from '@capslock/protocol';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HostMenu from './HostMenu.vue';

const avatar = { type: 'preset', id: 'square' } as const;
const player = (playerId: string, nickname: string, status = 'connected'): PublicPlayer => ({
  playerId,
  nickname,
  avatar,
  color: 0,

  shape: 0,
  status: status as PublicPlayer['status'],
  simulated: false,
});
const games = [
  {
    id: 'demo',
    name: { fr: 'Démo', en: 'Demo' },
    players: { min: 1, max: 4 },
    source: 'platform' as const,
  },
  {
    id: 'duel',
    name: { fr: 'Duel', en: 'Duel' },
    players: { min: 2, max: 2 },
    source: 'imported' as const,
  },
];

let wrapper: ReturnType<typeof mount> | undefined;
afterEach(() => wrapper?.unmount());

async function setup(props: Record<string, unknown> = {}, answer: string | null = null) {
  const run = vi.fn(() => Promise.resolve(answer));
  wrapper = mount(HostMenu, {
    attachTo: document.body,
    props: {
      players: [player('p1', 'Zoé'), player('p2', 'Malo'), player('p3', 'Inès', 'disconnected')],
      playerId: 'p1',
      roomState: 'lobby',
      currentGameId: null,
      paused: false,
      devMode: false,
      run,
      loadGames: () => Promise.resolve(games),
      ...props,
    },
  });
  await flushPromises();
  const button = (name: string) => wrapper!.findAll('button').find((b) => b.text() === name);
  return { wrapper, run, button };
}

describe("menu d'hôte", () => {
  it('a un titre qui prend le focus et se ferme avec Échap ou « Fermer »', async () => {
    const { wrapper, button } = await setup();
    expect(document.activeElement).toBe(wrapper.get('h1').element);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await button('Fermer')!.trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(2);
  });

  it('choisit le jeu dans la liste du serveur', async () => {
    const { wrapper, run } = await setup();
    expect(wrapper.text()).toContain('Démo (1 à 4 joueurs)');
    expect(wrapper.text()).toContain('Duel (2 joueurs)');
    expect(wrapper.text()).toContain("Choisis d'abord un jeu.");
    const duel = wrapper.findAll('label').find((label) => label.text().startsWith('Duel'))!;
    await wrapper.get(`#${CSS.escape(duel.attributes('for')!)}`).setValue(true);
    expect(run).toHaveBeenCalledWith('game:select', { gameId: 'duel' });
  });

  it('lance la partie quand un jeu est choisi', async () => {
    const { run, button } = await setup({ currentGameId: 'demo' });
    await button('Lancer la partie')!.trigger('click');
    expect(run).toHaveBeenCalledWith('game:launch', {});
  });

  it('met en pause, puis reprend la partie', async () => {
    const { run, button } = await setup({ roomState: 'in-game', currentGameId: 'demo' });
    expect(button('Lancer la partie')).toBeUndefined();
    await button('Mettre en pause')!.trigger('click');
    expect(run).toHaveBeenLastCalledWith('game:pause', {});
    await wrapper!.setProps({ paused: true });
    await button('Reprendre')!.trigger('click');
    expect(run).toHaveBeenLastCalledWith('game:resume', {});
  });

  it('quitte la partie après confirmation, et sait annuler', async () => {
    const { wrapper, run, button } = await setup({ roomState: 'in-game', currentGameId: 'demo' });
    await button('Quitter la partie')!.trigger('click');
    expect(wrapper.text()).toContain("La partie s'arrête pour tout le monde.");
    expect(document.activeElement?.textContent?.trim()).toBe('Confirmer');
    await button('Annuler')!.trigger('click');
    expect(run).not.toHaveBeenCalled();
    await button('Quitter la partie')!.trigger('click');
    await button('Confirmer')!.trigger('click');
    expect(run).toHaveBeenCalledWith('game:quit', {});
  });

  it('revient au lobby depuis les résultats, sans « Retour au lobby » ailleurs', async () => {
    const { run, button } = await setup({ roomState: 'results', currentGameId: 'demo' });
    await button('Retour au lobby')!.trigger('click');
    expect(run).toHaveBeenCalledWith('game:quit', {});
    await wrapper!.setProps({ roomState: 'lobby' });
    expect(button('Retour au lobby')).toBeUndefined();
  });

  it('rejoue ou change de jeu après les résultats', async () => {
    const { wrapper, run, button } = await setup({ roomState: 'results', currentGameId: 'demo' });
    await button('Rejouer')!.trigger('click');
    expect(run).toHaveBeenLastCalledWith('game:launch', {});
    expect(wrapper.get('legend').text()).toBe('Changer de jeu');
    const duel = wrapper.findAll('label').find((label) => label.text().startsWith('Duel'))!;
    await wrapper.get(`#${CSS.escape(duel.attributes('for')!)}`).setValue(true);
    expect(run).toHaveBeenLastCalledWith('game:select', { gameId: 'duel' });
  });

  it('active le mode développeur', async () => {
    const { wrapper, run } = await setup();
    await wrapper.get('input[type="checkbox"]').setValue(true);
    expect(run).toHaveBeenCalledWith('room:dev-mode', { enabled: true });
  });

  it('exclut un joueur après confirmation', async () => {
    const { wrapper, run, button } = await setup();
    await button('Exclure Malo')!.trigger('click');
    expect(run).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('Malo quitte le salon.');
    expect(document.activeElement?.textContent?.trim()).toBe('Confirmer');
    await button('Confirmer')!.trigger('click');
    await flushPromises();
    expect(run).toHaveBeenCalledWith('room:kick', { playerId: 'p2' });
    expect(wrapper.get('[role="status"]').text()).toBe('Commande envoyée.');
  });

  it("donne le rôle d'hôte après confirmation, et sait annuler", async () => {
    const { wrapper, run, button } = await setup();
    await button("Donner le rôle d'hôte à Malo")!.trigger('click');
    await button('Annuler')!.trigger('click');
    expect(run).not.toHaveBeenCalled();
    await button("Donner le rôle d'hôte à Malo")!.trigger('click');
    expect(wrapper.text()).toContain("Malo devient l'hôte.");
    await button('Confirmer')!.trigger('click');
    expect(run).toHaveBeenCalledWith('room:transfer-host', { playerId: 'p2' });
  });

  it("ne propose pas le rôle d'hôte à un joueur déconnecté, ni la gestion des joueurs en partie", async () => {
    const { button } = await setup();
    expect(button("Donner le rôle d'hôte à Inès")).toBeUndefined();
    expect(button('Exclure Inès')).toBeDefined();
    await wrapper!.setProps({ roomState: 'in-game' });
    expect(button('Exclure Malo')).toBeUndefined();
  });

  it('dit quand il est seul dans le salon', async () => {
    const { wrapper } = await setup({ players: [player('p1', 'Zoé')] });
    expect(wrapper.text()).toContain('Aucun autre joueur dans le salon.');
  });

  it('affiche le refus du serveur comme une alerte', async () => {
    const { wrapper, button } = await setup({ currentGameId: 'demo' }, 'Une partie est en cours.');
    await button('Lancer la partie')!.trigger('click');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe('Une partie est en cours.');
  });

  it('marque un jeu importé comme non vérifié', async () => {
    const { wrapper } = await setup();
    const duel = wrapper.findAll('label').find((label) => label.text().startsWith('Duel'))!;
    expect(duel.text()).toContain('non vérifié');
  });

  it('importe un jeu par le lien de son dépôt, puis relit la liste', async () => {
    const loadGames = vi.fn(() => Promise.resolve(games));
    const { wrapper, run } = await setup({ loadGames });
    await wrapper.get('input[type="url"]').setValue(' https://github.com/org/emoji-arc ');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(run).toHaveBeenCalledWith('game:import', { url: 'https://github.com/org/emoji-arc' });
    expect(loadGames).toHaveBeenCalledTimes(2);
    expect(wrapper.get('[role="status"]').text()).toBe('Jeu importé et choisi.');
  });

  it('charge un jeu local seulement en mode développeur', async () => {
    const { wrapper } = await setup();
    expect(wrapper.text()).not.toContain('Charger le jeu local');
    wrapper.unmount();
    const dev = await setup({ devMode: true });
    const form = dev.wrapper.findAll('form')[1]!;
    await form.trigger('submit');
    await flushPromises();
    expect(dev.run).toHaveBeenCalledWith('game:load-local', { url: 'http://localhost:5175/' });
  });

  it('n’affiche pas l’import pendant une partie', async () => {
    const { wrapper } = await setup({ roomState: 'in-game', currentGameId: 'demo' });
    expect(wrapper.text()).not.toContain('Importer un jeu');
  });

  it('dit quand la liste des jeux manque', async () => {
    const { wrapper } = await setup({ loadGames: () => Promise.resolve(null) });
    expect(wrapper.text()).toContain('Liste des jeux indisponible.');
  });
});
