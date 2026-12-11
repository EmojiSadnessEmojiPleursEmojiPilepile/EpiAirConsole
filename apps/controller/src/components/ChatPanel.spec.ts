import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ChatPanel from './ChatPanel.vue';

const entry = {
  messageId: 'm1',
  playerId: 'p1',
  nickname: 'Zoé',
  color: 2,
  shape: 3,
  text: 'Salut tout le monde',
};

function setup(answer: string | null = null, entries = [entry]) {
  const send = vi.fn<(text: string) => Promise<string | null>>(() => Promise.resolve(answer));
  const wrapper = mount(ChatPanel, { props: { entries, send } });
  return { wrapper, send };
}

describe('chat de la manette', () => {
  it('affiche chaque message avec le pseudo et l’avatar', () => {
    const { wrapper } = setup();
    const item = wrapper.get('[role="log"] li');
    expect(item.text()).toContain('Zoé');
    expect(item.text()).toContain('Salut tout le monde');
    expect(item.get('img').attributes('alt')).toBe('');
  });

  it('dit quand il n’y a aucun message', () => {
    expect(setup(null, []).wrapper.text()).toContain('Aucun message');
  });

  it('envoie le texte sans espaces autour, puis vide le champ', async () => {
    const { wrapper, send } = setup();
    await wrapper.get('input').setValue('  Coucou  ');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(send).toHaveBeenCalledWith('Coucou');
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('');
  });

  it('garde le texte et affiche l’erreur si le serveur refuse', async () => {
    const { wrapper } = setup('Trop de messages.');
    await wrapper.get('input').setValue('Coucou');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe('Trop de messages.');
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('Coucou');
  });

  it('n’envoie pas un message vide', async () => {
    const { wrapper, send } = setup();
    await wrapper.get('input').setValue('   ');
    await wrapper.get('form').trigger('submit');
    expect(send).not.toHaveBeenCalled();
    expect(wrapper.get('button').attributes('disabled')).toBeDefined();
  });

  it('a un champ avec un nom accessible', () => {
    const { wrapper } = setup();
    const input = wrapper.get('input');
    expect(wrapper.get(`label[for="${input.attributes('id')}"]`).text()).toBe('Ton message');
  });
});
