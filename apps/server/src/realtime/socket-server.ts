import type { Server as HttpServer } from 'node:http';
import {
  PROTOCOL_VERSION,
  consoleMessageTypes,
  controllerMessageTypes,
  parseClientMessage,
  type Ack,
  type ClientMessage,
  type ClientMessageType,
  type ProtocolError,
  type ServerMessageType,
  type ServerPayload,
} from '@capslock/protocol';
import { Server, type Socket } from 'socket.io';

export const MESSAGE_EVENT = 'message';

type AckCallback = (ack: Ack<unknown>) => void;

type Handler = (socket: Socket, message: ClientMessage, ack: AckCallback | undefined) => void;

// Les autres types arrivent avec la gestion des salons (#54) et la validation (#56).
const handlers: Partial<Record<ClientMessageType, Handler>> = {
  'net:ping': (socket, message) => {
    if (message.type !== 'net:ping') return;
    send(socket, 'net:pong', { clientTime: message.payload.clientTime, serverTime: Date.now() });
  },
};

export function send<T extends ServerMessageType>(
  socket: Socket,
  type: T,
  payload: ServerPayload<T>,
): void {
  socket.emit(MESSAGE_EVENT, { v: PROTOCOL_VERSION, type, payload });
}

function reject(socket: Socket, error: ProtocolError, ack: AckCallback | undefined): void {
  if (ack) ack({ ok: false, error });
  else send(socket, 'error', error);
}

function listen(socket: Socket, allowed: readonly ClientMessageType[]): void {
  socket.on(MESSAGE_EVENT, (raw: unknown, ack?: unknown) => {
    const callback = typeof ack === 'function' ? (ack as AckCallback) : undefined;
    const parsed = parseClientMessage(raw);
    if (!parsed.ok) return reject(socket, parsed.error, callback);

    const { type } = parsed.message;
    if (!allowed.includes(type)) {
      return reject(
        socket,
        { code: 'forbidden', message: `${type} n'est pas permis sur ${socket.nsp.name}.` },
        callback,
      );
    }
    const handler = handlers[type];
    if (!handler) {
      return reject(
        socket,
        { code: 'unknown-type', message: `${type} n'est pas encore géré par le serveur.` },
        callback,
      );
    }
    handler(socket, parsed.message, callback);
  });
}

export function attachRealtime(httpServer: HttpServer): Server {
  // destroyUpgrade: false laisse passer les connexions du prototype de chat (/ws).
  const io = new Server(httpServer, { destroyUpgrade: false });
  io.of('/console').on('connection', (socket) => listen(socket, consoleMessageTypes));
  io.of('/controller').on('connection', (socket) => listen(socket, controllerMessageTypes));
  return io;
}
