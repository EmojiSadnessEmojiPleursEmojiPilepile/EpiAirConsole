import { DEFAULT_ACCESSIBILITY_OPTIONS } from '@capslock/protocol';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AccountMenu from './AccountMenu.vue';
import { fetchMe, type PublicAccount } from './auth-client';

const sampleAccount: PublicAccount = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'Zoé',
  email: 'zoe@example.com',
  avatar: { type: 'preset', id: 'default' },
  accessibility: DEFAULT_ACCESSIBILITY_OPTIONS,
  locale: 'fr',
  createdAt: '2026-12-09T12:00:00.000Z',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AccountMenu', () => {
  it('indique le mode invité quand la base de données est indisponible', () => {
    const wrapper = mount(AccountMenu, {
      props: {
        available: false,
        account: null,
        accessibility: DEFAULT_ACCESSIBILITY_OPTIONS,
      },
    });
    expect(wrapper.text()).toContain('temporairement indisponibles');
  });

  it('permet de créer un compte puis émet le compte connecté', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ account: sampleAccount }),
      }),
    );

    const wrapper = mount(AccountMenu, {
      props: {
        available: true,
        account: null,
        accessibility: DEFAULT_ACCESSIBILITY_OPTIONS,
      },
    });

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Créer un compte')!
      .trigger('click');
    await wrapper.get('input[autocomplete="username"]').setValue('Zoé');
    await wrapper.get('input[autocomplete="new-password"]').setValue('mot-de-passe-solide');
    await wrapper.get('input[autocomplete="email"]').setValue('zoe@example.com');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.emitted('update:account')?.[0]).toEqual([sampleAccount]);
    expect(wrapper.text()).toContain('Compte créé');
  });

  it('affiche les erreurs serveur lors de la connexion', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: { message: 'Pseudo ou mot de passe incorrect.' } }),
      }),
    );

    const wrapper = mount(AccountMenu, {
      props: {
        available: true,
        account: null,
        accessibility: DEFAULT_ACCESSIBILITY_OPTIONS,
      },
    });

    await wrapper.get('input[autocomplete="username"]').setValue('Zoé');
    await wrapper.get('input[autocomplete="current-password"]').setValue('mauvais-pass');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toBe('Pseudo ou mot de passe incorrect.');
  });

  it('permet de se déconnecter et de supprimer le compte avec confirmation', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const wrapper = mount(AccountMenu, {
      props: {
        available: true,
        account: sampleAccount,
        accessibility: DEFAULT_ACCESSIBILITY_OPTIONS,
      },
    });

    expect(wrapper.text()).toContain('Connecté en tant que Zoé');
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Se déconnecter')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.emitted('update:account')?.[0]).toEqual([null]);

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Supprimer mon compte')!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Confirmer la suppression')!
      .trigger('click');
    await flushPromises();

    expect(fetchMock).toHaveBeenLastCalledWith('/api/account', {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    expect(wrapper.emitted('update:account')?.[1]).toEqual([null]);
  });

  it('gère les erreurs réseau dans fetchMe sans lever d’exception', async () => {
    const state = await fetchMe(() => Promise.reject(new Error('offline')));
    expect(state).toEqual({ available: false, account: null });
  });
});
