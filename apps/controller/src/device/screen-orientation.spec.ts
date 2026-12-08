import { describe, expect, it, vi } from 'vitest';
import {
  isTouchDevice,
  lockOrientation,
  orientationMatches,
  requestFullscreen,
} from './screen-orientation';

const media = (matches: (query: string) => boolean) =>
  ({ matchMedia: (query: string) => ({ matches: matches(query) }) }) as unknown as Window;

describe('plein écran et orientation', () => {
  it('reconnaît un écran tactile', () => {
    expect(isTouchDevice(media((query) => query === '(pointer: coarse)'))).toBe(true);
    expect(isTouchDevice(media(() => false))).toBe(false);
    expect(isTouchDevice({} as Window)).toBe(false);
  });

  it('demande le plein écran une seule fois et ignore un refus', async () => {
    const request = vi.fn(() => Promise.reject(new Error('refus')));
    const doc = { fullscreenElement: null, documentElement: { requestFullscreen: request } };
    requestFullscreen(doc as unknown as Document);
    await Promise.resolve();
    expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' });
    requestFullscreen({ ...doc, fullscreenElement: {} } as unknown as Document);
    requestFullscreen({ documentElement: {} } as unknown as Document);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("dit si le navigateur a verrouillé l'orientation", async () => {
    expect(await lockOrientation('landscape', { lock: () => Promise.resolve() })).toBe(true);
    expect(
      await lockOrientation('landscape', { lock: () => Promise.reject(new Error('iOS')) }),
    ).toBe(false);
    expect(await lockOrientation('portrait', {})).toBe(false);
    expect(await lockOrientation('portrait', undefined)).toBe(false);
  });

  it("compare l'orientation de l'écran à celle de la manette", () => {
    const portrait = media((query) => query === '(orientation: portrait)');
    expect(orientationMatches('portrait', portrait)).toBe(true);
    expect(orientationMatches('landscape', portrait)).toBe(false);
    expect(orientationMatches('landscape', {} as Window)).toBe(true);
  });
});
