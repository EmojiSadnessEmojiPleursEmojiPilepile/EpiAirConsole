import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toGameIndex, type Manifest } from '@capslock/protocol';
import { WebSocket, WebSocketServer } from 'ws';
import { AuthService, createAuthHandler, readSessionCookie } from './auth/index.ts';
import { connectDatabase, syncGameAchievements } from './db/index.ts';
import { DEFAULT_IMPORT_LIMITS, GameImporter } from './import/importer.ts';
import { loadGames } from './realtime/games.ts';
import { attachRealtime } from './realtime/socket-server.ts';
import { createStaticHandler } from './static-files.ts';

// ---------- Types (protocole partagé avec le front) ----------
interface ChatMessage {
  id: number;
  name: string;
  text: string;
}

type ClientMsg = { type: 'join'; name: string } | { type: 'message'; text: string };

type ServerMsg =
  | { type: 'state'; players: string[]; messages: ChatMessage[] }
  | { type: 'players'; players: string[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'joined' }
  | { type: 'error'; error: string };

// ---------- État ----------
const PORT = Number(process.env.PORT ?? 8080);
const MAX_NAME = 24;
const MAX_TEXT = 280;
const MAX_HISTORY = 200;

const players = new Map<WebSocket, string>(); // socket → pseudo
const messages: ChatMessage[] = [];
let nextMessageId = 1;

// ---------- Fichiers statiques : console, manette (/controller/), SDK (/sdk/v<protocole>/) et jeux (/games/<id>/) ----------
const fromHere = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
// GAMES_DIR : autre dossier de jeux, relatif à la racine du dépôt (jeu des tests de bout en bout).
const GAMES_DIR = resolve(fromHere('../../..'), process.env.GAMES_DIR ?? 'games');
const games = new Map<string, Manifest>(await loadGames(GAMES_DIR));
console.info(`Jeux chargés : ${games.size}`);
// IMPORTED_GAMES_DIR : jeux importés depuis GitHub (ADR-0017), hors du dépôt Git.
const IMPORTED_GAMES_DIR = resolve(
  fromHere('../../..'),
  process.env.IMPORTED_GAMES_DIR ?? 'data/imported-games',
);
const MEGABYTE = 1024 * 1024;
const importedIds = new Set<string>();
const importer = new GameImporter({
  dir: IMPORTED_GAMES_DIR,
  catalog: games,
  imported: importedIds,
  limits: {
    maxBytes: Number(process.env.IMPORT_MAX_MB ?? 0) * MEGABYTE || DEFAULT_IMPORT_LIMITS.maxBytes,
    maxFiles: Number(process.env.IMPORT_MAX_FILES ?? 0) || DEFAULT_IMPORT_LIMITS.maxFiles,
  },
});
console.info(`Jeux importés chargés : ${await importer.load()}`);
const database = await connectDatabase({ databaseUrl: process.env.DATABASE_URL });
if (database) {
  await syncGameAchievements(database.prisma, games);
}
const authService = database ? new AuthService(database.prisma) : null;
const handleAuth = createAuthHandler(authService);
const handleStatic = createStaticHandler(
  {
    console: fromHere('../../console/dist'),
    controller: fromHere('../../controller/dist'),
    sdk: {
      screen: fromHere('../../../packages/sdk-screen/dist'),
      controller: fromHere('../../../packages/sdk-controller/dist'),
    },
    games: GAMES_DIR,
    imported: IMPORTED_GAMES_DIR,
    bank: fromHere('../../../packages/assets/bank'),
  },
  () => toGameIndex(games.values(), importedIds),
  () => ({ status: 'ok', database: database ? 'up' : 'unavailable' }),
);
const httpServer = createServer(async (req, res) => {
  if (await handleAuth(req, res)) return;
  await handleStatic(req, res);
});

// ---------- WebSocket ----------
// noServer : avec `server`, ws refuserait toutes les connexions hors de /ws, dont celles de Socket.IO.
const wss = new WebSocketServer({ noServer: true });
httpServer.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws') return;
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});
attachRealtime(httpServer, {
  games,
  imported: importedIds,
  importer,
  onImported: database
    ? (manifest) => syncGameAchievements(database.prisma, new Map([[manifest.id, manifest]]))
    : undefined,
  resolveAccountId: authService
    ? async (cookieHeader) => {
        const account = await authService.getSessionAccount(readSessionCookie(cookieHeader));
        return account?.id ?? null;
      }
    : undefined,
});
const alive = new WeakSet<WebSocket>();

function send(ws: WebSocket, msg: ServerMsg): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(msg: ServerMsg): void {
  const data = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(data);
  }
}

const playerNames = (): string[] => [...players.values()];

function parse(raw: string): ClientMsg | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const d = data as Record<string, unknown>;
    if (d.type === 'join' && typeof d.name === 'string') return { type: 'join', name: d.name };
    if (d.type === 'message' && typeof d.text === 'string')
      return { type: 'message', text: d.text };
    return null;
  } catch {
    return null;
  }
}

wss.on('connection', (ws) => {
  alive.add(ws);
  ws.on('pong', () => alive.add(ws));

  // Tout nouveau client reçoit l'état courant (hôte comme joueur)
  send(ws, { type: 'state', players: playerNames(), messages });

  ws.on('message', (raw) => {
    const msg = parse(raw.toString());
    if (!msg) return send(ws, { type: 'error', error: 'Message invalide' });

    if (msg.type === 'join') {
      const name = msg.name.trim().slice(0, MAX_NAME);
      if (!name) return send(ws, { type: 'error', error: 'Pseudo vide' });
      players.set(ws, name);
      send(ws, { type: 'joined' });
      broadcast({ type: 'players', players: playerNames() });
      return;
    }

    // msg.type === 'message'
    const name = players.get(ws);
    if (!name) return send(ws, { type: 'error', error: "Tu n'as pas rejoint le lobby" });
    const text = msg.text.trim().slice(0, MAX_TEXT);
    if (!text) return;

    const message: ChatMessage = { id: nextMessageId++, name, text };
    messages.push(message);
    if (messages.length > MAX_HISTORY) messages.shift();
    broadcast({ type: 'message', message });
  });

  ws.on('close', () => {
    if (players.delete(ws)) broadcast({ type: 'players', players: playerNames() });
  });
});

// Détection des connexions mortes (ping toutes les 15 s)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.has(ws)) {
      ws.terminate();
      continue;
    }
    alive.delete(ws);
    ws.ping();
  }
}, 15_000);

// ---------- Démarrage ----------
function lanIPs(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((i): i is NonNullable<typeof i> => !!i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.info(`Lobby démarré sur le port ${PORT}`);
  for (const ip of lanIPs()) console.info(`  → http://${ip}:${PORT}`);
});

async function shutdown(): Promise<void> {
  await database?.close().catch(() => undefined);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
