const MINUTE_MS = 60_000;

export const ROOM_CREATE_LIMIT = 5;
export const ROOM_JOIN_FAILURE_LIMIT = 10;
// Chat du salon : messages par joueur sur une fenêtre de 10 secondes.
export const CHAT_LIMIT = 5;
export const CHAT_WINDOW_MS = 10_000;

// Compte les événements d'une clé (adresse IP) sur une fenêtre glissante.
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs = MINUTE_MS) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  isBlocked(key: string): boolean {
    return this.recent(key).length >= this.limit;
  }

  hit(key: string): void {
    const recent = this.recent(key);
    recent.push(Date.now());
    this.hits.set(key, recent);
  }

  private recent(key: string): number[] {
    const since = Date.now() - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((time) => time > since);
    if (recent.length === 0) this.hits.delete(key);
    return recent;
  }
}

export interface FloodLimits {
  perSecond: number;
  burst: number;
  cutoffMs: number;
}

export const DEFAULT_FLOOD_LIMITS: FloodLimits = { perSecond: 30, burst: 10, cutoffMs: 5_000 };

// Au-delà d'une seconde sans refus, le dépassement est considéré comme fini.
const FLOOD_GAP_MS = 1_000;

export type TakeResult = 'ok' | 'limited' | 'cut';

// Seau à jetons : il se remplit de perSecond jetons par seconde, jusqu'à burst.
export class TokenBucket {
  private readonly limits: FloodLimits;
  private tokens: number;
  private updatedAt: number;
  private floodSince: number | null = null;
  private lastRefusal = 0;

  constructor(limits: FloodLimits = DEFAULT_FLOOD_LIMITS, now = Date.now()) {
    this.limits = limits;
    this.tokens = limits.burst;
    this.updatedAt = now;
  }

  take(now = Date.now()): TakeResult {
    const refill = ((now - this.updatedAt) * this.limits.perSecond) / 1000;
    this.tokens = Math.min(this.limits.burst, this.tokens + refill);
    this.updatedAt = now;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return 'ok';
    }
    // Les messages acceptés ne remettent pas le compteur à zéro : un flot continu reste un dépassement.
    if (this.floodSince === null || now - this.lastRefusal > FLOOD_GAP_MS) this.floodSince = now;
    this.lastRefusal = now;
    return now - this.floodSince >= this.limits.cutoffMs ? 'cut' : 'limited';
  }
}
