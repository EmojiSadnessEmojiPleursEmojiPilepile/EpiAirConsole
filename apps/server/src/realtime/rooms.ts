import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
  MAX_PLAYERS,
  PLAYER_COLOR_COUNT,
  ROOM_CODE_LENGTH,
  type ProtocolError,
  type PublicPlayer,
  type ServerMessageType,
  type ServerPayload,
} from '@capslock/protocol';

const ROOM_CODE_COUNT = 10 ** ROOM_CODE_LENGTH;
const TOKEN_BYTES = 24;

export type RoomState = 'lobby' | 'in-game' | 'results';

export interface PlayerSession {
  playerId: string;
  sessionToken: string;
  nickname: string;
  avatar: PublicPlayer['avatar'];
  color: number;
  status: 'connected' | 'disconnected';
  joinOrder: number;
  simulated: boolean;
}

export interface Room {
  code: string;
  consoleToken: string;
  hostPlayerId: string | null;
  players: PlayerSession[];
  state: RoomState;
  currentGameId: string | null;
  nextJoinOrder: number;
}

export type Target = { to: 'room' } | { to: 'console' } | { to: 'player'; playerId: string };

export type Notify = <T extends ServerMessageType>(
  room: Room,
  target: Target,
  type: T,
  payload: ServerPayload<T>,
) => void;

export type Result<T> = { ok: true; value: T } | { ok: false; error: ProtocolError };

export interface JoinRequest {
  nickname: string;
  avatar: PublicPlayer['avatar'];
  simulated: boolean;
}

function fail<T>(code: ProtocolError['code'], message: string): Result<T> {
  return { ok: false, error: { code, message } };
}

function newToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  protected readonly notify: Notify;

  constructor(notify: Notify) {
    this.notify = notify;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  create(): Room {
    let code: string;
    do {
      code = String(randomInt(ROOM_CODE_COUNT)).padStart(ROOM_CODE_LENGTH, '0');
    } while (this.rooms.has(code));
    const room: Room = {
      code,
      consoleToken: newToken(),
      hostPlayerId: null,
      players: [],
      state: 'lobby',
      currentGameId: null,
      nextJoinOrder: 0,
    };
    this.rooms.set(code, room);
    return room;
  }

  join(code: string, request: JoinRequest): Result<{ room: Room; player: PlayerSession }> {
    const room = this.rooms.get(code);
    if (!room) return fail('room-not-found', `Aucun salon ouvert avec le code ${code}.`);
    if (room.players.length >= MAX_PLAYERS) {
      return fail('room-full', `Le salon est complet : ${MAX_PLAYERS} joueurs au plus.`);
    }
    const player: PlayerSession = {
      playerId: randomUUID(),
      sessionToken: newToken(),
      nickname: request.nickname,
      avatar: request.avatar,
      color: this.freeColor(room),
      status: 'connected',
      joinOrder: room.nextJoinOrder++,
      simulated: request.simulated,
    };
    room.players.push(player);
    if (room.hostPlayerId === null) room.hostPlayerId = player.playerId;
    return { ok: true, value: { room, player } };
  }

  // Séparé de join : le serveur range la socket dans le salon avant les annonces.
  announceJoin(room: Room, player: PlayerSession): void {
    this.notify(room, { to: 'room' }, 'room:player-joined', { player: toPublic(player) });
    if (room.hostPlayerId === player.playerId) {
      this.notify(room, { to: 'room' }, 'room:host-changed', { hostPlayerId: player.playerId });
    }
    this.broadcastState(room);
  }

  leave(room: Room, playerId: string, reason: 'left' | 'kicked' | 'timeout'): void {
    const index = room.players.findIndex((player) => player.playerId === playerId);
    if (index === -1) return;
    room.players.splice(index, 1);
    this.notify(room, { to: 'room' }, 'room:player-left', { playerId, reason });
    if (room.hostPlayerId === playerId) this.chooseNewHost(room);
    this.broadcastState(room);
  }

  kick(room: Room, byPlayerId: string, targetId: string): Result<PlayerSession> {
    if (room.hostPlayerId !== byPlayerId) {
      return fail('forbidden', "Seul l'hôte peut exclure un joueur.");
    }
    const target = room.players.find((player) => player.playerId === targetId);
    if (!target || targetId === byPlayerId) {
      return fail('invalid-state', 'Ce joueur ne peut pas être exclu.');
    }
    // Retirer le joueur supprime son jeton : room:resume ne le trouve plus.
    this.leave(room, targetId, 'kicked');
    return { ok: true, value: target };
  }

  close(room: Room, reason: 'inactive' | 'console-gone'): void {
    if (!this.rooms.delete(room.code)) return;
    this.notify(room, { to: 'room' }, 'room:closed', { reason });
  }

  broadcastState(room: Room): void {
    this.notify(room, { to: 'room' }, 'room:state', {
      players: room.players.map(toPublic),
      hostPlayerId: room.hostPlayerId,
      state: room.state,
      currentGameId: room.currentGameId,
    });
  }

  protected setHost(room: Room, playerId: string | null): void {
    room.hostPlayerId = playerId;
    if (playerId !== null) {
      this.notify(room, { to: 'room' }, 'room:host-changed', { hostPlayerId: playerId });
    }
  }

  protected chooseNewHost(room: Room): void {
    const next = room.players
      .filter((player) => player.status === 'connected' && player.playerId !== room.hostPlayerId)
      .sort((a, b) => a.joinOrder - b.joinOrder)[0];
    this.setHost(room, next?.playerId ?? null);
  }

  private freeColor(room: Room): number {
    const used = new Set(room.players.map((player) => player.color));
    for (let color = 0; color < PLAYER_COLOR_COUNT; color++) {
      if (!used.has(color)) return color;
    }
    return 0;
  }
}

export function toPublic(player: PlayerSession): PublicPlayer {
  return {
    playerId: player.playerId,
    nickname: player.nickname,
    avatar: player.avatar,
    color: player.color,
    status: player.status,
    simulated: player.simulated,
  };
}
