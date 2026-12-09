import { layoutSchema, type ClientMessageType, type ClientPayload } from '@capslock/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomManager, type Room } from '../src/realtime/rooms.ts';
import { checkRights, checkState, filterPayload, type Sender } from '../src/realtime/validation.ts';

const avatar = { type: 'preset', id: 'robot-01' } as const;

const label = { fr: 'Nom', en: 'Name' };
const layout = layoutSchema.parse({
  id: 'jeu',
  landscape: {
    columns: 3,
    rows: 1,
    positions: {
      jump: { x: 0, y: 0, w: 1, h: 1 },
      move: { x: 1, y: 0, w: 1, h: 1 },
      hand: { x: 2, y: 0, w: 1, h: 1 },
    },
  },
  components: [
    { id: 'jump', kind: 'button', label },
    { id: 'move', kind: 'joystick', label },
    { id: 'hand', kind: 'cards', label },
  ],
});

let room: Room;
let host: string;
let guest: string;

beforeEach(() => {
  vi.useFakeTimers();
  const rooms = new RoomManager(() => {});
  room = rooms.create();
  const join = (nickname: string) => {
    const result = rooms.join(room.code, { nickname, avatar, simulated: false });
    if (!result.ok) throw new Error(result.error.code);
    return result.value.player.playerId;
  };
  host = join('Zoé');
  guest = join('Malo');
  room.layouts.set(host, layout);
  room.layouts.set(guest, layout);
});

afterEach(() => vi.useRealTimers());

const asPlayer = (playerId: string): Sender => ({ room, playerId });
const asConsole = (): Sender => ({ room, playerId: undefined });

function state<T extends ClientMessageType>(type: T, payload: ClientPayload<T>, sender: Sender) {
  return checkState(type, payload, sender);
}

describe('règle 1 : session valide', () => {
  it('refuse un message de jeu sans salon', () => {
    const sender = { room: undefined, playerId: undefined };
    expect(checkRights('controller:input', sender)).toMatchObject({ code: 'unauthorized' });
    expect(checkRights('game:end', sender)).toMatchObject({ code: 'unauthorized' });
  });

  it('accepte sans session la création, l’arrivée, la reprise et le ping', () => {
    const sender = { room: undefined, playerId: undefined };
    for (const type of ['room:create', 'room:join', 'room:resume', 'net:ping'] as const) {
      expect(checkRights(type, sender)).toBeNull();
    }
  });

  it('refuse un joueur qui ne fait plus partie du salon', () => {
    expect(checkRights('controller:input', asPlayer('ancien'))).toMatchObject({
      code: 'unauthorized',
    });
  });
});

describe('règle 3 : composant de la manette affichée', () => {
  it('accepte une entrée vers un composant présent', () => {
    expect(state('controller:input', { c: 'jump', k: 'down' }, asPlayer(guest))).toBeNull();
  });

  it('refuse une entrée vers un composant absent', () => {
    expect(state('controller:input', { c: 'fire', k: 'down' }, asPlayer(guest))).toMatchObject({
      code: 'invalid-payload',
    });
  });

  it('refuse une entrée quand aucune manette n’est affichée', () => {
    room.layouts.delete(guest);
    expect(state('controller:input', { c: 'jump', k: 'down' }, asPlayer(guest))).toMatchObject({
      code: 'invalid-state',
    });
  });

  it('refuse une entrée vers un composant d’affichage', () => {
    expect(state('controller:input', { c: 'hand', k: 'down' }, asPlayer(guest))).toMatchObject({
      code: 'invalid-payload',
    });
  });
});

describe('règle 4 : valeurs dans les bornes', () => {
  it('refuse un joystick hors de [-1, 1]', () => {
    const input = { c: 'move', k: 'move', d: [1.5, 0] } as const;
    expect(state('controller:input', input, asPlayer(guest))).toMatchObject({
      code: 'invalid-payload',
    });
    expect(state('controller:input', { ...input, d: [1, -1] }, asPlayer(guest))).toBeNull();
  });

  it('refuse un message privé hors schéma ou vers un composant absent', () => {
    const cards = [{ id: 'carte-1', text: 'As de pique' }];
    const send = (component: string, value: unknown) =>
      state('game:private', { playerId: guest, component, value }, asConsole());
    expect(send('hand', cards)).toBeNull();
    expect(send('hand', 'pas une liste')).toMatchObject({ code: 'invalid-payload' });
    expect(send('absent', cards)).toMatchObject({ code: 'invalid-payload' });
    expect(send('jump', cards)).toMatchObject({ code: 'invalid-payload' });
  });

  it('refuse un message privé vers un joueur sans manette', () => {
    const payload = { playerId: 'inconnu', component: 'hand', value: [] };
    expect(state('game:private', payload, asConsole())).toMatchObject({ code: 'invalid-state' });
  });
});

describe('règle 5 : tour du joueur', () => {
  it('refuse une entrée hors de son tour quand le service de tours est actif', () => {
    room.turnPlayerId = host;
    expect(state('controller:input', { c: 'jump', k: 'down' }, asPlayer(guest))).toMatchObject({
      code: 'invalid-state',
    });
    expect(state('controller:input', { c: 'jump', k: 'down' }, asPlayer(host))).toBeNull();
  });

  it('accepte toutes les entrées quand le service de tours est inactif', () => {
    room.turnPlayerId = null;
    expect(state('controller:input', { c: 'jump', k: 'down' }, asPlayer(guest))).toBeNull();
  });

  it('refuse de donner le tour à un joueur absent', () => {
    expect(state('game:turn', { playerId: 'inconnu' }, asConsole())).toMatchObject({
      code: 'invalid-state',
    });
  });
});

describe('règle 7 : gestion réservée à l’hôte et à la console', () => {
  const management = [
    'game:select',
    'game:launch',
    'game:pause',
    'game:resume',
    'game:quit',
  ] as const;

  it('refuse les actions de gestion d’un joueur qui n’est pas l’hôte', () => {
    for (const type of management) {
      expect(checkRights(type, asPlayer(guest))).toMatchObject({ code: 'forbidden' });
    }
  });

  it('accepte les actions de gestion de l’hôte et de la console', () => {
    for (const type of management) {
      expect(checkRights(type, asPlayer(host))).toBeNull();
      expect(checkRights(type, asConsole())).toBeNull();
    }
  });
});

describe('étape 6 : filtrage des textes', () => {
  const textLayout = layoutSchema.parse({
    id: 'quiz',
    portrait: {
      columns: 1,
      rows: 2,
      positions: { answer: { x: 0, y: 0, w: 1, h: 1 }, sketch: { x: 0, y: 1, w: 1, h: 1 } },
    },
    components: [
      { id: 'answer', kind: 'text', label, maxLength: 40 },
      { id: 'sketch', kind: 'drawing', label },
    ],
  });

  it('nettoie le pseudo et refuse un pseudo injurieux', () => {
    const join = { code: room.code, nickname: 'Zo\u200bé', avatar, simulated: false };
    const sender = { room: undefined, playerId: undefined };
    expect(filterPayload('room:join', join, sender)).toEqual({
      ok: true,
      payload: { ...join, nickname: 'Zoé' },
    });
    expect(filterPayload('room:join', { ...join, nickname: 'connard' }, sender)).toMatchObject({
      ok: false,
      error: { code: 'nickname-rejected' },
    });
  });

  it('masque les mots interdits d’une saisie de texte', () => {
    room.layouts.set(guest, textLayout);
    const input = { c: 'answer', k: 'submit', d: 'quel connard' } as const;
    expect(filterPayload('controller:input', input, asPlayer(guest))).toEqual({
      ok: true,
      payload: { ...input, d: 'quel ***' },
    });
  });

  it('refuse une saisie vide une fois nettoyée', () => {
    room.layouts.set(guest, textLayout);
    const input = { c: 'answer', k: 'submit', d: '\u200b' } as const;
    expect(filterPayload('controller:input', input, asPlayer(guest))).toMatchObject({
      ok: false,
      error: { code: 'invalid-payload' },
    });
  });

  it('filtre aussi la description d’un dessin', () => {
    room.layouts.set(guest, textLayout);
    const input = { c: 'sketch', k: 'submit', d: 'un gros con' } as const;
    expect(filterPayload('controller:input', input, asPlayer(guest))).toMatchObject({
      payload: { d: 'un gros ***' },
    });
  });

  it('laisse les autres entrées sans changement', () => {
    const input = { c: 'jump', k: 'down' } as const;
    expect(filterPayload('controller:input', input, asPlayer(guest))).toEqual({
      ok: true,
      payload: input,
    });
  });
});
