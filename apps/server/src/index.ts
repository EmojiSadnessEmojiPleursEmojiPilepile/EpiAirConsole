import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { loadGames } from './realtime/games.ts';
import { attachRealtime } from './realtime/socket-server.ts';
import { createStaticHandler } from './static-files.ts';

// ---------- Types (protocole partagé avec le front) ----------
interface ChatMessage {
  id: number;
  name: string;
  text: string;
}

// Mêmes ids que GAMES dans console/src/types.ts
const GAME_IDS = ['game1', 'game2', 'game3'] as const;
type GameId = (typeof GAME_IDS)[number];

type ClientMsg =
  | { type: 'join'; name: string }
  | { type: 'message'; text: string }
  | { type: 'start'; game: GameId }
  | { type: 'stop' };

type ServerMsg =
  | { type: 'state'; players: string[]; messages: ChatMessage[]; game: GameId | null }
  | { type: 'players'; players: string[] }
  | { type: 'message'; message: ChatMessage }
  | { type: 'game'; game: GameId | null }
  | { type: 'joined' }
  | { type: 'error'; error: string };

// ---------- État ----------
const PORT = Number(process.env.PORT ?? 8080);
const MAX_NAME = 24;
const MAX_TEXT = 280;
const MAX_HISTORY = 200;

const players = new Map<WebSocket, string>(); // socket → pseudo
const hosts = new Set<WebSocket>(); // sockets connectés avec ?role=host
const messages: ChatMessage[] = [];
let nextMessageId = 1;
let currentGame: GameId | null = null; // jeu lancé par l'hôte (null = salle d'attente)

// ---------- Fichiers statiques : console, SDK (/sdk/v<protocole>/) et jeux (/games/<id>/) ----------
const fromHere = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const GAMES_DIR = fromHere('../../../games');
const httpServer = createServer(
  createStaticHandler({
    console: fromHere('../../console/dist'),
    sdk: {
      screen: fromHere('../../../packages/sdk-screen/dist'),
      controller: fromHere('../../../packages/sdk-controller/dist'),
    },
    games: GAMES_DIR,
  }),
);

// ---------- WebSocket ----------
// noServer : avec `server`, ws refuserait toutes les connexions hors de /ws, dont celles de Socket.IO.
const wss = new WebSocketServer({ noServer: true });
httpServer.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws') return;
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});
const games = await loadGames(GAMES_DIR);
console.info(`Jeux chargés : ${games.size}`);
attachRealtime(httpServer, { games });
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

function isGameId(value: unknown): value is GameId {
  return typeof value === 'string' && (GAME_IDS as readonly string[]).includes(value);
}

function parse(raw: string): ClientMsg | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const d = data as Record<string, unknown>;
    if (d.type === 'join' && typeof d.name === 'string') return { type: 'join', name: d.name };
    if (d.type === 'message' && typeof d.text === 'string') return { type: 'message', text: d.text };
    if (d.type === 'start' && isGameId(d.game)) return { type: 'start', game: d.game };
    if (d.type === 'stop') return { type: 'stop' };
    return null;
  } catch {
    return null;
  }
}

wss.on('connection', (ws, req) => {
  alive.add(ws);
  ws.on('pong', () => alive.add(ws));

  // L'écran du lobby se connecte avec ?role=host
  const role = new URL(req.url ?? '', 'http://x').searchParams.get('role');
  if (role === 'host') hosts.add(ws);

  // Tout nouveau client reçoit l'état courant (hôte comme joueur)
  send(ws, { type: 'state', players: playerNames(), messages, game: currentGame });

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

    // Lancer / arrêter un jeu : réservé à l'hôte
    if (msg.type === 'start' || msg.type === 'stop') {
      if (!hosts.has(ws)) return send(ws, { type: 'error', error: "Réservé à l'hôte" });
      currentGame = msg.type === 'start' ? msg.game : null;
      broadcast({ type: 'game', game: currentGame });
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

    // Plus aucun hôte connecté : on revient à la salle d'attente
    if (hosts.delete(ws) && hosts.size === 0 && currentGame !== null) {
      currentGame = null;
      broadcast({ type: 'game', game: null });
    }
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
