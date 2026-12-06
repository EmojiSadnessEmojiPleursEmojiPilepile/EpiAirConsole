const MINUTE_MS = 60_000;

export const ROOM_CREATE_LIMIT = 5;
export const ROOM_JOIN_FAILURE_LIMIT = 10;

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
