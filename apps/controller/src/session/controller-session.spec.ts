import { DEFAULT_ACCESSIBILITY_OPTIONS, NET_PING_INTERVAL_MS } from '@capslock/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../i18n/fr';
import {
  AVATAR,
  PING_TIMEOUT_MS,
  SERVER_TIMEOUT_MS,
  createControllerSession,
} from './controller-session';
import { ACCESSIBILITY_STORAGE_KEY } from '../accessibility/accessibility-options';
import { FakeSocket, MemoryStorage } from './fake-socket';
import { SESSION_STORAGE_KEY, readSession, writeSession } from './session-storage';

const CODE = '12345678';
const joined = { ok: true, data: { playerId: 'p1', sessionToken: 'token-1', isHost: true } };

const player = {
  playerId: 'p1',
  nickname: 'Zoé',
  avatar: AVATAR,
  color: 2,

  shape: 2,
  status: 'connected',
  simulated: false,
};

const layout = {
  id: 'main',
  portrait: { columns: 1, rows: 1, positions: { jump: { x: 0, y: 0, w: 1, h: 1 } } },
  components: [{ id: 'jump', kind: 'button', label: { fr: 'Sauter', en: 'Jump' } }],
};

function roomState(state: 'lobby' | 'in-game' | 'results') {
  return {
    players: [player],
    hostPlayerId: 'p1',
    state,
    currentGameId: null,
    proposals: [],
    paused: false,
    devMode: false,
  };
}

let socket: FakeSocket;
let storage: MemoryStorage;
let preferences: MemoryStorage;

const onHaptics = vi.fn();

function setup(initialCode = '') {
  return createControllerSession({ socket, storage, preferences, initialCode, onHaptics });
}

beforeEach(() => {
  socket = new FakeSocket();
  storage = new MemoryStorage();
  preferences = new MemoryStorage();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('rejoindre un salon', () => {
  it('préremplit le code lu dans le QR code', () => {
    const session = setup('1234 5678');
    expect(session.code.value).toBe(CODE);
    expect(session.phase.value).toBe('join');
  });

  it('dit au serveur qu’une manette du simulateur est simulée', async () => {
    socket.answer = () => joined;
    const session = createControllerSession({ socket, storage, preferences, simulated: true });
    session.start();
    await session.join(CODE, 'Robot');
    expect(socket.sent[0]).toMatchObject({ type: 'room:join', payload: { simulated: true } });
  });

  it("envoie room:join avec l'avatar unique et range le jeton", async () => {
    socket.answer = () => joined;
    const session = setup();
    session.start();

    expect(await session.join('1234 5678', '  Zoé ')).toBe(true);

    expect(socket.sent).toEqual([
      {
        v: 1,
        type: 'room:join',
        payload: { code: CODE, nickname: 'Zoé', avatar: AVATAR, simulated: false },
      },
      {
        v: 1,
        type: 'player:accessibility',
        payload: { options: DEFAULT_ACCESSIBILITY_OPTIONS },
      },
    ]);
    expect(readSession(storage)).toEqual({ code: CODE, sessionToken: 'token-1' });
    expect(session.phase.value).toBe('joined');
    expect(session.isHost.value).toBe(true);
  });

  it('refuse un code incomplet sans rien envoyer', async () => {
    const session = setup();
    expect(await session.join('1234', 'Zoé')).toBe(false);
    expect(session.error.value).toBe(t.join.invalidCode);
    expect(socket.sent).toEqual([]);
  });

  it('refuse un pseudo trop court sans rien envoyer', async () => {
    const session = setup();
    expect(await session.join(CODE, ' Z ')).toBe(false);
    expect(session.error.value).toBe(t.join.invalidNickname);
    expect(socket.sent).toEqual([]);
  });

  it("affiche l'erreur du serveur et reste sur l'écran pour rejoindre", async () => {
    socket.answer = () => ({
      ok: false,
      error: { code: 'room-not-found', message: 'Aucun salon ouvert.' },
    });
    const session = setup();
    expect(await session.join(CODE, 'Zoé')).toBe(false);
    expect(session.error.value).toBe('Aucun salon ouvert.');
    expect(session.phase.value).toBe('join');
    expect(storage.items.has(SESSION_STORAGE_KEY)).toBe(false);
  });

  it('signale une réponse illisible', async () => {
    socket.answer = () => ({ ok: true });
    const session = setup();
    expect(await session.join(CODE, 'Zoé')).toBe(false);
    expect(session.error.value).toBe(t.notices.unreadable);
  });

  it('abandonne quand le serveur ne répond pas', async () => {
    vi.useFakeTimers();
    socket.connect();
    socket.emitWithAck = () => new Promise(() => {});
    const session = setup();
    const result = session.join(CODE, 'Zoé');
    await vi.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS);
    expect(await result).toBe(false);
    expect(session.error.value).toBe(t.notices.noAnswer);
    expect(session.phase.value).toBe('join');
  });

  it('abandonne quand la connexion au serveur échoue', async () => {
    vi.useFakeTimers();
    socket.connectOnRequest = false;
    const session = setup();
    const result = session.join(CODE, 'Zoé');
    await vi.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS);
    expect(await result).toBe(false);
    expect(session.error.value).toBe(t.notices.noAnswer);
  });

  it("reprend la session gardée au lieu d'en créer une autre", async () => {
    writeSession(storage, { code: CODE, sessionToken: 'token-1' });
    socket.answer = () => joined;
    socket.connect();
    const session = setup();
    expect(await session.join(CODE, 'Zoé')).toBe(true);
    expect(socket.sent.map((m) => m.type)).toEqual(['room:resume', 'player:accessibility']);
  });

  it('rejoint de nouveau quand la session gardée a expiré', async () => {
    writeSession(storage, { code: CODE, sessionToken: 'token-old' });
    socket.answer = ({ type }) =>
      type === 'room:resume'
        ? { ok: false, error: { code: 'unauthorized', message: 'Session inconnue.' } }
        : joined;
    socket.connect();
    const session = setup();
    expect(await session.join(CODE, 'Zoé')).toBe(true);
    expect(socket.sent.map((m) => m.type)).toEqual([
      'room:resume',
      'room:join',
      'player:accessibility',
    ]);
    expect(readSession(storage)?.sessionToken).toBe('token-1');
  });
});

describe('reprise de la session', () => {
  it('envoie room:resume au chargement quand un jeton est gardé', async () => {
    writeSession(storage, { code: CODE, sessionToken: 'token-1' });
    socket.answer = () => joined;
    const session = setup(CODE);
    session.start();
    expect(session.phase.value).toBe('resuming');
    await vi.waitFor(() => expect(session.phase.value).toBe('joined'));
    expect(socket.sent[0]).toEqual({
      v: 1,
      type: 'room:resume',
      payload: { code: CODE, sessionToken: 'token-1' },
    });
  });

  it('ignore le jeton gardé quand le QR code donne un autre salon', () => {
    writeSession(storage, { code: CODE, sessionToken: 'token-1' });
    const session = setup('87654321');
    session.start();
    expect(session.phase.value).toBe('join');
    expect(socket.sent).toEqual([]);
  });

  it('renvoie à l’écran pour rejoindre quand le serveur refuse la reprise', async () => {
    writeSession(storage, { code: CODE, sessionToken: 'token-1' });
    socket.answer = () => ({ ok: false, error: { code: 'unauthorized', message: 'Expirée.' } });
    const session = setup();
    session.start();
    await vi.waitFor(() => expect(session.phase.value).toBe('join'));
    expect(session.notice.value).toBe(t.notices.sessionLost);
    expect(storage.items.has(SESSION_STORAGE_KEY)).toBe(false);
  });

  it('garde le jeton quand le serveur ne répond pas à la reprise', async () => {
    vi.useFakeTimers();
    writeSession(storage, { code: CODE, sessionToken: 'token-1' });
    socket.emitWithAck = () => new Promise(() => {});
    const session = setup();
    session.start();
    await vi.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS);
    expect(session.phase.value).toBe('join');
    expect(readSession(storage)).not.toBeNull();
  });

  it('envoie room:resume après une coupure du réseau', async () => {
    socket.answer = () => joined;
    const session = setup();
    await session.join(CODE, 'Zoé');
    socket.drop('transport close');
    expect(session.connected.value).toBe(false);

    socket.connect();
    await vi.waitFor(() => expect(socket.sent.at(-1)?.type).toBe('room:resume'));
    expect(session.connected.value).toBe(true);
    expect(session.phase.value).toBe('joined');
  });

  it('passe en manette remplacée quand un autre onglet reprend la session', async () => {
    socket.answer = () => joined;
    const session = setup();
    await session.join(CODE, 'Zoé');
    socket.drop('io server disconnect');
    expect(session.phase.value).toBe('replaced');

    socket.sent = [];
    session.retry();
    await vi.waitFor(() => expect(session.phase.value).toBe('joined'));
    expect(socket.sent[0]?.type).toBe('room:resume');
  });

  it('ne fait rien quand on demande de reprendre une manette active', () => {
    const session = setup();
    session.retry();
    expect(session.phase.value).toBe('join');
  });
});

describe('messages du serveur', () => {
  async function joinedSession() {
    socket.answer = () => joined;
    const session = setup();
    await session.join(CODE, 'Zoé');
    return session;
  }

  it('suit le jeu choisi, la pause et le mode développeur', async () => {
    const session = await joinedSession();
    socket.receive('room:state', {
      ...roomState('in-game'),
      currentGameId: 'demo',
      paused: true,
      devMode: true,
    });
    expect(session.currentGameId.value).toBe('demo');
    expect(session.paused.value).toBe(true);
    expect(session.devMode.value).toBe(true);
    socket.receive('room:closed', { reason: 'inactive' });
    expect(session.devMode.value).toBe(false);
    expect(session.currentGameId.value).toBeNull();
  });

  it("envoie une commande d'hôte et rend le refus du serveur", async () => {
    const session = await joinedSession();
    socket.answer = () => ({ ok: true, data: {} });
    expect(await session.command('room:dev-mode', { enabled: true })).toBeNull();
    expect(socket.sent.at(-1)).toEqual({
      v: 1,
      type: 'room:dev-mode',
      payload: { enabled: true },
    });
    socket.answer = () => ({ ok: false, error: { code: 'forbidden', message: 'Non.' } });
    expect(await session.command('game:launch', {})).toBe('Non.');
    socket.answer = () => 'illisible';
    expect(await session.command('game:pause', {})).toBe('Réponse du serveur illisible.');
    socket.drop('transport close');
    expect(await session.command('game:resume', {})).toBe(
      'Connexion perdue. Reconnexion en cours…',
    );
  });

  it("dit quand le serveur ne répond pas à une commande d'hôte", async () => {
    const session = await joinedSession();
    vi.useFakeTimers();
    socket.answer = () => new Promise(() => undefined);
    const pending = session.command('game:launch', {});
    await vi.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS);
    expect(await pending).toBe("Le serveur n'a pas répondu. Réessaie.");
  });

  it('garde les messages du chat avec le pseudo et l’avatar de l’auteur', async () => {
    const session = await joinedSession();
    socket.receive('room:state', roomState('lobby'));
    socket.receive('chat:message', { messageId: 'm1', playerId: 'p1', text: 'Salut', t: 1 });
    socket.receive('chat:message', { messageId: 'm2', playerId: 'absent', text: 'Hop', t: 2 });
    expect(session.chat.value).toEqual([
      {
        messageId: 'm1',
        playerId: 'p1',
        nickname: player.nickname,
        color: player.color,
        shape: player.shape,
        text: 'Salut',
      },
    ]);
    socket.receive('room:closed', { reason: 'inactive' });
    expect(session.chat.value).toEqual([]);
  });

  it('suit les propositions de jeux', async () => {
    const session = await joinedSession();
    const proposals = [{ playerId: 'p1', gameId: 'demo' }];
    socket.receive('room:state', { ...roomState('lobby'), proposals });
    expect(session.proposals.value).toEqual(proposals);
    socket.receive('room:closed', { reason: 'inactive' });
    expect(session.proposals.value).toEqual([]);
  });

  it("met à jour les joueurs et l'hôte avec room:state", async () => {
    const session = await joinedSession();
    socket.receive('room:state', { ...roomState('lobby'), hostPlayerId: 'p2' });
    expect(session.players.value).toEqual([player]);
    expect(session.hostPlayerId.value).toBe('p2');
    expect(session.isHost.value).toBe(false);
  });

  it('affiche la disposition reçue par controller:layout', async () => {
    const session = await joinedSession();
    socket.receive('room:state', roomState('in-game'));
    socket.receive('controller:layout', { layout });
    expect(session.layout.value).toEqual(layout);
  });

  it('oublie la disposition à la fin de la partie', async () => {
    const session = await joinedSession();
    socket.receive('controller:layout', { layout });
    socket.receive('room:state', roomState('results'));
    expect(session.layout.value).toBeNull();
    expect(session.roomState.value).toBe('results');
  });

  it('transmet le motif de vibration reçu', async () => {
    await joinedSession();
    socket.receive('controller:haptics', { pattern: [100, 50, 100] });
    expect(onHaptics).toHaveBeenCalledWith([100, 50, 100]);
  });

  it("suit le changement d'hôte", async () => {
    const session = await joinedSession();
    socket.receive('room:host-changed', { hostPlayerId: 'p9' });
    expect(session.hostPlayerId.value).toBe('p9');
  });

  it('revient à l’écran pour rejoindre quand le joueur est exclu', async () => {
    const session = await joinedSession();
    socket.receive('room:player-left', { playerId: 'p1', reason: 'kicked' });
    expect(session.phase.value).toBe('join');
    expect(session.notice.value).toBe(t.notices.kicked);
    expect(storage.items.has(SESSION_STORAGE_KEY)).toBe(false);
  });

  it('prévient le joueur quand sa place a expiré', async () => {
    const session = await joinedSession();
    socket.receive('room:player-left', { playerId: 'p1', reason: 'timeout' });
    expect(session.notice.value).toBe(t.notices.expired);
  });

  it("ignore le départ d'un autre joueur", async () => {
    const session = await joinedSession();
    socket.receive('room:player-left', { playerId: 'p2', reason: 'left' });
    expect(session.phase.value).toBe('joined');
  });

  it('revient à l’écran pour rejoindre quand le salon ferme', async () => {
    const session = await joinedSession();
    socket.receive('room:closed', { reason: 'console-gone' });
    expect(session.phase.value).toBe('join');
    expect(session.notice.value).toBe(t.notices.closed);
    expect(session.code.value).toBe(CODE);
  });

  it("affiche le message d'un refus du serveur", async () => {
    const session = await joinedSession();
    socket.receive('error', { code: 'rate-limited', message: 'Ralentis.' });
    expect(session.error.value).toBe('Ralentis.');
  });

  it('ignore un message invalide', async () => {
    const session = await joinedSession();
    socket.receive('room:state', { players: 'personne' });
    expect(session.players.value).toEqual([]);
  });
});

describe('vérification au retour au premier plan', () => {
  it('reconnecte une socket coupée', async () => {
    const session = setup();
    await session.checkConnection();
    expect(socket.connected).toBe(true);
  });

  it('garde une socket qui répond au ping', async () => {
    socket.connect();
    socket.emit = (_event, message) => {
      socket.sent.push(message);
      socket.receive('net:pong', { clientTime: 1, serverTime: 2 });
    };
    const disconnect = vi.spyOn(socket, 'disconnect');
    const session = setup();
    await session.checkConnection();
    expect(socket.sent[0]?.type).toBe('net:ping');
    expect(disconnect).not.toHaveBeenCalled();
  });

  it('relance une socket qui ne répond plus', async () => {
    vi.useFakeTimers();
    socket.connect();
    const disconnect = vi.spyOn(socket, 'disconnect');
    const session = setup();
    const check = session.checkConnection();
    await vi.advanceTimersByTimeAsync(PING_TIMEOUT_MS);
    await check;
    expect(disconnect).toHaveBeenCalled();
    expect(socket.connected).toBe(true);
  });

  it('ne reconnecte pas une manette remplacée', async () => {
    socket.answer = () => joined;
    const session = setup();
    await session.join(CODE, 'Zoé');
    socket.drop('io server disconnect');
    await session.checkConnection();
    expect(socket.connected).toBe(false);
  });

  it('coupe la socket à la fermeture de la page', () => {
    socket.connect();
    setup().stop();
    expect(socket.connected).toBe(false);
  });
});

describe('entrées et messages privés', () => {
  async function playing() {
    socket.answer = () => joined;
    const session = setup();
    await session.join(CODE, 'Zoé');
    socket.receive('room:state', roomState('in-game'));
    socket.receive('controller:layout', { layout });
    socket.sent = [];
    return session;
  }

  it('envoie controller:input au format court', async () => {
    const session = await playing();
    session.sendInput('jump', 'down');
    session.sendInput('move', 'down', 'left');
    expect(socket.sent).toEqual([
      { v: 1, type: 'controller:input', payload: { c: 'jump', k: 'down' } },
      { v: 1, type: 'controller:input', payload: { c: 'move', k: 'down', d: 'left' } },
    ]);
  });

  it("n'envoie rien sans disposition ou sans connexion", async () => {
    const session = await playing();
    socket.drop('transport close');
    session.sendInput('jump', 'down');
    socket.connect();
    socket.sent = [];
    socket.receive('room:state', roomState('lobby'));
    session.sendInput('jump', 'down');
    expect(socket.sent).toEqual([]);
  });

  it('garde la valeur de chaque composant d’affichage', async () => {
    const session = await playing();
    socket.receive('controller:private', { component: 'info', value: 'À toi' });
    socket.receive('controller:private', { component: 'hand', value: [] });
    expect(session.privateValues.value).toEqual({ info: 'À toi', hand: [] });
  });

  it('oublie les valeurs privées quand la disposition change', async () => {
    const session = await playing();
    socket.receive('controller:private', { component: 'info', value: 'À toi' });
    socket.receive('controller:layout', { layout });
    expect(session.privateValues.value).toEqual({});
  });

  it('change l’état d’un composant sans nouvelle disposition', async () => {
    const session = await playing();
    socket.receive('controller:component-state', { component: 'jump', state: 'disabled' });
    expect(session.layout.value?.components[0]).toMatchObject({ id: 'jump', state: 'disabled' });
    socket.receive('controller:component-state', { component: 'ghost', state: 'disabled' });
    expect(session.layout.value?.components).toHaveLength(1);
  });
});

describe("options d'accessibilité", () => {
  const options = {
    ...DEFAULT_ACCESSIBILITY_OPTIONS,
    textSize: 'large',
    noVibration: true,
  } as const;

  it('reprend les options gardées dans les préférences', () => {
    preferences.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(options));
    expect(setup().accessibility.value).toEqual(options);
  });

  it('garde et envoie les options à chaque changement', async () => {
    socket.answer = () => joined;
    const session = setup();
    await session.join(CODE, 'Zoé');
    socket.sent = [];
    session.setAccessibility(options);
    expect(socket.sent).toEqual([{ v: 1, type: 'player:accessibility', payload: { options } }]);
    expect(JSON.parse(preferences.getItem(ACCESSIBILITY_STORAGE_KEY)!)).toEqual(options);
  });

  it("garde les options sans les envoyer hors d'un salon", () => {
    const session = setup();
    session.setAccessibility(options);
    expect(socket.sent).toEqual([]);
    expect(session.accessibility.value).toEqual(options);
  });

  it('refuse des options invalides', () => {
    const session = setup();
    session.setAccessibility({ ...options, textSize: 'huge' } as never);
    expect(session.accessibility.value).toEqual(DEFAULT_ACCESSIBILITY_OPTIONS);
  });

  it('renvoie les options gardées après room:resume', async () => {
    preferences.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(options));
    writeSession(storage, { code: CODE, sessionToken: 'token-1' });
    socket.answer = () => joined;
    const session = setup(CODE);
    session.start();
    await vi.waitFor(() => expect(session.phase.value).toBe('joined'));
    expect(socket.sent[1]).toEqual({ v: 1, type: 'player:accessibility', payload: { options } });
  });
});

describe('mesure de la latence', () => {
  const pings = () => socket.sent.filter(({ type }) => type === 'net:ping');

  it('envoie net:ping toutes les 2 s et renvoie le dernier aller-retour', async () => {
    vi.useFakeTimers({ now: 10_000 });
    const session = setup();
    session.start();
    await vi.advanceTimersByTimeAsync(NET_PING_INTERVAL_MS);
    expect(pings()).toEqual([{ v: 1, type: 'net:ping', payload: { clientTime: 12_000 } }]);

    await vi.advanceTimersByTimeAsync(30);
    socket.receive('net:pong', { clientTime: 12_000, serverTime: 12_010 });
    await vi.advanceTimersByTimeAsync(NET_PING_INTERVAL_MS - 30);
    expect(pings()[1]).toEqual({
      v: 1,
      type: 'net:ping',
      payload: { clientTime: 14_000, rtt: 30 },
    });
  });

  it('arrête les pings quand la socket est coupée', async () => {
    vi.useFakeTimers();
    const session = setup();
    session.start();
    socket.drop('transport close');
    await vi.advanceTimersByTimeAsync(NET_PING_INTERVAL_MS * 2);
    expect(pings()).toEqual([]);
  });

  it('signale chaque entrée envoyée avec l’heure de l’appui', async () => {
    vi.useFakeTimers({ now: 5000 });
    const onInputSent = vi.fn();
    socket.answer = () => joined;
    const session = createControllerSession({ socket, storage, preferences, onInputSent });
    await session.join(CODE, 'Zoé');
    socket.receive('room:state', roomState('in-game'));
    socket.receive('controller:layout', { layout });
    session.sendInput('jump', 'down');
    expect(onInputSent).toHaveBeenCalledWith({ playerId: 'p1', c: 'jump', k: 'down', time: 5000 });
  });
});
