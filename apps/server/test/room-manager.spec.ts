import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TIMINGS, RoomManager, type Notify, type Room } from '../src/realtime/rooms.ts';

interface Sent {
  type: string;
  payload: unknown;
}

let sent: Sent[];
let rooms: RoomManager;

const avatar = { type: 'preset', id: 'robot-01' } as const;
const { gracePeriodMs, hostDelayMs, consoleGraceMs, inactiveRoomMs } = DEFAULT_TIMINGS;

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  const notify: Notify = (_room, _target, type, payload) => sent.push({ type, payload });
  rooms = new RoomManager(notify);
});

afterEach(() => vi.useRealTimers());

function arrive(room: Room, nickname: string) {
  const result = rooms.join(room.code, { nickname, avatar, simulated: false });
  if (!result.ok) throw new Error(result.error.code);
  rooms.announceJoin(result.value);
  return result.value;
}

const types = () => sent.map((message) => message.type);

describe('délai de grâce des joueurs', () => {
  it('garde la place du joueur pendant 120 s, puis le retire', () => {
    const room = rooms.create();
    const { player } = arrive(room, 'Zoé');
    arrive(room, 'Malo');
    rooms.disconnect(room, player.playerId);
    expect(player.status).toBe('disconnected');

    vi.advanceTimersByTime(gracePeriodMs - 1);
    expect(room.players).toContain(player);
    vi.advanceTimersByTime(1);
    expect(room.players).not.toContain(player);
    expect(sent.at(-2)).toEqual({
      type: 'room:player-left',
      payload: { playerId: player.playerId, reason: 'timeout' },
    });
  });

  it('rend la même place au joueur qui revient avec son jeton', () => {
    const room = rooms.create();
    const { player } = arrive(room, 'Zoé');
    rooms.disconnect(room, player.playerId);
    const result = rooms.resume(room.code, player.sessionToken);
    expect(result).toMatchObject({ ok: true, value: { player, hostChanged: false } });
    vi.advanceTimersByTime(gracePeriodMs);
    expect(room.players).toEqual([player]);
    expect(player.status).toBe('connected');
  });

  it('refuse un jeton faux ou un salon inconnu', () => {
    const room = rooms.create();
    arrive(room, 'Zoé');
    expect(rooms.resume(room.code, 'faux')).toMatchObject({ error: { code: 'unauthorized' } });
    expect(rooms.resume('00000000', 'faux')).toMatchObject({ error: { code: 'unauthorized' } });
  });
});

describe('changement d’hôte', () => {
  it('donne le rôle au joueur suivant après 10 s d’absence de l’hôte', () => {
    const room = rooms.create();
    const host = arrive(room, 'Zoé').player;
    const next = arrive(room, 'Malo').player;
    sent = [];
    rooms.disconnect(room, host.playerId);

    vi.advanceTimersByTime(hostDelayMs - 1);
    expect(room.hostPlayerId).toBe(host.playerId);
    vi.advanceTimersByTime(1);
    expect(room.hostPlayerId).toBe(next.playerId);
    expect(sent).toContainEqual({
      type: 'room:host-changed',
      payload: { hostPlayerId: next.playerId },
    });
  });

  it('garde le rôle de l’hôte qui revient avant 10 s', () => {
    const room = rooms.create();
    const host = arrive(room, 'Zoé').player;
    arrive(room, 'Malo');
    sent = [];
    rooms.disconnect(room, host.playerId);
    vi.advanceTimersByTime(hostDelayMs - 1);
    expect(rooms.resume(room.code, host.sessionToken)).toMatchObject({ ok: true });
    vi.advanceTimersByTime(hostDelayMs);
    expect(room.hostPlayerId).toBe(host.playerId);
    expect(types()).not.toContain('room:host-changed');
  });

  it('donne le rôle au premier arrivé si l’hôte seul n’est pas revenu à temps', () => {
    const room = rooms.create();
    const host = arrive(room, 'Zoé').player;
    rooms.disconnect(room, host.playerId);
    vi.advanceTimersByTime(hostDelayMs);
    expect(room.hostPlayerId).toBe(host.playerId);

    const newcomer = arrive(room, 'Malo');
    expect(newcomer.hostChanged).toBe(true);
    expect(room.hostPlayerId).toBe(newcomer.player.playerId);
    expect(rooms.resume(room.code, host.sessionToken)).toMatchObject({
      value: { hostChanged: false },
    });
  });

  it('choisit le joueur connecté arrivé le plus tôt quand l’hôte part', () => {
    const room = rooms.create();
    const host = arrive(room, 'Zoé').player;
    const second = arrive(room, 'Malo').player;
    const third = arrive(room, 'Lou').player;
    rooms.disconnect(room, second.playerId);
    rooms.leave(room, host.playerId, 'left');
    expect(room.hostPlayerId).toBe(third.playerId);
  });

  it('laisse l’hôte donner son rôle à un joueur connecté, dans le salon seulement', () => {
    const room = rooms.create();
    const host = arrive(room, 'Zoé').player;
    const guest = arrive(room, 'Malo').player;
    const away = arrive(room, 'Lou').player;
    rooms.disconnect(room, away.playerId);

    expect(rooms.transferHost(room, guest.playerId, host.playerId)).toMatchObject({
      error: { code: 'forbidden' },
    });
    expect(rooms.transferHost(room, host.playerId, away.playerId)).toMatchObject({
      error: { code: 'invalid-state' },
    });
    room.state = 'in-game';
    expect(rooms.transferHost(room, host.playerId, guest.playerId)).toMatchObject({
      error: { code: 'invalid-state' },
    });
    room.state = 'lobby';
    expect(rooms.transferHost(room, host.playerId, guest.playerId)).toEqual({
      ok: true,
      value: null,
    });
    expect(room.hostPlayerId).toBe(guest.playerId);
  });
});

describe('fermeture des salons', () => {
  it('ferme le salon si la console ne revient pas dans les 120 s', () => {
    const room = rooms.create();
    arrive(room, 'Zoé');
    rooms.disconnectConsole(room);
    vi.advanceTimersByTime(consoleGraceMs - 1);
    expect(rooms.get(room.code)).toBe(room);
    vi.advanceTimersByTime(1);
    expect(rooms.get(room.code)).toBeUndefined();
    expect(sent.at(-1)).toEqual({ type: 'room:closed', payload: { reason: 'console-gone' } });
  });

  it('garde le salon si la console revient avec son jeton', () => {
    const room = rooms.create();
    rooms.disconnectConsole(room);
    expect(rooms.resumeConsole(room.code, 'faux')).toMatchObject({
      error: { code: 'unauthorized' },
    });
    expect(rooms.resumeConsole(room.code, room.consoleToken)).toEqual({ ok: true, value: room });
    vi.advanceTimersByTime(consoleGraceMs);
    expect(rooms.get(room.code)).toBe(room);
  });

  it('ferme le salon après 10 min sans joueur connecté', () => {
    const room = rooms.create();
    const { player } = arrive(room, 'Zoé');
    vi.advanceTimersByTime(inactiveRoomMs);
    expect(rooms.get(room.code)).toBe(room);

    rooms.disconnect(room, player.playerId);
    vi.advanceTimersByTime(gracePeriodMs);
    vi.advanceTimersByTime(inactiveRoomMs - gracePeriodMs - 1);
    expect(rooms.get(room.code)).toBe(room);
    vi.advanceTimersByTime(1);
    expect(rooms.get(room.code)).toBeUndefined();
    expect(sent.at(-1)).toEqual({ type: 'room:closed', payload: { reason: 'inactive' } });
  });

  it('arrête toutes les minuteries à la fermeture', () => {
    const room = rooms.create();
    const { player } = arrive(room, 'Zoé');
    rooms.disconnect(room, player.playerId);
    rooms.close(room, 'console-gone');
    const count = sent.length;
    vi.advanceTimersByTime(inactiveRoomMs);
    expect(sent).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(0);
  });
});
