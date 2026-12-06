import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { loadGames } from './realtime/games.ts';
import { attachRealtime } from './realtime/socket-server.ts';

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

// ---------- Fichiers statiques (build de la console : apps/console/dist) ----------
const DIST = resolve(fileURLToPath(new URL('../../console/dist', import.meta.url)));
const GAMES_DIR = fileURLToPath(new URL('../../../games', import.meta.url));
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
    res.end(
      'Front introuvable. Lance "npm run build" à la racine du dépôt (ou utilise "npm run dev").',
    );
  }
});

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
