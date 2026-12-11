import { randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  MAX_PLAYERS,
  PLAYER_COLOR_COUNT,
  PLAYER_SHAPE_COUNT,
  ROOM_CODE_LENGTH,
  type AccessibilityOptions,
  type Layout,
  type Manifest,
  type ProtocolError,
  type PublicPlayer,
  type ServerMessageType,
  type ServerPayload,
} from '@capslock/protocol';

const ROOM_CODE_COUNT = 10 ** ROOM_CODE_LENGTH;
const TOKEN_BYTES = 24;

export interface RoomTimings {
  gracePeriodMs: number;
  hostDelayMs: number;
  consoleGraceMs: number;
  inactiveRoomMs: number;
}

export const DEFAULT_TIMINGS: RoomTimings = {
  gracePeriodMs: 120_000,
  hostDelayMs: 10_000,
  consoleGraceMs: 120_000,
  inactiveRoomMs: 10 * 60_000,
};

export type RoomState = 'lobby' | 'in-game' | 'results';

export interface PlayerSession {
  playerId: string;
  sessionToken: string;
  nickname: string;
  avatar: PublicPlayer['avatar'];
  color: number;
  shape: number;
  accountId: string | null;
  status: 'connected' | 'disconnected';
  joinOrder: number;
  simulated: boolean;
  accessibility: AccessibilityOptions | null;
}

export interface Room {
  code: string;
  consoleToken: string;
  consoleConnected: boolean;
  hostPlayerId: string | null;
  // Vrai quand le délai d'hôte est dépassé sans autre joueur connecté pour reprendre le rôle.
  hostExpired: boolean;
  players: PlayerSession[];
  state: RoomState;
  currentGameId: string | null;
  // Jeu proposé par chaque joueur au lobby.
  proposals: Map<string, string>;
  matchId: string | null;
  paused: boolean;
  // Mode développeur de la console : simulateur, journal, latence (ADR-0020).
  devMode: boolean;
  nextJoinOrder: number;
  // Disposition affichée sur chaque manette ; le serveur y vérifie les entrées.
  layouts: Map<string, Layout>;
  // Joueur dont c'est le tour quand le service de tours est actif.
  turnPlayerId: string | null;
  // Jeu local du mode développeur (ADR-0021) : visible seulement dans ce salon.
  localGame: { url: string; manifest: Manifest } | null;
  timers: Map<string, ReturnType<typeof setTimeout>>;
}

export type Target = { to: 'room' } | { to: 'console' } | { to: 'player'; playerId: string };

export type Notify = <T extends ServerMessageType>(
  room: Room,
  target: Target,
  type: T,
  payload: ServerPayload<T>,
) => void;

export type Result<T> = { ok: true; value: T } | { ok: false; error: ProtocolError };

export interface Arrival {
  room: Room;
  player: PlayerSession;
  hostChanged: boolean;
}

export interface JoinRequest {
  nickname: string;
  avatar: PublicPlayer['avatar'];
  simulated: boolean;
  accountId?: string | null;
}

function fail<T>(code: ProtocolError['code'], message: string): Result<T> {
  return { ok: false, error: { code, message } };
}

function newToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const graceKey = (playerId: string) => `grace:${playerId}`;
const HOST_KEY = 'host';
const CONSOLE_KEY = 'console';
const INACTIVE_KEY = 'inactive';

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly notify: Notify;
  private readonly timings: RoomTimings;

  constructor(notify: Notify, timings: RoomTimings = DEFAULT_TIMINGS) {
    this.notify = notify;
    this.timings = timings;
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
      consoleConnected: true,
      hostPlayerId: null,
      hostExpired: false,
      players: [],
      state: 'lobby',
      currentGameId: null,
      proposals: new Map(),
      matchId: null,
      paused: false,
      devMode: false,
      nextJoinOrder: 0,
      layouts: new Map(),
      turnPlayerId: null,
      localGame: null,
      timers: new Map(),
    };
    this.rooms.set(code, room);
    this.watchActivity(room);
    return room;
  }

  join(code: string, request: JoinRequest): Result<Arrival> {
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
      color: free(room, 'color', PLAYER_COLOR_COUNT),
      shape: free(room, 'shape', PLAYER_SHAPE_COUNT),
      accountId: request.accountId ?? null,
      status: 'connected',
      joinOrder: room.nextJoinOrder++,
      simulated: request.simulated,
      accessibility: null,
    };
    room.players.push(player);
    return { ok: true, value: { room, player, hostChanged: this.claimHost(room, player) } };
  }

  // Séparé de join et de resume : le serveur range la socket dans le salon avant les annonces.
  announceJoin({ room, player, hostChanged }: Arrival): void {
    this.notify(room, { to: 'room' }, 'room:player-joined', { player: toPublic(player) });
    this.afterConnect(room, hostChanged);
  }

  resume(code: string, sessionToken: string): Result<Arrival> {
    const room = this.rooms.get(code);
    const player = room?.players.find((p) => sameToken(p.sessionToken, sessionToken));
    if (!room || !player) {
      return fail('unauthorized', 'Session inconnue ou expirée. Rejoins le salon avec son code.');
    }
    this.cancel(room, graceKey(player.playerId));
    if (room.hostPlayerId === player.playerId) this.cancel(room, HOST_KEY);
    player.status = 'connected';
    return { ok: true, value: { room, player, hostChanged: this.claimHost(room, player) } };
  }

  announceResume({ room, player, hostChanged }: Arrival): void {
    this.notify(room, { to: 'room' }, 'room:player-resumed', { playerId: player.playerId });
    this.afterConnect(room, hostChanged);
  }

  disconnect(room: Room, playerId: string): void {
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.status === 'disconnected') return;
    player.status = 'disconnected';
    this.notify(room, { to: 'room' }, 'room:player-disconnected', { playerId });
    this.schedule(room, graceKey(playerId), this.timings.gracePeriodMs, () =>
      this.leave(room, playerId, 'timeout'),
    );
    if (room.hostPlayerId === playerId) {
      this.schedule(room, HOST_KEY, this.timings.hostDelayMs, () => {
        room.hostExpired = true;
        this.chooseNewHost(room);
        this.broadcastState(room);
      });
    }
    this.watchActivity(room);
    this.broadcastState(room);
  }

  leave(room: Room, playerId: string, reason: 'left' | 'kicked' | 'timeout'): void {
    const index = room.players.findIndex((player) => player.playerId === playerId);
    if (index === -1) return;
    room.players.splice(index, 1);
    room.layouts.delete(playerId);
    room.proposals.delete(playerId);
    this.cancel(room, graceKey(playerId));
    this.notify(room, { to: 'room' }, 'room:player-left', { playerId, reason });
    if (room.hostPlayerId === playerId) {
      this.cancel(room, HOST_KEY);
      room.hostPlayerId = null;
      this.chooseNewHost(room);
    }
    this.watchActivity(room);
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

  transferHost(room: Room, byPlayerId: string, targetId: string): Result<null> {
    if (room.hostPlayerId !== byPlayerId) {
      return fail('forbidden', "Seul l'hôte peut donner son rôle.");
    }
    if (room.state !== 'lobby') {
      return fail('invalid-state', 'Le rôle d’hôte se donne seulement dans le salon.');
    }
    const target = room.players.find((player) => player.playerId === targetId);
    if (!target || target.status !== 'connected' || targetId === byPlayerId) {
      return fail('invalid-state', 'Ce joueur ne peut pas devenir hôte.');
    }
    this.setHost(room, targetId);
    this.broadcastState(room);
    return { ok: true, value: null };
  }

  // Au lobby seulement : la couleur et la forme restent uniques dans le salon.
  setProfile(
    room: Room,
    playerId: string,
    profile: { color?: number; shape?: number },
  ): Result<null> {
    if (room.state === 'in-game') {
      return fail('invalid-state', 'Change ton avatar entre deux parties.');
    }
    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) return fail('unauthorized', 'Tu ne fais plus partie de ce salon.');
    const others = room.players.filter((p) => p !== player);
    if (profile.color !== undefined && others.some((p) => p.color === profile.color)) {
      return fail('invalid-state', 'Cette couleur est déjà prise.');
    }
    if (profile.shape !== undefined && others.some((p) => p.shape === profile.shape)) {
      return fail('invalid-state', 'Cet avatar est déjà pris.');
    }
    player.color = profile.color ?? player.color;
    player.shape = profile.shape ?? player.shape;
    this.broadcastState(room);
    return { ok: true, value: null };
  }

  disconnectConsole(room: Room): void {
    room.consoleConnected = false;
    this.schedule(room, CONSOLE_KEY, this.timings.consoleGraceMs, () =>
      this.close(room, 'console-gone'),
    );
  }

  resumeConsole(code: string, consoleToken: string): Result<Room> {
    const room = this.rooms.get(code);
    if (!room || !sameToken(room.consoleToken, consoleToken)) {
      return fail('unauthorized', 'Salon inconnu ou jeton de console faux.');
    }
    this.cancel(room, CONSOLE_KEY);
    room.consoleConnected = true;
    return { ok: true, value: room };
  }

  close(room: Room, reason: 'inactive' | 'console-gone'): void {
    if (!this.rooms.delete(room.code)) return;
    for (const timer of room.timers.values()) clearTimeout(timer);
    room.timers.clear();
    this.notify(room, { to: 'room' }, 'room:closed', { reason });
  }

  broadcastState(room: Room): void {
    this.notify(room, { to: 'room' }, 'room:state', {
      players: room.players.map(toPublic),
      hostPlayerId: room.hostPlayerId,
      state: room.state,
      currentGameId: room.currentGameId,
      proposals: [...room.proposals].map(([playerId, gameId]) => ({ playerId, gameId })),
      paused: room.paused,
      devMode: room.devMode,
    });
  }

  // Donne le rôle au joueur qui arrive si personne ne le tient ; ne prévient personne.
  private claimHost(room: Room, player: PlayerSession): boolean {
    const host = room.players.find((p) => p.playerId === room.hostPlayerId);
    if (host === player) {
      room.hostExpired = false;
      return false;
    }
    if (host && !(room.hostExpired && host.status === 'disconnected')) return false;
    room.hostPlayerId = player.playerId;
    room.hostExpired = false;
    this.cancel(room, HOST_KEY);
    return true;
  }

  private afterConnect(room: Room, hostChanged: boolean): void {
    if (hostChanged && room.hostPlayerId !== null) {
      this.notify(room, { to: 'room' }, 'room:host-changed', { hostPlayerId: room.hostPlayerId });
    }
    this.watchActivity(room);
    this.broadcastState(room);
  }

  private setHost(room: Room, playerId: string): void {
    room.hostPlayerId = playerId;
    room.hostExpired = false;
    this.cancel(room, HOST_KEY);
    this.notify(room, { to: 'room' }, 'room:host-changed', { hostPlayerId: playerId });
  }

  private chooseNewHost(room: Room): void {
    const next = room.players
      .filter((player) => player.status === 'connected' && player.playerId !== room.hostPlayerId)
      .sort((a, b) => a.joinOrder - b.joinOrder)[0];
    if (next) this.setHost(room, next.playerId);
  }

  // Le délai d'inactivité court tant qu'aucun joueur n'est connecté.
  private watchActivity(room: Room): void {
    if (room.players.some((player) => player.status === 'connected')) {
      this.cancel(room, INACTIVE_KEY);
    } else if (!room.timers.has(INACTIVE_KEY)) {
      this.schedule(room, INACTIVE_KEY, this.timings.inactiveRoomMs, () =>
        this.close(room, 'inactive'),
      );
    }
  }

  private schedule(room: Room, key: string, delayMs: number, action: () => void): void {
    this.cancel(room, key);
    room.timers.set(
      key,
      setTimeout(() => {
        room.timers.delete(key);
        action();
      }, delayMs),
    );
  }

  private cancel(room: Room, key: string): void {
    const timer = room.timers.get(key);
    if (timer === undefined) return;
    clearTimeout(timer);
    room.timers.delete(key);
  }
}

// Première couleur ou forme libre : deux joueurs du salon n'ont jamais la même.
function free(room: Room, key: 'color' | 'shape', count: number): number {
  const used = new Set(room.players.map((player) => player[key]));
  for (let index = 0; index < count; index++) {
    if (!used.has(index)) return index;
  }
  return 0;
}

export function toPublic(player: PlayerSession): PublicPlayer {
  return {
    playerId: player.playerId,
    nickname: player.nickname,
    avatar: player.avatar,
    color: player.color,
    shape: player.shape,
    status: player.status,
    simulated: player.simulated,
  };
}
