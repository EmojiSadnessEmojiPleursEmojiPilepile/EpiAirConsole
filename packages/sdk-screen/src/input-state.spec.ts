import { beforeEach, describe, expect, it } from 'vitest';
import { InputState } from './input-state.ts';

let input: InputState;

beforeEach(() => {
  input = new InputState();
});

describe('bouton', () => {
  it('applique les événements seulement à update()', () => {
    input.push('p1', { c: 'jump', k: 'down' });
    expect(input.get('p1').button('jump').held).toBe(false);
    input.update();
    expect(input.get('p1').button('jump')).toEqual({ held: true, pressed: true, released: false });
  });

  it('garde pressed et released jusqu’au update() suivant', () => {
    input.push('p1', { c: 'jump', k: 'down' });
    input.update();
    input.update();
    expect(input.get('p1').button('jump')).toEqual({ held: true, pressed: false, released: false });
    input.push('p1', { c: 'jump', k: 'up' });
    input.update();
    expect(input.get('p1').button('jump')).toEqual({ held: false, pressed: false, released: true });
  });

  it('ne perd pas un appui et un relâchement dans la même image', () => {
    input.push('p1', { c: 'jump', k: 'down' });
    input.push('p1', { c: 'jump', k: 'up' });
    input.update();
    expect(input.get('p1').button('jump')).toEqual({ held: false, pressed: true, released: true });
  });
});

describe('croix, joystick, zone tactile et inclinaison', () => {
  it('donne la direction tenue de la croix', () => {
    input.push('p1', { c: 'move', k: 'down', d: 'left' });
    input.update();
    const dpad = input.get('p1').dpad('move');
    expect(dpad).toMatchObject({ left: true, right: false, up: false, down: false });
    expect(dpad.pressed.left).toBe(true);
    input.push('p1', { c: 'move', k: 'up', d: 'left' });
    input.update();
    expect(input.get('p1').dpad('move')).toMatchObject({ left: false, released: { left: true } });
  });

  it('remet le joystick au repos après release', () => {
    input.push('p1', { c: 'aim', k: 'move', d: [0.5, -1] });
    input.update();
    expect(input.get('p1').joystick('aim')).toEqual({ x: 0.5, y: -1 });
    input.push('p1', { c: 'aim', k: 'release' });
    input.update();
    expect(input.get('p1').joystick('aim')).toEqual({ x: 0, y: 0 });
  });

  it('suit le doigt sur la zone tactile et garde le glissement une image', () => {
    const pad = () => input.get('p1').touchpad('pad');
    input.push('p1', { c: 'pad', k: 'start', d: [0.1, 0.2] });
    input.push('p1', { c: 'pad', k: 'move', d: [0.3, 0.4] });
    input.update();
    expect(pad()).toEqual({ active: true, x: 0.3, y: 0.4, swipe: null });
    input.push('p1', { c: 'pad', k: 'end' });
    input.push('p1', { c: 'pad', k: 'swipe', d: 'up' });
    input.update();
    expect(pad()).toEqual({ active: false, x: 0.3, y: 0.4, swipe: 'up' });
    input.update();
    expect(pad().swipe).toBeNull();
  });

  it('donne l’inclinaison', () => {
    input.push('p1', { c: 'steer', k: 'move', d: [0.2, -0.4] });
    input.update();
    expect(input.get('p1').tilt('steer')).toEqual({ beta: 0.2, gamma: -0.4 });
  });

  it('donne un état au repos pour un composant ou un joueur inconnu', () => {
    input.push('p1', { c: 'sketch', k: 'submit', d: 'un chat' });
    input.push('p1', { c: 'pad', k: 'end' });
    input.update();
    const view = input.get('inconnu');
    expect(view.button('x')).toEqual({ held: false, pressed: false, released: false });
    expect(view.joystick('x')).toEqual({ x: 0, y: 0 });
    expect(view.touchpad('x')).toEqual({ active: false, x: 0, y: 0, swipe: null });
    expect(view.tilt('x')).toEqual({ beta: 0, gamma: 0 });
    expect(input.get('p1').touchpad('pad').active).toBe(false);
  });
});

describe('remise à zéro', () => {
  it('reset efface l’état et les événements en attente du joueur', () => {
    input.push('p1', { c: 'jump', k: 'down' });
    input.push('p2', { c: 'jump', k: 'down' });
    input.update();
    input.push('p1', { c: 'aim', k: 'move', d: [1, 1] });
    input.reset('p1');
    input.update();
    expect(input.get('p1').button('jump').held).toBe(false);
    expect(input.get('p1').joystick('aim')).toEqual({ x: 0, y: 0 });
    expect(input.get('p2').button('jump').held).toBe(true);
  });

  it('garde l’état à zéro pendant la pause', () => {
    input.push('p1', { c: 'jump', k: 'down' });
    input.update();
    input.setPaused(true);
    input.push('p1', { c: 'aim', k: 'move', d: [1, 1] });
    input.update();
    expect(input.get('p1').button('jump').held).toBe(false);
    expect(input.get('p1').joystick('aim')).toEqual({ x: 0, y: 0 });
    input.setPaused(false);
    input.push('p1', { c: 'jump', k: 'down' });
    input.update();
    expect(input.get('p1').button('jump').held).toBe(true);
  });
});
