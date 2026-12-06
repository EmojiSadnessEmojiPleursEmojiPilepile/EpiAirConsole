import { once } from 'node:events';
import { createServer } from 'node:net';
import { io, type Socket } from 'socket.io-client';

export async function freePort(): Promise<number> {
  const server = createServer().listen(0);
  await once(server, 'listening');
  const address = server.address();
  server.close();
  if (address === null || typeof address === 'string') throw new Error('Port introuvable');
  return address.port;
}

// Le transport websocket seul vérifie que la connexion n'est pas coupée par le prototype /ws.
export async function connectClient(port: number, namespace: string): Promise<Socket> {
  const socket = io(`http://127.0.0.1:${port}${namespace}`, {
    transports: ['websocket'],
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  return socket;
}

export function nextMessage(socket: Socket): Promise<unknown> {
  return new Promise((resolve) => socket.once('message', resolve));
}
