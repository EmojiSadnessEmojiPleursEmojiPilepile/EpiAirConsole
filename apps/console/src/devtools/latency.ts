import { shallowRef } from 'vue';

// Latence du mode développeur (CONTROLLERS_AND_SDK.md, section 12.3).
export const LATENCY_SAMPLES = 10;
// Un appui sans remise au jeu après ce délai est oublié (entrée refusée par le serveur).
export const PRESS_MAX_AGE_MS = 5000;
const PRESSES_MAX = 50;

export type LatencyMethod = 'exact' | 'estimated';

export interface PlayerLatency {
  ms: number;
  method: LatencyMethod;
}

interface Press {
  c: string;
  k: string;
  time: number;
}

// Téléphone : demi-aller-retour de la manette + traitement serveur + demi-aller-retour de la console.
export function estimateLatency(rtt: number, serverMs: number, consoleRtt: number): number {
  return rtt / 2 + serverMs + consoleRtt / 2;
}

export function formatLatency(ms: number): string {
  return ms < 1 ? '< 1 ms' : `${Math.round(ms)} ms`;
}

export function useLatency(now: () => number = Date.now) {
  const latencies = shallowRef<Record<string, PlayerLatency>>({});
  const samples = new Map<string, { method: LatencyMethod; values: number[] }>();
  const presses = new Map<string, Press[]>();

  function add(playerId: string, ms: number, method: LatencyMethod): void {
    const current = samples.get(playerId);
    // Une mesure exacte remplace l'estimation et n'est plus remplacée par elle.
    if (current?.method === 'exact' && method === 'estimated') return;
    const values = current?.method === method ? current.values : [];
    values.push(ms);
    if (values.length > LATENCY_SAMPLES) values.shift();
    samples.set(playerId, { method, values });
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    latencies.value = { ...latencies.value, [playerId]: { ms: average, method } };
  }

  // Une manette simulée signale l'appui avec l'heure de la même horloge que la console.
  function pressed(playerId: string, c: string, k: string, time: number): void {
    const recent = (presses.get(playerId) ?? []).filter(
      (press) => now() - press.time <= PRESS_MAX_AGE_MS,
    );
    recent.push({ c, k, time });
    presses.set(playerId, recent.slice(-PRESSES_MAX));
  }

  // Remise de player:input au jeu : la plus ancienne pression identique fournit la mesure.
  function delivered(playerId: string, c: string, k: string): void {
    const pending = presses.get(playerId);
    const index = pending?.findIndex((press) => press.c === c && press.k === k) ?? -1;
    if (!pending || index < 0) return;
    const [press] = pending.splice(index, 1);
    add(playerId, Math.max(0, now() - press!.time), 'exact');
  }

  function estimated(playerId: string, rtt: number, serverMs: number, consoleRtt: number): void {
    add(playerId, estimateLatency(rtt, serverMs, consoleRtt), 'estimated');
  }

  function forget(playerId: string): void {
    samples.delete(playerId);
    presses.delete(playerId);
    latencies.value = Object.fromEntries(
      Object.entries(latencies.value).filter(([id]) => id !== playerId),
    );
  }

  return { latencies, pressed, delivered, estimated, forget };
}
