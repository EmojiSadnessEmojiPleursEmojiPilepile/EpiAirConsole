import {
  NICKNAME_MAX_LENGTH,
  accessibilityOptionsSchema,
  type AccessibilityOptions,
  NICKNAME_MIN_LENGTH,
  NET_DURATION_MAX_MS,
  NET_PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  ackSchema,
  parseServerMessage,
  withComponentState,
  responses,
  type ClientPayload,
  type Layout,
  type PublicPlayer,
  type ServerMessage,
  type ServerPayload,
} from '@capslock/protocol';
import { computed, ref } from 'vue';
import { readAccessibility, writeAccessibility } from '../accessibility/accessibility-options';
import { t } from '../i18n/fr';
import { isRoomCode, normalizeRoomCode } from './room-code';
import {
  clearSession,
  readSession,
  writeSession,
  type KeyValueStorage,
  type StoredSession,
} from './session-storage';

export const SERVER_TIMEOUT_MS = 5000;
// L'import télécharge l'archive depuis GitHub : le serveur répond plus tard.
export const IMPORT_TIMEOUT_MS = 60_000;
export const PING_TIMEOUT_MS = 3000;
// Avatar unique pour tous : la couleur du joueur le distingue (décision du 2026-12-08).
export const AVATAR = { type: 'preset', id: 'square' } as const;

const sessionAckSchema = ackSchema(responses['room:join']);
// Les commandes répondent { ok: true, data: {} }, comme room:resume-console.
const commandAckSchema = ackSchema(responses['room:resume-console']);
const TIMEOUT = Symbol('timeout');

// Partie de la socket Socket.IO utilisée par la session : un faux objet suffit dans les tests.
export interface SessionSocket {
  readonly connected: boolean;
  connect(): unknown;
  disconnect(): unknown;
  on(event: string, listener: (...args: never[]) => void): unknown;
  once(event: string, listener: () => void): unknown;
  emit(event: string, ...args: unknown[]): unknown;
  emitWithAck(event: string, ...args: unknown[]): Promise<unknown>;
}

export type SessionPhase = 'join' | 'joining' | 'resuming' | 'joined' | 'replaced';
type RoomState = ServerPayload<'room:state'>['state'];
export type ControllerInput = ClientPayload<'controller:input'>;
// Message du chat, avec l'auteur tel qu'il était à l'envoi : il reste lisible après son départ.
export interface ChatEntry {
  messageId: string;
  playerId: string;
  nickname: string;
  color: number;
  shape: number;
  text: string;
}
export const CHAT_HISTORY_LENGTH = 50;
// Commandes du menu d'hôte (protocole temps réel, section 9.3).
export type HostCommand =
  | 'game:select'
  | 'game:launch'
  | 'game:import'
  | 'game:load-local'
  | 'game:pause'
  | 'game:resume'
  | 'game:quit'
  | 'room:dev-mode'
  | 'room:kick'
  | 'room:transfer-host';
// Actions de tous les joueurs au lobby.
export type PlayerCommand = 'chat:send' | 'player:profile' | 'game:propose';
export type Proposal = ServerPayload<'room:state'>['proposals'][number];
export type SessionCommand = HostCommand | PlayerCommand;
type Entry = 'ok' | 'refused' | 'no-answer';

export interface SessionOptions {
  socket: SessionSocket;
  storage: KeyValueStorage;
  // Stockage durable des préférences (localStorage) : elles restent d'un salon à l'autre.
  preferences: KeyValueStorage;
  initialCode?: string;
  // Manette du simulateur de la console (ADR-0020).
  simulated?: boolean;
  // Motif de vibration envoyé par le jeu (déjà filtré par le serveur si « sans vibration »).
  onHaptics?: (pattern: number[]) => void;
  // Chaque entrée envoyée, avec l'heure de l'appui : le simulateur mesure ainsi la latence exacte.
  onInputSent?: (input: SentInput) => void;
}

export interface SentInput {
  playerId: string;
  c: string;
  k: ControllerInput['k'];
  time: number;
}

function later<T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMEOUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMEOUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMEOUT), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createControllerSession({
  socket,
  storage,
  preferences,
  initialCode = '',
  simulated = false,
  onHaptics,
  onInputSent,
}: SessionOptions) {
  const phase = ref<SessionPhase>('join');
  const connected = ref(socket.connected);
  const code = ref(normalizeRoomCode(initialCode));
  const playerId = ref<string | null>(null);
  const players = ref<PublicPlayer[]>([]);
  const hostPlayerId = ref<string | null>(null);
  const roomState = ref<RoomState>('lobby');
  const currentGameId = ref<string | null>(null);
  const proposals = ref<Proposal[]>([]);
  const paused = ref(false);
  const devMode = ref(false);
  const layout = ref<Layout | null>(null);
  // Valeurs des composants d'affichage, envoyées par le jeu (message privé).
  const privateValues = ref<Record<string, unknown>>({});
  const chat = ref<ChatEntry[]>([]);
  const accessibility = ref<AccessibilityOptions>(readAccessibility(preferences));
  const error = ref('');
  const notice = ref('');
  let pongWaiter: (() => void) | null = null;
  // Dernier aller-retour mesuré, renvoyé avec le ping suivant (protocole temps réel, section 7).
  let rtt: number | null = null;
  let pingTimer: ReturnType<typeof setInterval> | undefined;

  const isHost = computed(() => playerId.value !== null && playerId.value === hostPlayerId.value);

  function waitForConnection(): Promise<unknown> {
    if (socket.connected) return Promise.resolve();
    const opened = new Promise<void>((resolve) => socket.once('connect', resolve));
    socket.connect();
    return later(opened, SERVER_TIMEOUT_MS);
  }

  async function enter(
    type: 'room:join' | 'room:resume',
    payload: { code: string } & Record<string, unknown>,
  ): Promise<Entry> {
    const raw = await later(
      socket.emitWithAck('message', { v: PROTOCOL_VERSION, type, payload }),
      SERVER_TIMEOUT_MS,
    );
    if (raw === TIMEOUT) {
      error.value = t.notices.noAnswer;
      return 'no-answer';
    }
    const ack = sessionAckSchema.safeParse(raw);
    if (!ack.success) {
      error.value = t.notices.unreadable;
      return 'refused';
    }
    if (!ack.data.ok) {
      error.value = ack.data.error.message;
      return 'refused';
    }
    const { playerId: id, sessionToken, isHost: host } = ack.data.data;
    playerId.value = id;
    if (host) hostPlayerId.value = id;
    code.value = payload.code;
    writeSession(storage, { code: payload.code, sessionToken });
    phase.value = 'joined';
    error.value = '';
    notice.value = '';
    sendAccessibility();
    return 'ok';
  }

  async function resume(session: StoredSession): Promise<Entry> {
    const entry = await enter('room:resume', { ...session });
    // Sans réponse, la session est gardée : la reconnexion suivante la reprend.
    if (entry === 'refused') {
      clearSession(storage);
      reset(t.notices.sessionLost);
    } else if (entry === 'no-answer' && phase.value === 'resuming') {
      phase.value = 'join';
    }
    return entry;
  }

  // Une nouvelle disposition repart à vide : le jeu renvoie ses messages privés (resynchronisation).
  function setLayout(next: Layout | null): void {
    layout.value = next;
    privateValues.value = {};
  }

  // Format court { c, k, d } : un message par changement d'état, sans accusé de réception.
  function sendInput(component: string, kind: ControllerInput['k'], data?: unknown): void {
    if (!socket.connected || layout.value === null) return;
    const time = Date.now();
    const payload: ControllerInput =
      data === undefined ? { c: component, k: kind } : { c: component, k: kind, d: data };
    socket.emit('message', { v: PROTOCOL_VERSION, type: 'controller:input', payload });
    if (playerId.value !== null)
      onInputSent?.({ playerId: playerId.value, c: component, k: kind, time });
  }

  // Renvoie null si le serveur accepte, sinon le message à afficher.
  async function command<T extends SessionCommand>(
    type: T,
    payload: ClientPayload<T>,
  ): Promise<string | null> {
    if (!socket.connected) return t.connection.lost;
    const raw = await later(
      socket.emitWithAck('message', { v: PROTOCOL_VERSION, type, payload }),
      type === 'game:import' ? IMPORT_TIMEOUT_MS : SERVER_TIMEOUT_MS,
    );
    if (raw === TIMEOUT) return t.notices.noAnswer;
    const ack = commandAckSchema.safeParse(raw);
    if (!ack.success) return t.notices.unreadable;
    return ack.data.ok ? null : ack.data.error.message;
  }

  function sendAccessibility(): void {
    if (!socket.connected || playerId.value === null) return;
    socket.emit('message', {
      v: PROTOCOL_VERSION,
      type: 'player:accessibility',
      payload: { options: accessibility.value },
    });
  }

  function setAccessibility(options: AccessibilityOptions): void {
    const parsed = accessibilityOptionsSchema.safeParse(options);
    if (!parsed.success) return;
    accessibility.value = parsed.data;
    writeAccessibility(preferences, parsed.data);
    sendAccessibility();
  }

  function reset(message: string): void {
    playerId.value = null;
    players.value = [];
    hostPlayerId.value = null;
    roomState.value = 'lobby';
    currentGameId.value = null;
    proposals.value = [];
    paused.value = false;
    devMode.value = false;
    chat.value = [];
    setLayout(null);
    phase.value = 'join';
    notice.value = message;
  }

  function leaveRoom(message: string): void {
    clearSession(storage);
    reset(message);
  }

  async function join(codeInput: string, nicknameInput: string): Promise<boolean> {
    const roomCode = normalizeRoomCode(codeInput);
    const nickname = nicknameInput.trim();
    code.value = roomCode;
    notice.value = '';
    if (!isRoomCode(roomCode)) {
      error.value = t.join.invalidCode;
      return false;
    }
    if (nickname.length < NICKNAME_MIN_LENGTH || nickname.length > NICKNAME_MAX_LENGTH) {
      error.value = t.join.invalidNickname;
      return false;
    }
    phase.value = 'joining';
    if ((await waitForConnection()) === TIMEOUT) {
      error.value = t.notices.noAnswer;
      phase.value = 'join';
      return false;
    }
    const stored = readSession(storage);
    if (stored?.code === roomCode && (await resume(stored)) === 'ok') return true;
    phase.value = 'joining';
    const entry = await enter('room:join', {
      code: roomCode,
      nickname,
      avatar: AVATAR,
      simulated,
    });
    if (entry !== 'ok') phase.value = 'join';
    return entry === 'ok';
  }

  function onMessage(message: ServerMessage): void {
    switch (message.type) {
      case 'room:state':
        players.value = message.payload.players;
        hostPlayerId.value = message.payload.hostPlayerId;
        roomState.value = message.payload.state;
        currentGameId.value = message.payload.currentGameId;
        proposals.value = message.payload.proposals;
        paused.value = message.payload.paused;
        devMode.value = message.payload.devMode;
        if (message.payload.state !== 'in-game') setLayout(null);
        break;
      case 'controller:layout':
        setLayout(message.payload.layout);
        break;
      case 'controller:private':
        privateValues.value = {
          ...privateValues.value,
          [message.payload.component]: message.payload.value,
        };
        break;
      case 'controller:component-state':
        if (layout.value) {
          const { component, state } = message.payload;
          layout.value = withComponentState(layout.value, component, state) ?? layout.value;
        }
        break;
      case 'controller:haptics':
        onHaptics?.(message.payload.pattern);
        break;
      case 'chat:message': {
        const author = players.value.find((p) => p.playerId === message.payload.playerId);
        if (!author) break;
        const { messageId, playerId: authorId, text } = message.payload;
        const { nickname, color, shape } = author;
        const entry = { messageId, playerId: authorId, nickname, color, shape, text };
        chat.value = [...chat.value, entry].slice(-CHAT_HISTORY_LENGTH);
        break;
      }
      case 'room:host-changed':
        hostPlayerId.value = message.payload.hostPlayerId;
        break;
      case 'room:player-left':
        if (message.payload.playerId === playerId.value) {
          leaveRoom(message.payload.reason === 'kicked' ? t.notices.kicked : t.notices.expired);
        }
        break;
      case 'room:closed':
        leaveRoom(t.notices.closed);
        break;
      case 'net:pong':
        rtt = Math.min(NET_DURATION_MAX_MS, Math.max(0, Date.now() - message.payload.clientTime));
        pongWaiter?.();
        break;
      case 'error':
        error.value = message.payload.message;
        break;
    }
  }

  function ping(): void {
    const payload = rtt === null ? { clientTime: Date.now() } : { clientTime: Date.now(), rtt };
    socket.emit('message', { v: PROTOCOL_VERSION, type: 'net:ping', payload });
  }

  function stopPings(): void {
    clearInterval(pingTimer);
    pingTimer = undefined;
  }

  socket.on('connect', () => {
    connected.value = true;
    stopPings();
    pingTimer = setInterval(ping, NET_PING_INTERVAL_MS);
    const stored = readSession(storage);
    if (stored && (phase.value === 'resuming' || phase.value === 'joined')) void resume(stored);
  });

  socket.on('disconnect', (reason: string) => {
    connected.value = false;
    stopPings();
    // Le serveur coupe l'ancienne socket quand un autre onglet reprend la session.
    if (reason === 'io server disconnect' && phase.value === 'joined') phase.value = 'replaced';
  });

  socket.on('message', (raw: unknown) => {
    const parsed = parseServerMessage(raw);
    if (parsed.ok) onMessage(parsed.message);
  });

  function start(): void {
    const stored = readSession(storage);
    if (stored && (code.value === '' || stored.code === code.value)) {
      code.value = stored.code;
      phase.value = 'resuming';
    }
    socket.connect();
  }

  function retry(): void {
    if (phase.value !== 'replaced') return;
    phase.value = 'resuming';
    socket.connect();
  }

  // Au retour au premier plan : une socket « connectée » peut être morte après une veille.
  async function checkConnection(): Promise<void> {
    if (phase.value === 'replaced') return;
    if (!socket.connected) {
      socket.connect();
      return;
    }
    const pong = new Promise<void>((resolve) => {
      pongWaiter = resolve;
    });
    ping();
    const answer = await later(pong, PING_TIMEOUT_MS);
    pongWaiter = null;
    if (answer === TIMEOUT) {
      socket.disconnect();
      socket.connect();
    }
  }

  function stop(): void {
    stopPings();
    socket.disconnect();
  }

  return {
    phase,
    connected,
    code,
    playerId,
    players,
    hostPlayerId,
    roomState,
    currentGameId,
    proposals,
    paused,
    devMode,
    layout,
    privateValues,
    chat,
    accessibility,
    error,
    notice,
    isHost,
    start,
    join,
    sendInput,
    command,
    setAccessibility,
    retry,
    checkConnection,
    stop,
  };
}

export type ControllerSession = ReturnType<typeof createControllerSession>;
