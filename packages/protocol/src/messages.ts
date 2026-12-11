import { z } from 'zod';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  MAX_PLAYERS,
  REASON_MAX_LENGTH,
  accessibilityOptionsSchema,
  componentStateSchema,
  controllerInputSchema,
  durationSchema,
  hapticsPatternSchema,
  idSchema,
  layoutSchema,
  localeSchema,
  nicknameSchema,
  avatarSchema,
  playerColorSchema,
  playerShapeSchema,
  publicPlayerSchema,
  roomCodeSchema,
  roomStateSchema,
  slugSchema,
  timestampSchema,
} from './common.ts';
import { protocolErrorSchema } from './errors.ts';
import { gameSourceSchema, githubRepoUrlSchema, localGameUrlSchema } from './external-games.ts';
import { manifestSchema } from './manifest.ts';

const empty = z.object({});
const playerRef = z.object({ playerId: idSchema });
const targetSchema = z.union([z.literal('all'), z.array(idSchema).min(1).max(MAX_PLAYERS)]);

export const clientMessages = {
  'room:create': z.object({ locale: localeSchema }),
  'room:resume-console': z.object({ code: roomCodeSchema, consoleToken: idSchema }),
  'room:join': z.object({
    code: roomCodeSchema,
    nickname: nicknameSchema,
    avatar: avatarSchema,
    simulated: z.boolean(),
  }),
  'room:resume': z.object({ code: roomCodeSchema, sessionToken: idSchema }),
  'room:leave': empty,
  'room:kick': playerRef,
  'room:transfer-host': playerRef,
  'room:dev-mode': z.object({ enabled: z.boolean() }),
  'game:select': z.object({ gameId: slugSchema }),
  // Au lobby, un joueur propose un jeu à l'hôte ; null retire sa proposition.
  'game:propose': z.object({ gameId: slugSchema.nullable() }),
  'game:launch': empty,
  // Import d'un jeu extérieur depuis la release d'un dépôt GitHub (ADR-0017).
  'game:import': z.object({ url: githubRepoUrlSchema }),
  // Jeu local (ADR-0021) : la manette de l'hôte envoie l'adresse, la console ajoute le manifeste lu.
  'game:load-local': z.object({ url: localGameUrlSchema, manifest: manifestSchema.optional() }),
  'game:set-controller': z.object({ target: targetSchema, layout: layoutSchema }),
  // Grise, remet ou met en avant un composant sans renvoyer la disposition.
  'game:component-state': z.object({
    target: targetSchema,
    component: slugSchema,
    state: componentStateSchema,
  }),
  'controller:input': controllerInputSchema,
  'game:private': z.object({ playerId: idSchema, component: slugSchema, value: z.unknown() }),
  'game:haptics': z.object({ playerId: idSchema, pattern: hapticsPatternSchema }),
  'game:turn': playerRef,
  'game:pause': empty,
  'game:resume': empty,
  // Arrête la partie en cours ou quitte l'écran des résultats : retour au salon.
  'game:quit': empty,
  'game:end': z.object({
    results: z
      .array(
        z.object({
          playerId: idSchema,
          score: z.int(),
          rank: z.int().min(1).max(MAX_PLAYERS),
        }),
      )
      .max(MAX_PLAYERS),
  }),
  'game:achievement': z.object({ playerId: idSchema, achievementId: slugSchema }),
  'game:crashed': z.object({ reason: z.string().max(REASON_MAX_LENGTH) }),
  'player:accessibility': z.object({ options: accessibilityOptionsSchema }),
  'chat:send': z.object({ text: z.string().trim().min(1).max(CHAT_MESSAGE_MAX_LENGTH) }),
  // Au lobby : nouvelle couleur et/ou nouvel avatar (forme), s'ils sont libres.
  'player:profile': z.object({
    color: playerColorSchema.optional(),
    shape: playerShapeSchema.optional(),
  }),
  // rtt : dernier aller-retour mesuré par le client, en millisecondes.
  'net:ping': z.object({ clientTime: timestampSchema, rtt: durationSchema.optional() }),
} as const;

export const serverMessages = {
  'room:state': z.object({
    players: z.array(publicPlayerSchema).max(MAX_PLAYERS),
    hostPlayerId: idSchema.nullable(),
    state: roomStateSchema,
    currentGameId: slugSchema.nullable(),
    // Une proposition au plus par joueur, vidée au lancement d'une partie.
    proposals: z.array(z.object({ playerId: idSchema, gameId: slugSchema })).max(MAX_PLAYERS),
    paused: z.boolean(),
    devMode: z.boolean(),
  }),
  'room:player-joined': z.object({ player: publicPlayerSchema }),
  'room:player-disconnected': playerRef,
  'room:player-resumed': playerRef,
  'room:player-left': z.object({
    playerId: idSchema,
    reason: z.enum(['left', 'kicked', 'timeout']),
  }),
  'room:host-changed': z.object({ hostPlayerId: idSchema }),
  'room:closed': z.object({ reason: z.enum(['inactive', 'console-gone']) }),
  // url : page du jeu pour l'iframe de la console ; source : bandeau « non vérifié » ou « local ».
  'game:started': z.object({
    gameId: slugSchema,
    matchId: idSchema,
    source: gameSourceSchema,
    url: z.string().max(400),
  }),
  // Demande de l'hôte depuis sa manette : la console lit le manifeste du jeu local.
  'game:local-requested': z.object({ url: localGameUrlSchema }),
  'controller:layout': z.object({ layout: layoutSchema }),
  'game:input': controllerInputSchema.extend({ playerId: idSchema, t: timestampSchema }),
  'controller:private': z.object({ component: slugSchema, value: z.unknown() }),
  'controller:component-state': z.object({ component: slugSchema, state: componentStateSchema }),
  'controller:haptics': z.object({ pattern: hapticsPatternSchema }),
  'room:accessibility': z.object({ playerId: idSchema, options: accessibilityOptionsSchema }),
  // Texte déjà filtré par le serveur.
  'chat:message': z.object({
    messageId: idSchema,
    playerId: idSchema,
    text: z.string().min(1).max(CHAT_MESSAGE_MAX_LENGTH),
    t: timestampSchema,
  }),
  'net:pong': z.object({ clientTime: timestampSchema, serverTime: timestampSchema }),
  // Mode développeur : aller-retour d'une manette et temps de traitement de ses entrées par le serveur.
  'net:latency': z.object({ playerId: idSchema, rtt: durationSchema, serverMs: durationSchema }),
  error: protocolErrorSchema,
} as const;

const sessionResponse = z.object({
  playerId: idSchema,
  sessionToken: idSchema,
  isHost: z.boolean(),
});

export const responses = {
  'room:create': z.object({ code: roomCodeSchema, consoleToken: idSchema }),
  'room:join': sessionResponse,
  'room:resume': sessionResponse,
  'room:resume-console': z.object({}),
  'game:import': z.object({ gameId: slugSchema }),
} as const;

export type ClientMessageType = keyof typeof clientMessages;

// Types acceptés par namespace Socket.IO. Les droits fins (hôte, état du salon) sont vérifiés plus tard.
export const consoleMessageTypes: readonly ClientMessageType[] = [
  'room:create',
  'room:resume-console',
  'room:dev-mode',
  'game:select',
  'game:launch',
  'game:import',
  'game:load-local',
  'game:set-controller',
  'game:component-state',
  'game:private',
  'game:haptics',
  'game:turn',
  'game:pause',
  'game:resume',
  'game:quit',
  'game:end',
  'game:achievement',
  'game:crashed',
  'net:ping',
];

export const controllerMessageTypes: readonly ClientMessageType[] = [
  'room:join',
  'room:resume',
  'room:leave',
  'room:kick',
  'room:transfer-host',
  'room:dev-mode',
  'game:select',
  'game:launch',
  'game:import',
  'game:load-local',
  'game:pause',
  'game:resume',
  'game:quit',
  'controller:input',
  'player:accessibility',
  'chat:send',
  'player:profile',
  'game:propose',
  'net:ping',
];
export type ServerMessageType = keyof typeof serverMessages;
export type ClientPayload<T extends ClientMessageType> = z.infer<(typeof clientMessages)[T]>;
export type ServerPayload<T extends ServerMessageType> = z.infer<(typeof serverMessages)[T]>;
export type ResponseData<T extends keyof typeof responses> = z.infer<(typeof responses)[T]>;
