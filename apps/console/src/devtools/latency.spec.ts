import { describe, expect, it } from 'vitest';
import {
  LATENCY_SAMPLES,
  PRESS_MAX_AGE_MS,
  estimateLatency,
  formatLatency,
  useLatency,
} from './latency';

function setup() {
  let time = 1000;
  const latency = useLatency(() => time);
  return { latency, advance: (ms: number) => (time += ms), at: () => time };
}

describe('latence', () => {
  it('estime la latence d’un téléphone avec les demi-allers-retours et le traitement serveur', () => {
    expect(estimateLatency(20, 0.5, 10)).toBe(15.5);
    const { latency } = setup();
    latency.estimated('p1', 20, 0.5, 10);
    expect(latency.latencies.value).toEqual({ p1: { ms: 15.5, method: 'estimated' } });
  });

  it('mesure exactement de l’appui à la remise au jeu', () => {
    const { latency, advance, at } = setup();
    latency.pressed('p1', 'jump', 'down', at());
    latency.pressed('p1', 'jump', 'up', at());
    advance(12);
    latency.delivered('p1', 'jump', 'down');
    expect(latency.latencies.value.p1).toEqual({ ms: 12, method: 'exact' });
    advance(4);
    latency.delivered('p1', 'jump', 'up');
    expect(latency.latencies.value.p1).toEqual({ ms: 14, method: 'exact' });
  });

  it('garde la mesure exacte face aux estimations suivantes', () => {
    const { latency, advance, at } = setup();
    latency.estimated('p1', 40, 0, 40);
    latency.pressed('p1', 'jump', 'down', at());
    advance(3);
    latency.delivered('p1', 'jump', 'down');
    latency.estimated('p1', 40, 0, 40);
    expect(latency.latencies.value.p1).toEqual({ ms: 3, method: 'exact' });
  });

  it(`fait la moyenne des ${LATENCY_SAMPLES} dernières mesures`, () => {
    const { latency } = setup();
    latency.estimated('p1', 1000, 0, 0);
    for (let index = 0; index < LATENCY_SAMPLES; index++) latency.estimated('p1', 20, 0, 0);
    expect(latency.latencies.value.p1?.ms).toBe(10);
  });

  it('ignore une remise sans appui connu et oublie les vieux appuis', () => {
    const { latency, advance, at } = setup();
    latency.delivered('p1', 'jump', 'down');
    latency.pressed('p1', 'jump', 'down', at());
    advance(PRESS_MAX_AGE_MS + 1);
    latency.pressed('p1', 'jump', 'up', at());
    latency.delivered('p1', 'jump', 'down');
    expect(latency.latencies.value).toEqual({});
  });

  it('oublie un joueur', () => {
    const { latency } = setup();
    latency.estimated('p1', 10, 0, 10);
    latency.estimated('p2', 10, 0, 10);
    latency.forget('p1');
    expect(Object.keys(latency.latencies.value)).toEqual(['p2']);
  });

  it.each([
    [0.4, '< 1 ms'],
    [12.6, '13 ms'],
  ])('affiche %f ms comme « %s »', (ms, text) => {
    expect(formatLatency(ms)).toBe(text);
  });
});
