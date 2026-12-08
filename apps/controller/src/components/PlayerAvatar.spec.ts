import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PlayerAvatar from './PlayerAvatar.vue';

describe('avatar', () => {
  it('dessine un carré au contour Os et au centre de la couleur du joueur', () => {
    const rect = mount(PlayerAvatar, { props: { color: 3 } }).get('rect');
    expect(rect.attributes('fill')).toBe('var(--color-poison-violet)');
    expect(rect.attributes('stroke')).toBe('var(--color-bone)');
  });
});
