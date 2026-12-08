import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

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

// ---------- Fichiers statiques (build de la console : apps/console/dist) ----------
const DIST = resolve(fileURLToPath(new URL('../../console/dist', import.meta.url)));
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const httpServer = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    let file = resolve(join(DIST, pathname));
    if (file !== DIST && !file.startsWith(DIST + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const info = await stat(file).catch(() => null);
    if (!info || info.isDirectory()) file = join(DIST, 'index.html');

    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Front introuvable. Lance "npm run build" à la racine du dépôt (ou utilise "npm run dev").');
  }
});

// ---------- WebSocket ----------
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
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
  console.log(`Lobby démarré sur le port ${PORT}`);
  for (const ip of lanIPs()) console.log(`  → http://${ip}:${PORT}`);
});