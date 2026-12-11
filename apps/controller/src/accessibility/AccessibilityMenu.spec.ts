import { DEFAULT_ACCESSIBILITY_OPTIONS, type AccessibilityOptions } from '@capslock/protocol';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import AccessibilityMenu from './AccessibilityMenu.vue';

let wrapper: ReturnType<typeof setup> | undefined;

function setup(
  options: AccessibilityOptions = DEFAULT_ACCESSIBILITY_OPTIONS,
  devMode: boolean | null = null,
) {
  return mount(AccessibilityMenu, { props: { options, devMode }, attachTo: document.body });
}

afterEach(() => wrapper?.unmount());

function control(name: string) {
  const label = wrapper!.findAll('label').find((item) => item.text() === name);
  if (!label) throw new Error(`Option absente : ${name}`);
  const input = wrapper!.get(`#${CSS.escape(label.attributes('for')!)}`);
  return input;
}

function changes() {
  return (wrapper!.emitted('change') ?? []).map(([options]) => options);
}

describe("menu des options d'accessibilité", () => {
  it('met le focus sur son titre à l’ouverture', () => {
    wrapper = setup();
    expect(document.activeElement?.textContent).toBe("Options d'accessibilité");
  });

  it('choisit un mode daltonien', async () => {
    wrapper = setup();
    await control('Deutéranopie').setValue(true);
    expect(changes()).toEqual([
      { ...DEFAULT_ACCESSIBILITY_OPTIONS, colorblindMode: 'deuteranopia' },
    ]);
  });

  it('choisit la taille du texte', async () => {
    wrapper = setup();
    await control('Très grande').setValue(true);
    expect(changes()).toEqual([{ ...DEFAULT_ACCESSIBILITY_OPTIONS, textSize: 'x-large' }]);
  });

  it.each([
    ['Mode lent', 'slowMode'],
    ['Sous-titres des sons', 'soundCaptions'],
    ['Sans clignotement', 'noFlashing'],
    ['Sans vibration', 'noVibration'],
    ['Boutons à la place des gestes', 'gestureButtons'],
  ] as const)('active « %s »', async (name, key) => {
    wrapper = setup();
    const checkbox = control(name);
    expect(checkbox.attributes('type')).toBe('checkbox');
    await checkbox.setValue(true);
    expect(changes()).toEqual([{ ...DEFAULT_ACCESSIBILITY_OPTIONS, [key]: true }]);
  });

  it('montre les options actuelles', () => {
    wrapper = setup({ ...DEFAULT_ACCESSIBILITY_OPTIONS, textSize: 'large', noVibration: true });
    expect((control('Grande').element as HTMLInputElement).checked).toBe(true);
    expect((control('Sans vibration').element as HTMLInputElement).checked).toBe(true);
    expect((control('Mode lent').element as HTMLInputElement).checked).toBe(false);
  });

  it("montre le mode développeur à l'hôte seulement", async () => {
    wrapper = setup();
    expect(wrapper.text()).not.toContain('Mode développeur');
    wrapper.unmount();
    wrapper = setup(DEFAULT_ACCESSIBILITY_OPTIONS, false);
    await control('Mode développeur').setValue(true);
    expect(wrapper.emitted('dev-mode')).toEqual([[true]]);
  });

  it('se ferme avec le bouton ou la touche Échap', async () => {
    wrapper = setup();
    await wrapper.get('button').trigger('click');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    expect(wrapper.emitted('close')).toHaveLength(2);
  });
});
