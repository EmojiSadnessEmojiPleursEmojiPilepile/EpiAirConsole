import { randomUUID } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import {
  PROTOCOL_VERSION,
  isSupportedGameProtocol,
  consoleMessageTypes,
  controllerMessageTypes,
  parseClientMessage,
  type Ack,
  type ClientMessageType,
  type ClientPayload,
  type Manifest,
  type ProtocolError,
  type ServerMessageType,
  type ServerPayload,
} from '@capslock/protocol';
import { Server, type Namespace, type Socket } from 'socket.io';
import {
  CHAT_LIMIT,
  CHAT_WINDOW_MS,
  DEFAULT_FLOOD_LIMITS,
  ROOM_CREATE_LIMIT,
  ROOM_JOIN_FAILURE_LIMIT,
  SlidingWindowLimiter,
  TokenBucket,
  type FloodLimits,
} from './rate-limit.ts';
import {
  DEFAULT_TIMINGS,
  RoomManager,
  type Notify,
  type PlayerSession,
  type Result,
  type Room,
  type RoomTimings,
} from './rooms.ts';
import type { GameImporter } from '../import/importer.ts';
import type { GameCatalog } from './games.ts';
import { MatchManager } from './match.ts';
import { checkRights, checkState, filterPayload, type Sender } from './validation.ts';

export const MESSAGE_EVENT = 'message';

type AckCallback = (ack: Ack<unknown>) => void;

interface SocketData {
  code?: string;
  playerId?: string;
}

interface Reply {
  ok(data?: unknown): void;
  error(code: ProtocolError['code'], message: string): void;
}

// receivedAt : performance.now() à l'arrivée du message, avant toute vérification.
type Handlers = {
  [T in ClientMessageType]?: (
    socket: Socket,
    payload: ClientPayload<T>,
    reply: Reply,
    receivedAt: number,
  ) => void;
};

function envelope<T extends ServerMessageType>(type: T, payload: ServerPayload<T>) {
  return { v: PROTOCOL_VERSION, type, payload };
}

export function send<T extends ServerMessageType>(
  socket: Socket,
  type: T,
  payload: ServerPayload<T>,
): void {
  socket.emit(MESSAGE_EVENT, envelope(type, payload));
}

function dataOf(socket: Socket): SocketData {
  return socket.data as SocketData;
}

function sessionReply(room: Room, player: PlayerSession) {
  return {
    playerId: player.playerId,
    sessionToken: player.sessionToken,
    isHost: room.hostPlayerId === player.playerId,
  };
}

function answer(reply: Reply, result: Result<unknown>): void {
  if (result.ok) reply.ok();
  else reply.error(result.error.code, result.error.message);
}

function makeReply(socket: Socket, ack: AckCallback | undefined): Reply {
  return {
    ok: (data = {}) => ack?.({ ok: true, data }),
    error: (code, message) => {
      const error = { code, message };
      if (ack) ack({ ok: false, error });
      else send(socket, 'error', error);
    },
  };
}

export interface RealtimeOptions {
  timings?: Partial<RoomTimings>;
  flood?: Partial<FloodLimits>;
  games?: GameCatalog;
  // Ids du catalogue venus d'un import : bandeau « Jeu non vérifié ».
  imported?: ReadonlySet<string>;
  importer?: GameImporter;
  // Après un import : synchronisation des succès du jeu avec la base.
  onImported?: (manifest: Manifest) => Promise<unknown> | void;
  resolveAccountId?: (cookieHeader: string | undefined) => Promise<string | null>;
}

export function attachRealtime(httpServer: HttpServer, options: RealtimeOptions = {}): Server {
  // destroyUpgrade: false laisse passer les connexions du prototype de chat (/ws).
  const io = new Server(httpServer, { destroyUpgrade: false });
  const consoles = io.of('/console');
  const controllers = io.of('/controller');
  const consoleSockets = new Map<string, Socket>();
  const playerSockets = new Map<string, Socket>();

  const notify: Notify = (room, target, type, payload) => {
    const message = envelope(type, payload);
    if (target.to === 'room') {
      consoles.to(room.code).emit(MESSAGE_EVENT, message);
      controllers.to(room.code).emit(MESSAGE_EVENT, message);
      if (type === 'room:closed') detachRoom(room);
    } else if (target.to === 'console') {
      consoleSockets.get(room.code)?.emit(MESSAGE_EVENT, message);
    } else {
      playerSockets.get(target.playerId)?.emit(MESSAGE_EVENT, message);
    }
  };

  const rooms = new RoomManager(notify, { ...DEFAULT_TIMINGS, ...options.timings });
  const matches = new MatchManager(rooms, notify, options.games ?? new Map(), options.imported);
  const createLimiter = new SlidingWindowLimiter(ROOM_CREATE_LIMIT);
  const joinFailures = new SlidingWindowLimiter(ROOM_JOIN_FAILURE_LIMIT);
  const chatLimiter = new SlidingWindowLimiter(CHAT_LIMIT, CHAT_WINDOW_MS);
  const floodLimits = { ...DEFAULT_FLOOD_LIMITS, ...options.flood };
  // Dernier temps de traitement d'une entrée, par joueur (mesure de la latence).
  const inputServerMs = new Map<string, number>();

  function senderOf(socket: Socket): Sender {
    const { code, playerId } = dataOf(socket);
    return { room: code === undefined ? undefined : rooms.get(code), playerId };
  }

  function attach(socket: Socket, room: Room, playerId?: string): void {
    void socket.join(room.code);
    dataOf(socket).code = room.code;
    if (playerId === undefined) {
      consoleSockets.set(room.code, socket);
    } else {
      dataOf(socket).playerId = playerId;
      playerSockets.set(playerId, socket);
    }
  }

  function detach(socket: Socket): void {
    const { code, playerId } = dataOf(socket);
    if (code !== undefined) void socket.leave(code);
    if (playerId !== undefined) playerSockets.delete(playerId);
    else if (code !== undefined && consoleSockets.get(code) === socket) consoleSockets.delete(code);
    socket.data = {};
  }

  function detachRoom(room: Room): void {
    for (const player of room.players) {
      const socket = playerSockets.get(player.playerId);
      if (socket) detach(socket);
    }
    const consoleSocket = consoleSockets.get(room.code);
    if (consoleSocket) detach(consoleSocket);
  }

  // Un deuxième onglet reprend la place : l'ancienne socket est détachée puis coupée.
  function replaceSocket(previous: Socket | undefined): void {
    if (!previous) return;
    detach(previous);
    previous.disconnect(true);
  }

  // Appelé seulement après checkRights : la socket a forcément un salon.
  function roomOf(socket: Socket): Room {
    const room = senderOf(socket).room;
    if (!room) throw new Error('Socket sans salon après validation.');
    return room;
  }

  function sessionOf(socket: Socket, reply: Reply): { room: Room; playerId: string } | null {
    const { code, playerId } = dataOf(socket);
    const room = code === undefined ? undefined : rooms.get(code);
    if (!room || playerId === undefined) {
      reply.error('unauthorized', "Rejoins d'abord un salon.");
      return null;
    }
    return { room, playerId };
  }

  const handlers: Handlers = {
    'net:ping': (socket, payload) => {
      send(socket, 'net:pong', { clientTime: payload.clientTime, serverTime: Date.now() });
      // En mode développeur, la console reçoit l'aller-retour de chaque manette.
      const { room, playerId } = senderOf(socket);
      if (payload.rtt === undefined || !room?.devMode || playerId === undefined) return;
      notify(room, { to: 'console' }, 'net:latency', {
        playerId,
        rtt: payload.rtt,
        serverMs: inputServerMs.get(playerId) ?? 0,
      });
    },

    'room:create': (socket, _payload, reply) => {
      if (dataOf(socket).code !== undefined) {
        return reply.error('invalid-state', 'Cette console a déjà un salon.');
      }
      const ip = socket.handshake.address;
      if (createLimiter.isBlocked(ip)) {
        return reply.error('rate-limited', 'Trop de salons créés. Réessaie dans une minute.');
      }
      createLimiter.hit(ip);
      const room = rooms.create();
      attach(socket, room);
      reply.ok({ code: room.code, consoleToken: room.consoleToken });
      rooms.broadcastState(room);
    },

    'room:join': (socket, payload, reply) => {
      if (dataOf(socket).code !== undefined) {
        return reply.error('invalid-state', 'Tu as déjà rejoint un salon.');
      }
      const ip = socket.handshake.address;
      if (joinFailures.isBlocked(ip)) {
        return reply.error('rate-limited', 'Trop de codes faux. Réessaie dans une minute.');
      }
      const finishJoin = (accountId: string | null) => {
        if (dataOf(socket).code !== undefined) {
          return reply.error('invalid-state', 'Tu as déjà rejoint un salon.');
        }
        const result = rooms.join(payload.code, { ...payload, accountId });
        if (!result.ok) {
          if (result.error.code === 'room-not-found') joinFailures.hit(ip);
          return reply.error(result.error.code, result.error.message);
        }
        const { room, player } = result.value;
        attach(socket, room, player.playerId);
        reply.ok(sessionReply(room, player));
        rooms.announceJoin(result.value);
      };
      if (!payload.simulated && options.resolveAccountId) {
        void options
          .resolveAccountId(socket.handshake.headers.cookie)
          .catch(() => null)
          .then(finishJoin);
        return;
      }
      finishJoin(null);
    },

    'room:resume': (socket, payload, reply) => {
      if (dataOf(socket).code !== undefined) {
        return reply.error('invalid-state', 'Tu as déjà rejoint un salon.');
      }
      const result = rooms.resume(payload.code, payload.sessionToken);
      if (!result.ok) return reply.error(result.error.code, result.error.message);
      const { room, player } = result.value;
      replaceSocket(playerSockets.get(player.playerId));
      attach(socket, room, player.playerId);
      reply.ok(sessionReply(room, player));
      rooms.announceResume(result.value);
      const layout = room.layouts.get(player.playerId);
      if (layout) send(socket, 'controller:layout', { layout });
    },

    'room:resume-console': (socket, payload, reply) => {
      if (dataOf(socket).code !== undefined) {
        return reply.error('invalid-state', 'Cette console a déjà un salon.');
      }
      const result = rooms.resumeConsole(payload.code, payload.consoleToken);
      if (!result.ok) return reply.error(result.error.code, result.error.message);
      replaceSocket(consoleSockets.get(payload.code));
      attach(socket, result.value);
      reply.ok();
      rooms.broadcastState(result.value);
      for (const player of result.value.players) {
        if (player.accessibility) {
          send(socket, 'room:accessibility', {
            playerId: player.playerId,
            options: player.accessibility,
          });
        }
      }
    },

    'room:transfer-host': (socket, payload, reply) => {
      const session = sessionOf(socket, reply);
      if (!session) return;
      const result = rooms.transferHost(session.room, session.playerId, payload.playerId);
      if (!result.ok) return reply.error(result.error.code, result.error.message);
      reply.ok();
    },

    'room:dev-mode': (socket, payload, reply) => {
      const room = roomOf(socket);
      if (room.devMode !== payload.enabled) {
        room.devMode = payload.enabled;
        if (!room.devMode) matches.dropLocal(room);
        rooms.broadcastState(room);
      }
      reply.ok();
    },

    // Les droits et la cohérence sont déjà vérifiés par validation.ts.
    'game:select': (socket, payload, reply) =>
      answer(reply, matches.select(roomOf(socket), payload.gameId)),

    'game:propose': (socket, payload, reply) =>
      answer(reply, matches.propose(roomOf(socket), dataOf(socket).playerId!, payload.gameId)),

    'game:launch': (socket, _payload, reply) => answer(reply, matches.launch(roomOf(socket))),

    // Le jeu importé est ajouté au catalogue, puis choisi pour ce salon.
    'game:import': (socket, payload, reply) => {
      const { importer } = options;
      if (!importer) return reply.error('import-failed', 'Import désactivé sur ce serveur.');
      const room = roomOf(socket);
      void importer.import(payload.url).then((result) => {
        if (!result.ok) return reply.error(result.error.code, result.error.message);
        void options.onImported?.(result.value);
        if (room.state !== 'in-game') matches.select(room, result.value.id);
        reply.ok({ gameId: result.value.id });
      });
    },

    'game:load-local': (socket, payload, reply) => {
      const room = roomOf(socket);
      if (!payload.manifest) {
        notify(room, { to: 'console' }, 'game:local-requested', { url: payload.url });
        return reply.ok();
      }
      if (!isSupportedGameProtocol(payload.manifest.protocol)) {
        return reply.error(
          'invalid-payload',
          `Protocole ${payload.manifest.protocol} non accepté par cette console.`,
        );
      }
      answer(reply, matches.loadLocal(room, payload.url, payload.manifest));
    },

    'game:set-controller': (socket, payload, reply) =>
      answer(reply, matches.setController(roomOf(socket), payload)),

    'game:component-state': (socket, payload, reply) =>
      answer(reply, matches.setComponentState(roomOf(socket), payload)),

    'game:turn': (socket, payload, reply) =>
      answer(reply, matches.setTurn(roomOf(socket), payload.playerId)),

    'game:pause': (socket, _payload, reply) =>
      answer(reply, matches.setPaused(roomOf(socket), true)),

    'game:resume': (socket, _payload, reply) =>
      answer(reply, matches.setPaused(roomOf(socket), false)),

    'game:quit': (socket, _payload, reply) => answer(reply, matches.quit(roomOf(socket))),

    'game:end': (socket, _payload, reply) =>
      answer(reply, matches.finish(roomOf(socket), 'results')),

    'game:crashed': (socket, payload, reply) => {
      console.warn(`Jeu planté dans le salon ${dataOf(socket).code} : ${payload.reason}`);
      answer(reply, matches.finish(roomOf(socket), 'lobby'));
    },

    // Les succès seront enregistrés avec les comptes ; le message est accepté dès maintenant.
    'game:achievement': (_socket, _payload, reply) => reply.ok(),

    'controller:input': (socket, payload, reply, receivedAt) => {
      const playerId = dataOf(socket).playerId!;
      notify(roomOf(socket), { to: 'console' }, 'game:input', {
        ...payload,
        playerId,
        t: Date.now(),
      });
      inputServerMs.set(playerId, Math.round((performance.now() - receivedAt) * 100) / 100);
      reply.ok();
    },

    'game:private': (socket, payload, reply) => {
      const { playerId, component, value } = payload;
      notify(roomOf(socket), { to: 'player', playerId }, 'controller:private', {
        component,
        value,
      });
      reply.ok();
    },

    'game:haptics': (socket, payload, reply) => {
      const room = roomOf(socket);
      const player = room.players.find((p) => p.playerId === payload.playerId);
      if (!player?.accessibility?.noVibration) {
        notify(room, { to: 'player', playerId: payload.playerId }, 'controller:haptics', {
          pattern: payload.pattern,
        });
      }
      reply.ok();
    },

    'player:accessibility': (socket, payload, reply) => {
      const room = roomOf(socket);
      const playerId = dataOf(socket).playerId!;
      const player = room.players.find((p) => p.playerId === playerId);
      if (player) player.accessibility = payload.options;
      notify(room, { to: 'console' }, 'room:accessibility', {
        playerId,
        options: payload.options,
      });
      reply.ok();
    },

    'player:profile': (socket, payload, reply) =>
      answer(reply, rooms.setProfile(roomOf(socket), dataOf(socket).playerId!, payload)),

    // Le texte est déjà filtré par filterPayload.
    'chat:send': (socket, payload, reply) => {
      const room = roomOf(socket);
      const playerId = dataOf(socket).playerId!;
      if (room.state === 'in-game') {
        return reply.error('invalid-state', 'Le chat est fermé pendant une partie.');
      }
      if (chatLimiter.isBlocked(playerId)) {
        return reply.error('rate-limited', 'Trop de messages. Attends quelques secondes.');
      }
      chatLimiter.hit(playerId);
      notify(room, { to: 'room' }, 'chat:message', {
        messageId: randomUUID(),
        playerId,
        text: payload.text,
        t: Date.now(),
      });
      reply.ok();
    },

    'room:leave': (socket, _payload, reply) => {
      const session = sessionOf(socket, reply);
      if (!session) return;
      detach(socket);
      rooms.leave(session.room, session.playerId, 'left');
      reply.ok();
    },

    'room:kick': (socket, payload, reply) => {
      const session = sessionOf(socket, reply);
      if (!session) return;
      const result = rooms.kick(session.room, session.playerId, payload.playerId);
      if (!result.ok) return reply.error(result.error.code, result.error.message);
      const kicked = playerSockets.get(payload.playerId);
      if (kicked) detach(kicked);
      reply.ok();
    },
  };

  function onDisconnect(socket: Socket): void {
    const { code, playerId } = dataOf(socket);
    const room = code === undefined ? undefined : rooms.get(code);
    detach(socket);
    if (!room) return;
    if (playerId !== undefined) {
      inputServerMs.delete(playerId);
      rooms.disconnect(room, playerId);
    } else rooms.disconnectConsole(room);
  }

  function listen(socket: Socket, allowed: readonly ClientMessageType[], limited: boolean): void {
    const bucket = limited ? new TokenBucket(floodLimits) : null;
    socket.on(MESSAGE_EVENT, (raw: unknown, ack?: unknown) => {
      const receivedAt = performance.now();
      const reply = makeReply(socket, typeof ack === 'function' ? (ack as AckCallback) : undefined);
      const taken = bucket?.take() ?? 'ok';
      if (taken === 'cut') return void socket.disconnect(true);
      if (taken === 'limited') {
        return reply.error('rate-limited', 'Trop de messages : ralentis un peu.');
      }
      const parsed = parseClientMessage(raw);
      if (!parsed.ok) return reply.error(parsed.error.code, parsed.error.message);

      const { type, payload } = parsed.message;
      if (!allowed.includes(type)) {
        return reply.error('forbidden', `${type} n'est pas permis sur ${socket.nsp.name}.`);
      }
      const sender = senderOf(socket);
      const refused = checkRights(type, sender) ?? checkState(type, payload, sender);
      if (refused) return reply.error(refused.code, refused.message);
      const filtered = filterPayload(type, payload, sender);
      if (!filtered.ok) return reply.error(filtered.error.code, filtered.error.message);
      const handler = handlers[type] as
        ((socket: Socket, payload: unknown, reply: Reply, receivedAt: number) => void) | undefined;
      if (!handler) {
        return reply.error('unknown-type', `${type} n'est pas encore géré par le serveur.`);
      }
      handler(socket, filtered.payload, reply, receivedAt);
    });
    socket.on('disconnect', () => onDisconnect(socket));
  }

  // Seules les manettes sont limitées : la console est de confiance (ADR-0008).
  const listenOn = (
    namespace: Namespace,
    allowed: readonly ClientMessageType[],
    limited: boolean,
  ) => namespace.on('connection', (socket) => listen(socket, allowed, limited));
  listenOn(consoles, consoleMessageTypes, false);
  listenOn(controllers, controllerMessageTypes, true);
  return io;
}
