import { DEFAULT_ACCESSIBILITY_OPTIONS } from '@capslock/protocol';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESSIBILITY_STORAGE_KEY } from './accessibility/accessibility-options';
import { FakeSocket } from './session/fake-socket';

const sockets: FakeSocket[] = [];
vi.mock('socket.io-client', () => ({
  io: () => {
    const socket = new FakeSocket();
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

afterEach(() => wrapper?.unmount());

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

  it('connecte la socket au démarrage et la coupe à la fermeture', () => {
    wrapper = mount(App);
    const socket = sockets.at(-1)!;
    expect(socket.connected).toBe(true);
    wrapper.unmount();
    wrapper = undefined;
    expect(socket.connected).toBe(false);
  });
});
