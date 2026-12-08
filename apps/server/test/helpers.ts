import { once } from 'node:events';
import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import type { Server } from 'socket.io';
import { io, type Socket } from 'socket.io-client';
import { attachRealtime, type RealtimeOptions } from '../src/realtime/socket-server.ts';

export interface Envelope {
  v: number;
  type: string;
  payload: Record<string, unknown>;
}

export async function freePort(): Promise<number> {
  const server = createServer().listen(0);
  await once(server, 'listening');
  const address = server.address();
  server.close();
  if (address === null || typeof address === 'string') throw new Error('Port introuvable');
  return address.port;
}

export interface TestServer {
  port: number;
  io: Server;
  close(): Promise<void>;
}

export async function startServer(options?: RealtimeOptions): Promise<TestServer> {
  const httpServer: HttpServer = createHttpServer();
  const server = attachRealtime(httpServer, options);
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const { port } = httpServer.address() as AddressInfo;
  const clients: Socket[] = [];
  trackedClients.set(port, clients);
  return {
    port,
    io: server,
    close: async () => {
      for (const client of clients) client.disconnect();
      await server.close();
    },
  };
}

const trackedClients = new Map<number, Socket[]>();

// Le transport websocket seul vérifie que la connexion n'est pas coupée par le prototype /ws.
export async function connectClient(port: number, namespace: string): Promise<Socket> {
  const socket = io(`http://127.0.0.1:${port}${namespace}`, {
    transports: ['websocket'],
    reconnection: false,
  });
  trackedClients.get(port)?.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  return socket;
}

export function nextMessage(socket: Socket): Promise<unknown> {
  return new Promise((resolve) => socket.once('message', resolve));
}

export function waitFor(
  socket: Socket,
  type: string,
  matches: (payload: Envelope['payload']) => boolean = () => true,
): Promise<Envelope> {
  return new Promise((resolve) => {
    const listener = (message: Envelope) => {
      if (message.type !== type || !matches(message.payload)) return;
      socket.off('message', listener);
      resolve(message);
    };
    socket.on('message', listener);
  });
}

export function record(socket: Socket): Envelope[] {
  const messages: Envelope[] = [];
  socket.on('message', (message: Envelope) => messages.push(message));
  return messages;
}

export function request(socket: Socket, type: string, payload: unknown = {}): Promise<unknown> {
  return socket.emitWithAck('message', { v: 1, type, payload });
}

export async function openRoom(port: number): Promise<{ console: Socket; code: string }> {
  const consoleSocket = await connectClient(port, '/console');
  const ack = (await request(consoleSocket, 'room:create', { locale: 'fr' })) as {
    data: { code: string };
  };
  return { console: consoleSocket, code: ack.data.code };
}

export interface JoinedPlayer {
  socket: Socket;
  playerId: string;
  sessionToken: string;
  isHost: boolean;
}

export async function joinRoom(
  port: number,
  code: string,
  nickname: string,
  simulated = false,
): Promise<JoinedPlayer> {
  const socket = await connectClient(port, '/controller');
  const ack = (await request(socket, 'room:join', {
    code,
    nickname,
    avatar: { type: 'preset', id: 'robot-01' },
    simulated,
  })) as { ok: boolean; data: Omit<JoinedPlayer, 'socket'>; error?: { code: string } };
  if (!ack.ok) throw new Error(`room:join refusé : ${ack.error?.code}`);
  return { socket, ...ack.data };
}

// Laisse passer les messages en vol avant une vérification « rien reçu ».
export function settle(ms = 50): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
