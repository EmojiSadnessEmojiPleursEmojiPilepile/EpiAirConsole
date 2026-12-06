import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PROTOCOL_VERSION, parseClientMessage, parseServerMessage } from './envelope.ts';
import { ERROR_CODES, ackSchema } from './errors.ts';

describe('parseClientMessage', () => {
  it('accepte un message valide et renvoie le payload validé', () => {
    const result = parseClientMessage({
      v: PROTOCOL_VERSION,
      type: 'net:ping',
      payload: { clientTime: 42 },
    });
    expect(result).toEqual({
      ok: true,
      message: { v: 1, type: 'net:ping', payload: { clientTime: 42 } },
    });
  });

  it('refuse une version inconnue avec le code protocol-version', () => {
    const result = parseClientMessage({ v: 2, type: 'net:ping', payload: { clientTime: 42 } });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('protocol-version');
  });

  it.each([null, 'texte', { type: 'net:ping' }, { v: '1', type: 'net:ping', payload: {} }])(
    'refuse une enveloppe mal formée : %o',
    (raw) => {
      const result = parseClientMessage(raw);
      expect(!result.ok && result.error.code).toBe('invalid-message');
    },
  );

  it.each(['room:teleport', 'room:state', 'toString', '__proto__'])(
    'refuse le type %s qu’un client ne peut pas envoyer',
    (type) => {
      const result = parseClientMessage({ v: 1, type, payload: {} });
      expect(!result.ok && result.error.code).toBe('unknown-type');
    },
  );

  it('refuse un payload invalide et nomme le type dans le message d’erreur', () => {
    const result = parseClientMessage({ v: 1, type: 'room:create', payload: { locale: 'de' } });
    expect(!result.ok && result.error.code).toBe('invalid-payload');
    expect(!result.ok && result.error.message).toContain('room:create');
  });
});

describe('parseServerMessage', () => {
  it('accepte un message du serveur', () => {
    const result = parseServerMessage({
      v: 1,
      type: 'room:closed',
      payload: { reason: 'console-gone' },
    });
    expect(result.ok).toBe(true);
  });

  it('refuse un message réservé aux clients', () => {
    const result = parseServerMessage({ v: 1, type: 'room:leave', payload: {} });
    expect(!result.ok && result.error.code).toBe('unknown-type');
  });
});

describe('accusés de réception', () => {
  const ack = ackSchema(z.object({ code: z.string() }));

  it('accepte un succès et un échec', () => {
    expect(ack.safeParse({ ok: true, data: { code: '48271593' } }).success).toBe(true);
    expect(
      ack.safeParse({ ok: false, error: { code: 'room-full', message: 'Salon complet.' } }).success,
    ).toBe(true);
  });

  it('refuse un code d’erreur hors de la liste fermée', () => {
    expect(ack.safeParse({ ok: false, error: { code: 'teapot', message: '' } }).success).toBe(
      false,
    );
    expect(ERROR_CODES).not.toContain('teapot');
  });
});
