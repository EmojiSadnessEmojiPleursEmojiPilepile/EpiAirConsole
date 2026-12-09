import { PLAYER_SHAPE_COUNT } from '@capslock/protocol';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PlayerAvatar from './PlayerAvatar.vue';

describe('avatar', () => {
  it('montre le rendu de la forme et de la couleur du joueur', () => {
    const image = mount(PlayerAvatar, { props: { color: 4, shape: 6 } }).get('img');
    expect(image.attributes('alt')).toBe('');
    expect(image.attributes('srcset')).toContain('/assets/bank/avatar/star-blue@1x.webp 1x');
    expect(image.attributes('srcset')).toContain('/assets/bank/avatar/star-blue@3x.webp 3x');
  });

  it('a un rendu différent pour chaque forme', () => {
    const images = Array.from({ length: PLAYER_SHAPE_COUNT }, (_, shape) =>
      mount(PlayerAvatar, { props: { color: 0, shape } })
        .get('img')
        .attributes('srcset'),
    );
    expect(new Set(images).size).toBe(PLAYER_SHAPE_COUNT);
  });
});
