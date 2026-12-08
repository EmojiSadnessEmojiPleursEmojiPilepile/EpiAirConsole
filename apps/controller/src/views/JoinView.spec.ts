import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import JoinView from './JoinView.vue';

function setup(
  props: Partial<{ code: string; error: string; notice: string; busy: boolean }> = {},
) {
  return mount(JoinView, { props: { code: '', error: '', notice: '', busy: false, ...props } });
}

describe('écran pour rejoindre', () => {
  it('préremplit le code du QR code, en deux groupes de 4 chiffres', () => {
    const input = setup({ code: '12345678' }).get('#room-code');
    expect((input.element as HTMLInputElement).value).toBe('1234 5678');
    expect(input.attributes('inputmode')).toBe('numeric');
  });

  it('envoie le code et le pseudo saisis', async () => {
    const wrapper = setup();
    await wrapper.get('#room-code').setValue('87654321');
    await wrapper.get('#nickname').setValue('Zoé');
    await wrapper.get('form').trigger('submit');
    expect(wrapper.emitted('submit')).toEqual([['87654321', 'Zoé']]);
  });

  it("annonce l'erreur et le message du salon", () => {
    const wrapper = setup({ error: 'Code faux.', notice: 'Le salon est fermé.' });
    expect(wrapper.get('[role="alert"]').text()).toBe('Code faux.');
    expect(wrapper.get('[role="status"]').text()).toBe('Le salon est fermé.');
  });

  it('bloque le bouton pendant la connexion', () => {
    const button = setup({ busy: true }).get('button');
    expect(button.attributes('disabled')).toBeDefined();
    expect(button.text()).toBe('Connexion…');
  });
});
