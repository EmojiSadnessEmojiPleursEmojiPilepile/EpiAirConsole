import { PLAYER_COLOR_COUNT, PLAYER_SHAPE_COUNT, type PublicPlayer } from '@capslock/protocol';
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ProfilePicker from './ProfilePicker.vue';

const avatar = { type: 'preset', id: 'square' } as const;
const player = (playerId: string, color: number, shape: number): PublicPlayer => ({
  playerId,
  nickname: playerId,
  avatar,
  color,
  shape,
  status: 'connected',
  simulated: false,
});
const me = player('p1', 0, 0);
const other = player('p2', 1, 6);

function setup(answer: string | null = null) {
  const send = vi.fn<(profile: { color?: number; shape?: number }) => Promise<string | null>>(() =>
    Promise.resolve(answer),
  );
  const wrapper = mount(ProfilePicker, { props: { me, players: [me, other], send } });
  const radio = (group: 'shape' | 'color', index: number) =>
    wrapper.findAll(`input[name$="-${group}"]`)[index]!;
  return { wrapper, send, radio };
}

describe('choix de la couleur et de l’avatar', () => {
  it('s’ouvre et se ferme avec un bouton qui dit son état', async () => {
    const { wrapper } = setup();
    const button = wrapper.get('button');
    expect(button.attributes('aria-expanded')).toBe('false');
    await button.trigger('click');
    expect(button.attributes('aria-expanded')).toBe('true');
    expect(button.text()).toBe('Fermer');
  });

  it('propose chaque forme et chaque couleur, avec un nom lisible', () => {
    const { wrapper } = setup();
    expect(wrapper.findAll('input[name$="-shape"]')).toHaveLength(PLAYER_SHAPE_COUNT);
    expect(wrapper.findAll('input[name$="-color"]')).toHaveLength(PLAYER_COLOR_COUNT);
    expect(wrapper.text()).toContain('étoile');
    expect(wrapper.text()).toContain('rouge');
  });

  it('coche le choix actuel et grise les choix des autres joueurs', () => {
    const { radio } = setup();
    expect((radio('shape', 0).element as HTMLInputElement).checked).toBe(true);
    expect(radio('shape', 6).attributes('disabled')).toBeDefined();
    expect(radio('color', 1).attributes('disabled')).toBeDefined();
    expect(radio('shape', 6).element.closest('label')!.textContent).toContain('(pris)');
  });

  it('envoie la nouvelle forme ou la nouvelle couleur', async () => {
    const { radio, send } = setup();
    await radio('shape', 3).setValue(true);
    await radio('color', 4).setValue(true);
    expect(send.mock.calls).toEqual([[{ shape: 3 }], [{ color: 4 }]]);
  });

  it('affiche le refus du serveur', async () => {
    const { wrapper, radio } = setup('Cette couleur est déjà prise.');
    await radio('color', 4).setValue(true);
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe('Cette couleur est déjà prise.');
  });
});
