import { describe, expect, it } from 'vitest';
import {
  HIDDEN_VALUE,
  LOG_MAX_ENTRIES,
  directionLabel,
  exportEntries,
  filterEntries,
  formatTime,
  hideSecrets,
  isContinuous,
  playersOf,
  useMessageLog,
  type LogEntry,
} from './message-log';

describe('contenu des lignes', () => {
  it('masque les jetons, même dans un objet imbriqué', () => {
    expect(
      hideSecrets({ code: '12345678', consoleToken: 'secret', data: [{ sessionToken: 'x' }] }),
    ).toEqual({
      code: '12345678',
      consoleToken: HIDDEN_VALUE,
      data: [{ sessionToken: HIDDEN_VALUE }],
    });
  });

  it.each([
    [{ playerId: 'p1', c: 'jump' }, ['p1']],
    [{ player: { playerId: 'p2' } }, ['p2']],
    [{ target: ['p1', 'p3'] }, ['p1', 'p3']],
    [{ target: 'all' }, ['all']],
    [{ enabled: true }, []],
    [null, []],
  ])('trouve les joueurs de %j', (payload, players) => {
    expect(playersOf(payload)).toEqual(players);
  });

  it.each([
    ['game:input', { k: 'move' }, true],
    ['player:input', { k: 'stroke' }, true],
    ['game:input', { k: 'down' }, false],
    ['sdk:ping', {}, true],
    ['net:pong', {}, true],
    ['room:state', { k: 'move' }, false],
  ])('%s %j est continu : %s', (type, payload, continuous) => {
    expect(isContinuous(type, payload)).toBe(continuous);
  });

  it('donne le sens selon la couche', () => {
    expect(directionLabel({ layer: 'socket', direction: 'in' })).toBe('Serveur → console');
    expect(directionLabel({ layer: 'socket', direction: 'out' })).toBe('Console → serveur');
    expect(directionLabel({ layer: 'game', direction: 'in' })).toBe('Jeu → console');
    expect(directionLabel({ layer: 'game', direction: 'out' })).toBe('Console → jeu');
  });

  it('donne l’heure à la milliseconde', () => {
    expect(formatTime(new Date(2026, 11, 8, 9, 5, 3, 42).getTime())).toBe('09:05:03.042');
  });
});

function sample() {
  let time = 1000;
  const log = useMessageLog(() => time++);
  log.record('socket', { direction: 'out', type: 'room:create', payload: { locale: 'fr' } });
  log.record('socket', {
    direction: 'in',
    type: 'room:create',
    payload: { ok: true, data: { code: '12345678', consoleToken: 'secret' } },
    reply: true,
  });
  log.record('socket', {
    direction: 'in',
    type: 'game:input',
    payload: { playerId: 'p1', c: 'aim', k: 'move', d: [0, 1] },
  });
  log.record('game', {
    direction: 'out',
    type: 'player:input',
    payload: { playerId: 'p2', c: 'jump', k: 'down' },
  });
  log.record('game', { direction: 'out', type: 'controller:set', payload: { target: 'all' } });
  return log;
}

describe('enregistrement', () => {
  it('note chaque message avec l’heure, la couche, le sens, les joueurs et le type', () => {
    const { entries } = sample();
    expect(entries.value).toHaveLength(5);
    expect(entries.value[1]).toEqual({
      id: 1,
      time: 1001,
      layer: 'socket',
      direction: 'in',
      type: 'room:create',
      payload: { ok: true, data: { code: '12345678', consoleToken: HIDDEN_VALUE } },
      reply: true,
      players: [],
      continuous: false,
    });
    expect(entries.value[2]).toMatchObject({ players: ['p1'], continuous: true });
  });

  it('n’enregistre rien en pause', () => {
    const log = sample();
    log.paused.value = true;
    log.record('socket', { direction: 'in', type: 'room:state', payload: {} });
    expect(log.entries.value).toHaveLength(5);
    log.paused.value = false;
    log.record('socket', { direction: 'in', type: 'room:state', payload: {} });
    expect(log.entries.value).toHaveLength(6);
  });

  it(`garde les ${LOG_MAX_ENTRIES} derniers messages`, () => {
    const log = useMessageLog();
    for (let index = 0; index < LOG_MAX_ENTRIES + 20; index++) {
      log.record('socket', { direction: 'in', type: 'room:state', payload: { index } });
    }
    expect(log.entries.value).toHaveLength(LOG_MAX_ENTRIES);
    expect(log.entries.value[0]!.payload).toEqual({ index: 20 });
  });

  it('se vide', () => {
    const log = sample();
    log.clear();
    expect(log.entries.value).toEqual([]);
  });
});

describe('filtres et export', () => {
  const entries = (): LogEntry[] => sample().entries.value;
  const all = { type: null, player: null, hideContinuous: false };

  it('filtre par type', () => {
    expect(filterEntries(entries(), { ...all, type: 'room:create' })).toHaveLength(2);
  });

  it('filtre par joueur et garde les messages pour tous', () => {
    const types = filterEntries(entries(), { ...all, player: 'p2' }).map(({ type }) => type);
    expect(types).toEqual(['player:input', 'controller:set']);
  });

  it('masque les entrées continues', () => {
    expect(filterEntries(entries(), { ...all, hideContinuous: true })).toHaveLength(4);
  });

  it('exporte en JSON avec l’heure ISO, sans jeton', () => {
    const exported = JSON.parse(exportEntries(entries().slice(1, 2)));
    expect(exported).toEqual([
      {
        time: new Date(1001).toISOString(),
        layer: 'socket',
        direction: 'in',
        players: [],
        type: 'room:create',
        reply: true,
        payload: { ok: true, data: { code: '12345678', consoleToken: HIDDEN_VALUE } },
      },
    ]);
  });
});
