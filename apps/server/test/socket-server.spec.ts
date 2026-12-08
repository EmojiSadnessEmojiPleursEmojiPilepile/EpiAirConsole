import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectClient, nextMessage, request, startServer, type TestServer } from './helpers.ts';

let server: TestServer;
let consoleClient: Socket;
let controllerClient: Socket;

beforeEach(async () => {
  server = await startServer();
  consoleClient = await connectClient(server.port, '/console');
  controllerClient = await connectClient(server.port, '/controller');
});

afterEach(() => server.close());

describe('serveur Socket.IO', () => {
  it('connecte une console et une manette, et répond au ping de chacune', async () => {
    for (const client of [consoleClient, controllerClient]) {
      const reply = nextMessage(client);
      client.emit('message', { v: 1, type: 'net:ping', payload: { clientTime: 5 } });
      expect(await reply).toMatchObject({
        v: 1,
        type: 'net:pong',
        payload: { clientTime: 5, serverTime: expect.any(Number) },
      });
    }
  });

  it('répond par un accusé au format du protocole quand le client en demande un', async () => {
    const ack = await controllerClient.emitWithAck('message', { type: 'room:join' });
    expect(ack).toEqual({
      ok: false,
      error: { code: 'invalid-message', message: expect.any(String) },
    });
  });

  it('envoie un message error quand le client ne demande pas d’accusé', async () => {
    const reply = nextMessage(consoleClient);
    consoleClient.emit('message', { v: 9, type: 'net:ping', payload: { clientTime: 1 } });
    expect(await reply).toMatchObject({
      v: 1,
      type: 'error',
      payload: { code: 'protocol-version' },
    });
  });

  it('refuse un payload invalide', async () => {
    const ack = await request(consoleClient, 'room:create', { locale: 'de' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
  });

  it('refuse un message permis seulement sur un autre namespace', async () => {
    const ack = await request(controllerClient, 'room:create', { locale: 'fr' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });

  it('ne transmet pas un message invalide aux autres clients', async () => {
    const received: unknown[] = [];
    consoleClient.on('message', (message: unknown) => received.push(message));
    await request(controllerClient, 'controller:input', { c: 'jump', k: 'explode' });
    await request(controllerClient, 'room:leave');
    expect(received).toEqual([]);
  });
});
