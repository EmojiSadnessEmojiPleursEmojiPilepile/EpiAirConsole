// Garde l'écran allumé pendant le salon. Le navigateur rend le verrou quand la page passe
// en arrière-plan : il faut le redemander au retour (visibilitychange).
export interface WakeLockApi {
  request(type: 'screen'): Promise<{
    release(): Promise<void>;
    addEventListener(type: 'release', listener: () => void): void;
  }>;
}

export function createWakeLock(api: WakeLockApi | undefined, isVisible: () => boolean) {
  let sentinel: Awaited<ReturnType<WakeLockApi['request']>> | null = null;
  let wanted = false;
  let pending = false;

  async function acquire(): Promise<void> {
    wanted = true;
    if (!api || sentinel || pending || !isVisible()) return;
    pending = true;
    try {
      const lock = await api.request('screen');
      lock.addEventListener('release', () => {
        if (sentinel === lock) sentinel = null;
      });
      sentinel = lock;
      if (!wanted) await release();
    } catch {
      // Refusé (batterie faible, navigateur) : la manette marche sans.
    } finally {
      pending = false;
    }
  }

  async function release(): Promise<void> {
    wanted = false;
    const lock = sentinel;
    sentinel = null;
    await lock?.release().catch(() => undefined);
  }

  return {
    acquire,
    release,
    // Au retour au premier plan.
    resume: () => (wanted ? acquire() : Promise.resolve()),
    held: () => sentinel !== null,
  };
}
