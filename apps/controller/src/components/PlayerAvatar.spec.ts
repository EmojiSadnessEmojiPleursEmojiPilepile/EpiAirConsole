import { PLAYER_SHAPE_COUNT } from '@capslock/protocol';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PlayerAvatar from './PlayerAvatar.vue';

describe('avatar', () => {
  it('dessine la forme au contour Os et au centre de la couleur du joueur', () => {
    const group = mount(PlayerAvatar, { props: { color: 3, shape: 0 } }).get('g');
    expect(group.attributes('fill')).toBe('var(--color-poison-violet)');
    expect(group.attributes('stroke')).toBe('var(--color-bone)');
    expect(group.find('rect').exists()).toBe(true);
  });

  it('dessine une forme différente pour chaque index', () => {
    const drawings = Array.from({ length: PLAYER_SHAPE_COUNT }, (_, shape) =>
      mount(PlayerAvatar, { props: { color: 0, shape } })
        .get('g')
        .html(),
    );
    expect(new Set(drawings).size).toBe(PLAYER_SHAPE_COUNT);
  });
});
