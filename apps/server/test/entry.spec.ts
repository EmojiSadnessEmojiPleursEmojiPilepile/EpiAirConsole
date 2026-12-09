import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { connectClient, freePort, nextMessage } from './helpers.ts';

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url));
const STARTUP_TIMEOUT_MS = 10_000;

let server: ChildProcess;
let port: number;

beforeAll(async () => {
  port = await freePort();
  server = spawn(process.execPath, ['src/index.ts'], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(port), DATABASE_URL: '' },
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Le serveur ne démarre pas')),
      STARTUP_TIMEOUT_MS,
    );
    server.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('Lobby démarré')) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}, STARTUP_TIMEOUT_MS + 1000);

afterAll(() => {
  server.kill();
});

describe('point d’entrée du serveur', () => {
  it('démarre avec Node, sans compilation, et accepte Socket.IO', async () => {
    const client = await connectClient(port, '/controller');
    const reply = nextMessage(client);
    client.emit('message', { v: 1, type: 'net:ping', payload: { clientTime: 1 } });
    expect(await reply).toMatchObject({ type: 'net:pong' });
    client.disconnect();
  });

  it('garde le prototype de chat sur /ws', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const [first] = await once(ws, 'message');
    expect(JSON.parse(String(first))).toMatchObject({ type: 'state' });

    ws.send(JSON.stringify({ type: 'join', name: 'Zoé' }));
    const [joined] = await once(ws, 'message');
    expect(JSON.parse(String(joined))).toEqual({ type: 'joined' });
    ws.close();
  });

  it('expose /health et fonctionne en mode invité sans base de données', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', database: 'unavailable' });
  });
});
