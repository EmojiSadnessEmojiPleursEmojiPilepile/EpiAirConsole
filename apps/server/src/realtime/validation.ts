import {
  matchesLayout,
  matchesPrivateValue,
  type ClientMessageType,
  type ClientPayload,
  type ProtocolError,
} from '@capslock/protocol';
import type { Room } from './rooms.ts';
import { filterGameText, filterNickname } from './text-filter.ts';

// Sans session : création, arrivée et reprise d'un salon, mesure de latence.
const OPEN_TYPES: ReadonlySet<ClientMessageType> = new Set([
  'room:create',
  'room:resume-console',
  'room:join',
  'room:resume',
  'net:ping',
]);

// Gestion de la console : depuis la console ou la manette de l'hôte.
const MANAGEMENT_TYPES: ReadonlySet<ClientMessageType> = new Set([
  'room:dev-mode',
  'game:select',
  'game:launch',
  'game:import',
  'game:load-local',
  'game:pause',
  'game:resume',
  'game:quit',
]);

// room === undefined : la socket n'a pas de salon. playerId === undefined : c'est la console.
export interface Sender {
  room: Room | undefined;
  playerId: string | undefined;
}

type Check = ProtocolError | null;

const refuse = (code: ProtocolError['code'], message: string): ProtocolError => ({
  code,
  message,
});

export function checkRights(type: ClientMessageType, sender: Sender): Check {
  if (OPEN_TYPES.has(type)) return null;
  const { room, playerId } = sender;
  if (!room) return refuse('unauthorized', "Rejoins d'abord un salon.");
  if (playerId === undefined) return null;
  if (!room.players.some((player) => player.playerId === playerId)) {
    return refuse('unauthorized', 'Tu ne fais plus partie de ce salon.');
  }
  if (MANAGEMENT_TYPES.has(type) && room.hostPlayerId !== playerId) {
    return refuse('forbidden', "Seul l'hôte peut faire cette action.");
  }
  return null;
}

function hasPlayer(room: Room, playerId: string): boolean {
  return room.players.some((player) => player.playerId === playerId);
}

export function checkState<T extends ClientMessageType>(
  type: T,
  payload: ClientPayload<T>,
  sender: Sender,
): Check {
  const { room, playerId } = sender;
  if (!room) return null;
  switch (type) {
    case 'controller:input': {
      if (playerId === undefined) return null;
      const layout = room.layouts.get(playerId);
      if (!layout) return refuse('invalid-state', "Aucune manette n'est affichée.");
      const match = matchesLayout(payload as ClientPayload<'controller:input'>, layout);
      if (!match.ok) return refuse('invalid-payload', match.message);
      if (room.turnPlayerId !== null && room.turnPlayerId !== playerId) {
        return refuse('invalid-state', "Ce n'est pas ton tour.");
      }
      return null;
    }
    case 'game:private': {
      const message = payload as ClientPayload<'game:private'>;
      const layout = room.layouts.get(message.playerId);
      if (!hasPlayer(room, message.playerId) || !layout) {
        return refuse('invalid-state', "Ce joueur n'a pas de manette affichée.");
      }
      const match = matchesPrivateValue(message.component, message.value, layout);
      return match.ok ? null : refuse('invalid-payload', match.message);
    }
    case 'game:import':
      return room.state === 'in-game' ? refuse('invalid-state', 'Une partie est en cours.') : null;
    case 'game:load-local': {
      if (!room.devMode) return refuse('invalid-state', "Active d'abord le mode développeur.");
      if (room.state === 'in-game') return refuse('invalid-state', 'Une partie est en cours.');
      // La manette envoie l'adresse ; seule la console lit et envoie le manifeste.
      const { manifest } = payload as ClientPayload<'game:load-local'>;
      if ((playerId === undefined) !== (manifest !== undefined)) {
        return refuse(
          'invalid-payload',
          playerId === undefined
            ? 'La console doit envoyer le manifeste du jeu local.'
            : 'La manette envoie seulement l’adresse du jeu local.',
        );
      }
      return null;
    }
    case 'game:haptics':
    case 'game:turn':
    case 'game:achievement': {
      const target = (payload as { playerId: string }).playerId;
      return hasPlayer(room, target) ? null : refuse('invalid-state', 'Joueur absent du salon.');
    }
    default:
      return null;
  }
}

export type Filtered<T> = { ok: true; payload: T } | { ok: false; error: ProtocolError };

// Dernière étape : le texte des joueurs est nettoyé avant d'être gardé ou transmis.
export function filterPayload<T extends ClientMessageType>(
  type: T,
  payload: ClientPayload<T>,
  sender: Sender,
): Filtered<ClientPayload<T>> {
  if (type === 'room:join') {
    const join = payload as ClientPayload<'room:join'>;
    const result = filterNickname(join.nickname);
    if (!result.ok) return { ok: false, error: refuse('nickname-rejected', result.message) };
    return { ok: true, payload: { ...join, nickname: result.nickname } as ClientPayload<T> };
  }
  if (type === 'chat:send') {
    const text = filterGameText((payload as ClientPayload<'chat:send'>).text);
    if (text === null)
      return { ok: false, error: refuse('invalid-payload', 'Le message est vide.') };
    return { ok: true, payload: { text } as ClientPayload<T> };
  }
  if (type !== 'controller:input' || !sender.room || sender.playerId === undefined) {
    return { ok: true, payload };
  }
  const input = payload as ClientPayload<'controller:input'>;
  const kind = sender.room.layouts
    .get(sender.playerId)
    ?.components.find((component) => component.id === input.c)?.kind;
  if (input.k !== 'submit' || typeof input.d !== 'string') return { ok: true, payload };
  if (kind !== 'text' && kind !== 'drawing') return { ok: true, payload };
  const text = filterGameText(input.d);
  if (text === null && kind === 'text') {
    return { ok: false, error: refuse('invalid-payload', 'Le texte est vide.') };
  }
  return { ok: true, payload: { ...input, d: text ?? undefined } as ClientPayload<T> };
}
