import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCESSIBILITY_OPTIONS, accessibilityOptionsSchema } from './common.ts';
import {
  clientMessages,
  responses,
  serverMessages,
  type ClientMessageType,
  type ServerMessageType,
} from './messages.ts';

const player = {
  playerId: 'p1',
  nickname: 'Zoé',
  avatar: { type: 'preset', id: 'robot-01' },
  color: 3,

  shape: 3,
  status: 'connected',
  simulated: false,
};
const layout = {
  id: 'main',
  landscape: { columns: 1, rows: 1, positions: { jump: { x: 0, y: 0, w: 1, h: 1 } } },
  components: [{ id: 'jump', kind: 'button', label: { fr: 'Sauter', en: 'Jump' } }],
};
const accessibility = {
  colorblindMode: 'none',
  textSize: 'large',
  slowMode: false,
  soundCaptions: true,
  noFlashing: true,
  noVibration: false,
  gestureButtons: false,
};

type Fixture = { valid: unknown; invalid: unknown };

const clientFixtures: Record<ClientMessageType, Fixture> = {
  'room:create': { valid: { locale: 'fr' }, invalid: { locale: 'de' } },
  'room:resume-console': {
    valid: { code: '48271593', consoleToken: 'tok' },
    invalid: { code: '4827 1593', consoleToken: 'tok' },
  },
  'room:join': {
    valid: { code: '48271593', nickname: 'Zoé', avatar: player.avatar, simulated: false },
    invalid: { code: '48271593', nickname: 'Z', avatar: player.avatar, simulated: false },
  },
  'room:resume': {
    valid: { code: '48271593', sessionToken: 'tok' },
    invalid: { code: '48271593' },
  },
  'room:leave': { valid: {}, invalid: null },
  'room:kick': { valid: { playerId: 'p2' }, invalid: { playerId: '' } },
  'room:transfer-host': { valid: { playerId: 'p2' }, invalid: {} },
  'room:dev-mode': { valid: { enabled: true }, invalid: { enabled: 'oui' } },
  'game:select': { valid: { gameId: 'demo-game' }, invalid: { gameId: 'Demo Game' } },
  'game:propose': { valid: { gameId: null }, invalid: { gameId: 'Demo Game' } },
  'game:launch': { valid: {}, invalid: 'go' },
  'game:import': {
    valid: { url: 'https://github.com/org/emoji-arc' },
    invalid: { url: 'https://gitlab.com/org/emoji-arc' },
  },
  'game:load-local': {
    valid: { url: 'http://localhost:5175' },
    invalid: { url: 'http://192.168.1.20:5175' },
  },
  'game:set-controller': {
    valid: { target: 'all', layout },
    invalid: { target: [], layout },
  },
  'game:component-state': {
    valid: { target: ['p1'], component: 'jump', state: 'disabled' },
    invalid: { target: 'all', component: 'jump', state: 'hidden' },
  },
  'controller:input': {
    valid: { c: 'aim', k: 'move', d: [0.5, -1] },
    invalid: { c: 'aim', k: 'wiggle' },
  },
  'game:private': {
    valid: { playerId: 'p1', component: 'hand', value: ['c1', 'c2'] },
    invalid: { playerId: 'p1', value: 1 },
  },
  'game:haptics': {
    valid: { playerId: 'p1', pattern: [100, 50, 100] },
    invalid: { playerId: 'p1', pattern: [100, 99999] },
  },
  'game:turn': { valid: { playerId: 'p1' }, invalid: { playerId: 1 } },
  'game:pause': { valid: {}, invalid: [] },
  'game:resume': { valid: {}, invalid: 0 },
  'game:quit': { valid: {}, invalid: null },
  'game:end': {
    valid: { results: [{ playerId: 'p1', score: 120, rank: 1 }] },
    invalid: { results: [{ playerId: 'p1', score: 120, rank: 0 }] },
  },
  'game:achievement': {
    valid: { playerId: 'p1', achievementId: 'first-blood' },
    invalid: { playerId: 'p1' },
  },
  'game:crashed': { valid: { reason: 'boucle bloquée' }, invalid: { reason: 'x'.repeat(201) } },
  'player:accessibility': {
    valid: { options: accessibility },
    invalid: { options: { ...accessibility, textSize: 'huge' } },
  },
  'chat:send': { valid: { text: ' Salut ! ' }, invalid: { text: 'x'.repeat(201) } },
  'player:profile': { valid: { color: 3, shape: 9 }, invalid: { color: 8 } },
  'net:ping': { valid: { clientTime: 1000, rtt: 12.5 }, invalid: { clientTime: 1000, rtt: -1 } },
};

const serverFixtures: Record<ServerMessageType, Fixture> = {
  'room:state': {
    valid: {
      players: [player],
      hostPlayerId: 'p1',
      state: 'lobby',
      currentGameId: null,
      proposals: [{ playerId: 'p1', gameId: 'demo' }],
      paused: false,
      devMode: false,
    },
    invalid: {
      players: [player],
      hostPlayerId: 'p1',
      state: 'paused',
      currentGameId: null,
      proposals: [],
      paused: false,
      devMode: false,
    },
  },
  'room:player-joined': { valid: { player }, invalid: { player: { ...player, color: 8 } } },
  'chat:message': {
    valid: { messageId: 'm1', playerId: 'p1', text: 'Salut !', t: 1234 },
    invalid: { messageId: 'm1', playerId: 'p1', text: '', t: 1234 },
  },
  'room:player-disconnected': { valid: { playerId: 'p1' }, invalid: {} },
  'room:player-resumed': { valid: { playerId: 'p1' }, invalid: { playerId: null } },
  'room:player-left': {
    valid: { playerId: 'p1', reason: 'kicked' },
    invalid: { playerId: 'p1', reason: 'bored' },
  },
  'room:host-changed': { valid: { hostPlayerId: 'p2' }, invalid: { hostPlayerId: null } },
  'room:closed': { valid: { reason: 'inactive' }, invalid: { reason: 'crash' } },
  'game:started': {
    valid: {
      gameId: 'demo-game',
      matchId: 'm1',
      source: 'platform',
      url: '/games/demo-game/index.html',
    },
    invalid: { gameId: 'demo-game', matchId: 'm1', source: 'unknown', url: '/games/demo-game/' },
  },
  'game:local-requested': {
    valid: { url: 'http://127.0.0.1:5175/' },
    invalid: { url: 'https://example.com/' },
  },
  'controller:layout': {
    valid: { layout },
    invalid: {
      layout: {
        ...layout,
        landscape: { columns: 1, rows: 1, positions: { jump: { x: 1, y: 0, w: 1, h: 1 } } },
      },
    },
  },
  'game:input': {
    valid: { playerId: 'p1', c: 'jump', k: 'down', t: 1234 },
    invalid: { c: 'jump', k: 'down', t: 1234 },
  },
  'controller:private': {
    valid: { component: 'hand', value: { cards: [] } },
    invalid: { component: 'Hand Cards' },
  },
  'controller:component-state': {
    valid: { component: 'jump', state: 'highlighted' },
    invalid: { component: 'jump' },
  },
  'controller:haptics': { valid: { pattern: [200] }, invalid: { pattern: [] } },
  'room:accessibility': {
    valid: { playerId: 'p1', options: accessibility },
    invalid: { playerId: 'p1', options: {} },
  },
  'net:pong': {
    valid: { clientTime: 1000, serverTime: 1010 },
    invalid: { clientTime: 1000 },
  },
  'net:latency': {
    valid: { playerId: 'p1', rtt: 8, serverMs: 0.2 },
    invalid: { playerId: 'p1', rtt: 8 },
  },
  error: {
    valid: { code: 'rate-limited', message: 'Trop de messages.' },
    invalid: { code: 'oops', message: 'Inconnu.' },
  },
};

function checkFixtures(
  schemas: Record<string, { safeParse: (v: unknown) => { success: boolean } }>,
  fixtures: Record<string, Fixture>,
) {
  it('a un exemple pour chaque type de message', () => {
    expect(Object.keys(fixtures).sort()).toEqual(Object.keys(schemas).sort());
  });

  for (const [type, { valid, invalid }] of Object.entries(fixtures)) {
    it(`accepte un ${type} valide et refuse un ${type} invalide`, () => {
      const schema = schemas[type];
      expect(schema?.safeParse(valid).success).toBe(true);
      expect(schema?.safeParse(invalid).success).toBe(false);
    });
  }
}

describe('messages de la console et des manettes vers le serveur', () => {
  checkFixtures(clientMessages, clientFixtures);
});

describe('messages du serveur vers les clients', () => {
  checkFixtures(serverMessages, serverFixtures);
});

describe('réponses aux demandes', () => {
  it('valide la réponse de room:create', () => {
    expect(
      responses['room:create'].safeParse({ code: '48271593', consoleToken: 't' }).success,
    ).toBe(true);
    expect(responses['room:create'].safeParse({ code: '4827' }).success).toBe(false);
  });

  it('valide la réponse de room:join', () => {
    const data = { playerId: 'p1', sessionToken: 't', isHost: true };
    expect(responses['room:join'].safeParse(data).success).toBe(true);
    expect(responses['room:join'].safeParse({ ...data, isHost: 'yes' }).success).toBe(false);
  });
});

describe('disposition de manette', () => {
  it('garde les options propres au composant', () => {
    const answer = {
      id: 'answer',
      kind: 'text',
      label: { fr: 'Réponse', en: 'Answer' },
      maxLength: 20,
    };
    const parsed = serverMessages['controller:layout'].parse({
      layout: {
        ...layout,
        components: [answer],
        landscape: { columns: 1, rows: 1, positions: { answer: { x: 0, y: 0, w: 1, h: 1 } } },
      },
    });
    expect(parsed.layout.components[0]).toHaveProperty('maxLength', 20);
  });

  it('refuse un composant sans nom en anglais', () => {
    const component = { ...layout.components[0], label: { fr: 'Sauter' } };
    const result = serverMessages['controller:layout'].safeParse({
      layout: { ...layout, components: [component] },
    });
    expect(result.success).toBe(false);
  });
});

describe("options d'accessibilité par défaut", () => {
  it('respectent le schéma et désactivent tout', () => {
    expect(accessibilityOptionsSchema.parse(DEFAULT_ACCESSIBILITY_OPTIONS)).toEqual({
      colorblindMode: 'none',
      textSize: 'normal',
      slowMode: false,
      soundCaptions: false,
      noFlashing: false,
      noVibration: false,
      gestureButtons: false,
    });
  });

  it('désactivent les boutons fléchés dans les réglages enregistrés avant eux', () => {
    const { gestureButtons, ...older } = DEFAULT_ACCESSIBILITY_OPTIONS;
    expect(gestureButtons).toBe(false);
    expect(accessibilityOptionsSchema.parse({ ...older, slowMode: true })).toEqual({
      ...DEFAULT_ACCESSIBILITY_OPTIONS,
      slowMode: true,
    });
  });
});
