import { randomUUID } from 'node:crypto';
import {
  gameUrl,
  withComponentState,
  type ClientPayload,
  type GameSource,
  type Manifest,
} from '@capslock/protocol';
import type { GameCatalog } from './games.ts';
import type { Notify, Result, Room, RoomManager } from './rooms.ts';

function fail<T>(code: 'invalid-state' | 'invalid-payload', message: string): Result<T> {
  return { ok: false, error: { code, message } };
}

const done: Result<null> = { ok: true, value: null };

// Cycle d'une partie : choix, lancement, dispositions, tours, pause, fin.
export class MatchManager {
  private readonly rooms: RoomManager;
  private readonly notify: Notify;
  private readonly games: GameCatalog;
  private readonly imported: ReadonlySet<string>;

  constructor(
    rooms: RoomManager,
    notify: Notify,
    games: GameCatalog,
    imported: ReadonlySet<string> = new Set(),
  ) {
    this.rooms = rooms;
    this.notify = notify;
    this.games = games;
    this.imported = imported;
  }

  // Le jeu local du salon passe avant le catalogue.
  private manifestOf(room: Room, gameId: string | null): Manifest | undefined {
    if (gameId === null) return undefined;
    if (room.localGame?.manifest.id === gameId) return room.localGame.manifest;
    return this.games.get(gameId);
  }

  select(room: Room, gameId: string): Result<null> {
    if (room.state === 'in-game') return fail('invalid-state', 'Une partie est en cours.');
    if (!this.games.has(gameId)) return fail('invalid-state', `Jeu inconnu : ${gameId}.`);
    room.localGame = null;
    room.currentGameId = gameId;
    room.state = 'lobby';
    this.rooms.broadcastState(room);
    return done;
  }

  // Jeu local lu par la console : il devient le jeu choisi du salon.
  loadLocal(room: Room, url: string, manifest: Manifest): Result<null> {
    if (room.state === 'in-game') return fail('invalid-state', 'Une partie est en cours.');
    room.localGame = { url, manifest };
    room.currentGameId = manifest.id;
    room.state = 'lobby';
    this.rooms.broadcastState(room);
    return done;
  }

  propose(room: Room, playerId: string, gameId: string | null): Result<null> {
    if (room.state === 'in-game') return fail('invalid-state', 'Une partie est en cours.');
    if (gameId === null) {
      room.proposals.delete(playerId);
    } else if (!this.games.has(gameId)) {
      return fail('invalid-state', `Jeu inconnu : ${gameId}.`);
    } else {
      room.proposals.set(playerId, gameId);
    }
    this.rooms.broadcastState(room);
    return done;
  }

  // Sans mode développeur, le jeu local n'est plus proposé.
  dropLocal(room: Room): void {
    if (!room.localGame || room.state === 'in-game') return;
    if (room.currentGameId === room.localGame.manifest.id) room.currentGameId = null;
    room.localGame = null;
  }

  launch(room: Room): Result<null> {
    if (room.state === 'in-game') return fail('invalid-state', 'Une partie est en cours.');
    const manifest = this.manifestOf(room, room.currentGameId);
    if (!manifest) return fail('invalid-state', 'Choisis d’abord un jeu.');
    const local = room.localGame?.manifest === manifest ? room.localGame : null;
    const source: GameSource = local
      ? 'local'
      : this.imported.has(manifest.id)
        ? 'imported'
        : 'platform';
    this.reset(room, 'in-game');
    room.proposals.clear();
    room.matchId = randomUUID();
    this.notify(room, { to: 'room' }, 'game:started', {
      gameId: manifest.id,
      matchId: room.matchId,
      source,
      url: gameUrl(source, manifest, local?.url),
    });
    this.rooms.broadcastState(room);
    return done;
  }

  setController(room: Room, payload: ClientPayload<'game:set-controller'>): Result<null> {
    if (room.state !== 'in-game') return fail('invalid-state', 'Aucune partie en cours.');
    const allowed = this.manifestOf(room, room.currentGameId)?.controllerComponents ?? [];
    const unknown = payload.layout.components.find((c) => !allowed.includes(c.kind));
    if (unknown) {
      return fail('invalid-payload', `Composant non déclaré dans le manifeste : ${unknown.kind}.`);
    }
    const targets =
      payload.target === 'all' ? room.players.map((player) => player.playerId) : payload.target;
    if (!targets.every((id) => room.players.some((player) => player.playerId === id))) {
      return fail('invalid-state', 'Joueur absent du salon.');
    }
    for (const playerId of targets) {
      room.layouts.set(playerId, payload.layout);
      this.notify(room, { to: 'player', playerId }, 'controller:layout', {
        layout: payload.layout,
      });
    }
    return done;
  }

  // L'état est gardé dans la disposition : une manette qui revient le retrouve.
  setComponentState(room: Room, payload: ClientPayload<'game:component-state'>): Result<null> {
    if (room.state !== 'in-game') return fail('invalid-state', 'Aucune partie en cours.');
    const { component, state } = payload;
    const targets = payload.target === 'all' ? [...room.layouts.keys()] : payload.target;
    const updated = targets.map((playerId) => {
      const layout = room.layouts.get(playerId);
      return [playerId, layout && withComponentState(layout, component, state)] as const;
    });
    const missing = updated.find(([, layout]) => !layout);
    if (missing || updated.length === 0) {
      return fail('invalid-state', `Composant absent de la manette : ${component}.`);
    }
    for (const [playerId, layout] of updated) {
      room.layouts.set(playerId, layout!);
      this.notify(room, { to: 'player', playerId }, 'controller:component-state', {
        component,
        state,
      });
    }
    return done;
  }

  setTurn(room: Room, playerId: string): Result<null> {
    if (room.state !== 'in-game') return fail('invalid-state', 'Aucune partie en cours.');
    room.turnPlayerId = playerId;
    return done;
  }

  setPaused(room: Room, paused: boolean): Result<null> {
    if (room.state !== 'in-game') return fail('invalid-state', 'Aucune partie en cours.');
    if (room.paused === paused) {
      return fail(
        'invalid-state',
        paused ? 'La partie est déjà en pause.' : 'La partie tourne déjà.',
      );
    }
    room.paused = paused;
    this.rooms.broadcastState(room);
    return done;
  }

  // Fin normale : écran des résultats. Plantage : retour au salon.
  finish(room: Room, state: 'results' | 'lobby'): Result<null> {
    if (room.state !== 'in-game') return fail('invalid-state', 'Aucune partie en cours.');
    this.reset(room, state);
    this.rooms.broadcastState(room);
    return done;
  }

  // Demande de l'hôte : arrête la partie ou quitte les résultats. Le jeu choisi reste choisi.
  quit(room: Room): Result<null> {
    if (room.state === 'lobby') return fail('invalid-state', 'Le salon est déjà au lobby.');
    this.reset(room, 'lobby');
    this.rooms.broadcastState(room);
    return done;
  }

  private reset(room: Room, state: Room['state']): void {
    room.state = state;
    room.paused = false;
    room.matchId = null;
    room.turnPlayerId = null;
    room.layouts.clear();
  }
}
