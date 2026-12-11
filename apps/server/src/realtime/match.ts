import { randomUUID } from 'node:crypto';
import { withComponentState, type ClientPayload } from '@capslock/protocol';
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

  constructor(rooms: RoomManager, notify: Notify, games: GameCatalog) {
    this.rooms = rooms;
    this.notify = notify;
    this.games = games;
  }

  select(room: Room, gameId: string): Result<null> {
    if (room.state === 'in-game') return fail('invalid-state', 'Une partie est en cours.');
    if (!this.games.has(gameId)) return fail('invalid-state', `Jeu inconnu : ${gameId}.`);
    room.currentGameId = gameId;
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

  launch(room: Room): Result<null> {
    if (room.state === 'in-game') return fail('invalid-state', 'Une partie est en cours.');
    const gameId = room.currentGameId;
    if (gameId === null || !this.games.has(gameId)) {
      return fail('invalid-state', 'Choisis d’abord un jeu.');
    }
    this.reset(room, 'in-game');
    room.proposals.clear();
    room.matchId = randomUUID();
    this.notify(room, { to: 'room' }, 'game:started', { gameId, matchId: room.matchId });
    this.rooms.broadcastState(room);
    return done;
  }

  setController(room: Room, payload: ClientPayload<'game:set-controller'>): Result<null> {
    if (room.state !== 'in-game') return fail('invalid-state', 'Aucune partie en cours.');
    const allowed = this.games.get(room.currentGameId ?? '')?.controllerComponents ?? [];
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
