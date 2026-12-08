import { describe, expect, it } from 'vitest';
import {
  TILT_MAX_DEGREES,
  normalizeTilt,
  requestTiltPermission,
  screenTilt,
  tiltSupport,
} from './tilt';

const withEvent = (event: unknown) =>
  ({ DeviceOrientationEvent: event }) as unknown as Window & typeof globalThis;

describe('inclinaison', () => {
  it("garde la gauche du joueur quand l'écran tourne", () => {
    expect(screenTilt(10, 20, 0)).toEqual([10, 20]);
    expect(screenTilt(10, 20, 90)).toEqual([-20, 10]);
    expect(screenTilt(10, 20, 180)).toEqual([-10, -20]);
    expect(screenTilt(10, 20, 270)).toEqual([20, -10]);
    expect(screenTilt(10, 20, -90)).toEqual([20, -10]);
  });

  it('mesure l’écart à la position de départ, borné à ±1', () => {
    expect(normalizeTilt([40, -10], [40, 0])).toEqual([0, -10 / TILT_MAX_DEGREES]);
    expect(normalizeTilt([140, -90], [40, 0])).toEqual([1, -1]);
  });

  it('sait si le capteur existe et s’il demande une autorisation', () => {
    expect(tiltSupport(withEvent(undefined))).toBe('none');
    expect(tiltSupport(withEvent(class {}))).toBe('ready');
    expect(tiltSupport(withEvent({ requestPermission: () => Promise.resolve('granted') }))).toBe(
      'permission',
    );
  });

  it('demande l’autorisation sur iOS', async () => {
    const ask = (answer: () => Promise<string>) =>
      requestTiltPermission(withEvent({ requestPermission: answer }));
    expect(await ask(() => Promise.resolve('granted'))).toBe(true);
    expect(await ask(() => Promise.resolve('denied'))).toBe(false);
    expect(await ask(() => Promise.reject(new Error('pas de geste')))).toBe(false);
    expect(await requestTiltPermission(withEvent(undefined))).toBe(false);
  });
});
