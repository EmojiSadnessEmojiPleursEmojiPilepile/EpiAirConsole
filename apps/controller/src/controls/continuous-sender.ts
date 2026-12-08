// Envoi des valeurs continues (joystick, zone tactile, inclinaison) : protocole temps réel, section 6.
export const MAX_SENDS_PER_SECOND = 30;
export const JOYSTICK_THRESHOLD = 0.05;

export type Vector = [number, number];

export interface ContinuousSender {
  update(value: Vector): void;
  // Envoie tout de suite la valeur en attente (fin du geste).
  flush(): void;
  // Oublie la valeur en attente et repart de `rest`.
  reset(rest?: Vector | null): void;
}

const round = (value: number): number => Math.round(value * 100) / 100;

export function createContinuousSender(
  send: (value: Vector) => void,
  { threshold = 0, now = () => performance.now() }: { threshold?: number; now?: () => number } = {},
): ContinuousSender {
  const intervalMs = 1000 / MAX_SENDS_PER_SECOND;
  let last: Vector | null = null;
  let lastSentAt = -Infinity;
  let pending: Vector | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function emit(value: Vector): void {
    clearTimeout(timer);
    timer = undefined;
    pending = null;
    last = value;
    lastSentAt = now();
    send(value);
  }

  function changed(value: Vector): boolean {
    if (last === null) return true;
    return Math.max(Math.abs(value[0] - last[0]), Math.abs(value[1] - last[1])) > threshold;
  }

  return {
    update(raw) {
      const value: Vector = [round(raw[0]), round(raw[1])];
      if (!changed(value)) {
        pending = null;
        return;
      }
      const waitMs = lastSentAt + intervalMs - now();
      if (waitMs <= 0) return emit(value);
      pending = value;
      timer ??= setTimeout(() => {
        timer = undefined;
        if (pending) emit(pending);
      }, waitMs);
    },
    flush() {
      if (pending) emit(pending);
    },
    reset(rest = null) {
      clearTimeout(timer);
      timer = undefined;
      pending = null;
      last = rest;
    },
  };
}
