import { describe, expect, it } from 'vitest';
import { TokenBucket } from '../src/realtime/rate-limit.ts';

const limits = { perSecond: 30, burst: 10, cutoffMs: 5_000 };

function takeMany(bucket: TokenBucket, count: number, now: number) {
  return Array.from({ length: count }, () => bucket.take(now));
}

describe('seau à jetons des manettes', () => {
  it('accepte une rafale de 10 messages, puis refuse le suivant', () => {
    const bucket = new TokenBucket(limits, 0);
    expect(takeMany(bucket, 10, 0)).toEqual(Array(10).fill('ok'));
    expect(bucket.take(0)).toBe('limited');
  });

  it('rend 30 jetons par seconde, sans dépasser la rafale', () => {
    const bucket = new TokenBucket(limits, 0);
    takeMany(bucket, 10, 0);
    expect(bucket.take(100)).toBe('ok');
    expect(bucket.take(100)).toBe('ok');
    expect(bucket.take(100)).toBe('ok');
    expect(bucket.take(100)).toBe('limited');
    expect(takeMany(bucket, 11, 60_000).filter((r) => r === 'ok')).toHaveLength(10);
  });

  it('tient 30 messages par seconde sans refus', () => {
    const bucket = new TokenBucket(limits, 0);
    const results = Array.from({ length: 300 }, (_, i) => bucket.take(Math.round((i * 1000) / 30)));
    expect(results).not.toContain('limited');
  });

  it('coupe après 5 s de dépassement continu', () => {
    const bucket = new TokenBucket(limits, 0);
    let firstRefusal: number | null = null;
    let cutAt: number | null = null;
    for (let now = 0; cutAt === null && now < 10_000; now += 10) {
      for (const result of takeMany(bucket, 2, now)) {
        if (result !== 'ok') firstRefusal ??= now;
        if (result === 'cut') cutAt = now;
      }
    }
    expect(cutAt! - firstRefusal!).toBe(5_000);
  });

  it('remet le compteur à zéro après une seconde sans refus', () => {
    const bucket = new TokenBucket(limits, 0);
    for (let now = 0; now < 4_000; now += 10) bucket.take(now);
    expect(bucket.take(5_500)).toBe('ok');
    for (let now = 5_500; now < 9_000; now += 10) expect(bucket.take(now)).not.toBe('cut');
  });
});
