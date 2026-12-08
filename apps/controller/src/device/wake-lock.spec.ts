import { describe, expect, it, vi } from 'vitest';
import { createWakeLock, type WakeLockApi } from './wake-lock';

function fakeApi() {
  const locks: { release: ReturnType<typeof vi.fn>; fire: () => void }[] = [];
  const api: WakeLockApi = {
    request: vi.fn(async () => {
      let onRelease = () => {};
      const lock = {
        release: vi.fn(async () => onRelease()),
        addEventListener: (_type: 'release', listener: () => void) => {
          onRelease = listener;
        },
        fire: () => onRelease(),
      };
      locks.push(lock);
      return lock;
    }),
  };
  return { api, locks };
}

describe("verrou d'écran allumé", () => {
  it('demande le verrou une seule fois, puis le rend', async () => {
    const { api, locks } = fakeApi();
    const wakeLock = createWakeLock(api, () => true);
    await Promise.all([wakeLock.acquire(), wakeLock.acquire()]);
    expect(api.request).toHaveBeenCalledTimes(1);
    expect(wakeLock.held()).toBe(true);
    await wakeLock.release();
    expect(locks[0]!.release).toHaveBeenCalled();
    expect(wakeLock.held()).toBe(false);
  });

  it('le redemande au retour au premier plan, si le salon le veut encore', async () => {
    const { api, locks } = fakeApi();
    let visible = true;
    const wakeLock = createWakeLock(api, () => visible);
    await wakeLock.acquire();
    visible = false;
    locks[0]!.fire();
    expect(wakeLock.held()).toBe(false);
    await wakeLock.resume();
    expect(api.request).toHaveBeenCalledTimes(1);
    visible = true;
    await wakeLock.resume();
    expect(api.request).toHaveBeenCalledTimes(2);
    await wakeLock.release();
    await wakeLock.resume();
    expect(api.request).toHaveBeenCalledTimes(2);
  });

  it('rend un verrou arrivé après la sortie du salon', async () => {
    const { api, locks } = fakeApi();
    const wakeLock = createWakeLock(api, () => true);
    const pending = wakeLock.acquire();
    await wakeLock.release();
    await pending;
    expect(locks[0]!.release).toHaveBeenCalled();
    expect(wakeLock.held()).toBe(false);
  });

  it('marche sans verrou quand le navigateur refuse ou ne le connaît pas', async () => {
    const refused = createWakeLock({ request: () => Promise.reject(new Error('non')) }, () => true);
    await refused.acquire();
    expect(refused.held()).toBe(false);
    const absent = createWakeLock(undefined, () => true);
    await absent.acquire();
    await absent.release();
    expect(absent.held()).toBe(false);
  });
});
