import { once } from 'node:events';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'socket.io';
import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { attachRealtime } from '../src/realtime/socket-server.ts';
import { connectClient, nextMessage } from './helpers.ts';

let httpServer: HttpServer;
let io: Server;
let consoleClient: Socket;
let controllerClient: Socket;

beforeEach(async () => {
  httpServer = createServer();
  io = attachRealtime(httpServer);
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const { port } = httpServer.address() as AddressInfo;
  consoleClient = await connectClient(port, '/console');
  controllerClient = await connectClient(port, '/controller');
});

afterEach(async () => {
  consoleClient.disconnect();
  controllerClient.disconnect();
  await io.close();
});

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
    const ack = await consoleClient.emitWithAck('message', {
      v: 1,
      type: 'room:create',
      payload: { locale: 'de' },
    });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
  });

  it('refuse un message permis seulement sur un autre namespace', async () => {
    const ack = await controllerClient.emitWithAck('message', {
      v: 1,
      type: 'room:create',
      payload: { locale: 'fr' },
    });
    expect(ack).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });

  it('signale un message valide que le serveur ne gère pas encore', async () => {
    const ack = await controllerClient.emitWithAck('message', {
      v: 1,
      type: 'room:leave',
      payload: {},
    });
    expect(ack).toMatchObject({ ok: false, error: { code: 'unknown-type' } });
  });

  it('ne transmet pas un message invalide aux autres clients', async () => {
    const received: unknown[] = [];
    consoleClient.on('message', (message: unknown) => received.push(message));
    await controllerClient.emitWithAck('message', {
      v: 1,
      type: 'controller:input',
      payload: { c: 'jump', k: 'explode' },
    });
    await controllerClient.emitWithAck('message', { v: 1, type: 'room:leave', payload: {} });
    expect(received).toEqual([]);
  });
});
