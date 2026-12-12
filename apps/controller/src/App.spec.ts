import { DEFAULT_ACCESSIBILITY_OPTIONS } from '@capslock/protocol';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESSIBILITY_STORAGE_KEY } from './accessibility/accessibility-options';
import { FakeSocket } from './session/fake-socket';
import { writeSession } from './session/session-storage';

const sockets: FakeSocket[] = [];
vi.mock('socket.io-client', () => ({
  io: () => {
    const socket = new FakeSocket();
    socket.answer = () => ({
      ok: true,
      data: { playerId: 'p1', sessionToken: 'token-1', isHost: true },
    });
    sockets.push(socket);
    return socket;
  },
}));

const { default: App } = await import('./App.vue');

let wrapper: ReturnType<typeof mount> | undefined;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

describe('application manette', () => {
  it("ouvre le menu d'accessibilité, puis rend le focus au bouton", async () => {
    wrapper = mount(App, { attachTo: document.body });
    const opener = wrapper.get('button[aria-label="Options d\'accessibilité"]');
    expect(opener.attributes('aria-expanded')).toBe('false');

    await opener.trigger('click');
    expect(opener.attributes('aria-expanded')).toBe('true');
    expect(wrapper.text()).toContain('Taille du texte');

    const close = wrapper.findAll('button').find((button) => button.text() === 'Fermer')!;
    await close.trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(opener.element);
    expect(wrapper.text()).toContain('Rejoindre un salon');
  });

  it('applique et garde les options choisies dans le menu', async () => {
    wrapper = mount(App, { attachTo: document.body });
    await wrapper.get('button[aria-label="Options d\'accessibilité"]').trigger('click');
    const large = wrapper.findAll('label').find((label) => label.text() === 'Grande')!;
    await wrapper.get(`#${CSS.escape(large.attributes('for')!)}`).setValue(true);

    expect(document.documentElement.dataset.textSize).toBe('large');
    expect(JSON.parse(localStorage.getItem(ACCESSIBILITY_STORAGE_KEY)!)).toEqual({
      ...DEFAULT_ACCESSIBILITY_OPTIONS,
      textSize: 'large',
    });
  });

  it('remplace la vibration par un retour visuel quand le téléphone ne vibre pas', async () => {
    vi.useFakeTimers();
    writeSession(sessionStorage, { code: '12345678', sessionToken: 'token-1' });
    wrapper = mount(App);
    await flushPromises();
    sockets.at(-1)!.receive('controller:haptics', { pattern: [100] });
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.get('.app').classes()).toContain('haptics-on');
    await vi.advanceTimersByTimeAsync(100);
    expect(wrapper.get('.app').classes()).not.toContain('haptics-on');
  });

  it("montre le menu d'hôte à l'hôte seulement, et le ferme quand il perd le rôle", async () => {
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false } as Response));
    writeSession(sessionStorage, { code: '12345678', sessionToken: 'token-1' });
    wrapper = mount(App, { attachTo: document.body });
    await flushPromises();
    const socket = sockets.at(-1)!;
    const opener = () => wrapper!.find(`button[aria-label="Menu d'hôte"]`);
    expect(opener().exists()).toBe(true);

    await opener().trigger('click');
    await flushPromises();
    expect(opener().attributes('aria-expanded')).toBe('true');
    expect(wrapper.text()).toContain('Liste des jeux indisponible.');

    socket.receive('room:host-changed', { hostPlayerId: 'p2' });
    await flushPromises();
    expect(opener().exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Menu d'hôte");
    expect(document.activeElement).toBe(
      wrapper.get(`button[aria-label="Options d'accessibilité"]`).element,
    );
    vi.unstubAllGlobals();
  });

  it("ferme le menu d'hôte et rend le focus à son bouton", async () => {
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false } as Response));
    writeSession(sessionStorage, { code: '12345678', sessionToken: 'token-1' });
    wrapper = mount(App, { attachTo: document.body });
    await flushPromises();
    const opener = wrapper.get(`button[aria-label="Menu d'hôte"]`);
    await opener.trigger('click');
    await opener.trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(opener.element);
    vi.unstubAllGlobals();
  });

  it('connecte la socket au démarrage et la coupe à la fermeture', () => {
    wrapper = mount(App);
    const socket = sockets.at(-1)!;
    expect(socket.connected).toBe(true);
    wrapper.unmount();
    wrapper = undefined;
    expect(socket.connected).toBe(false);
  });

  it('ne défile pas en jeu, mais défile toujours dans le salon (PF-CTL-09)', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: false } as Response));
    writeSession(sessionStorage, { code: '12345678', sessionToken: 'token-1' });
    wrapper = mount(App);
    await flushPromises();
    const socket = sockets.at(-1)!;
    const room = (state: 'lobby' | 'in-game') => ({
      players: [],
      hostPlayerId: 'p1',
      state,
      currentGameId: null,
      proposals: [],
      paused: false,
      devMode: false,
    });
    const content = () => wrapper!.get('.app-content:not(main)');
    socket.receive('room:state', room('lobby'));
    await flushPromises();
    expect(content().classes()).not.toContain('playing');

    socket.receive('room:state', room('in-game'));
    socket.receive('controller:layout', {
      layout: {
        id: 'main',
        portrait: { columns: 1, rows: 1, positions: { jump: { x: 0, y: 0, w: 1, h: 1 } } },
        components: [{ id: 'jump', kind: 'button', label: { fr: 'Sauter', en: 'Jump' } }],
      },
    });
    await flushPromises();
    expect(content().classes()).toContain('playing');
    expect(wrapper.find('.controller-layout').exists()).toBe(true);
    vi.unstubAllGlobals();
  });
});
