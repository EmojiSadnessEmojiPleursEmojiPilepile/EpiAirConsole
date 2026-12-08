import { describe, expect, it } from 'vitest';
import { controllerJoinUrl } from './join-url';

const local = { protocol: 'http:', hostname: 'localhost', port: '5173' };

describe('adresse du QR code', () => {
  it('ouvre la manette avec le code du salon', () => {
    expect(controllerJoinUrl({ location: local, code: '12345678' })).toBe(
      'http://localhost:5173/controller/?room=12345678',
    );
  });

  it("garde l'adresse de la page quand elle n'est pas locale", () => {
    const location = { protocol: 'https:', hostname: 'capslock.example', port: '' };
    expect(controllerJoinUrl({ location, code: '12345678' })).toBe(
      'https://capslock.example/controller/?room=12345678',
    );
  });

  it("prend l'adresse IP configurée", () => {
    const url = controllerJoinUrl({ location: local, code: '1', configuredHost: '192.168.1.20' });
    expect(url).toBe('http://192.168.1.20:5173/controller/?room=1');
  });

  it("prend l'hôte du serveur quand la page est locale", () => {
    const url = controllerJoinUrl({
      location: local,
      code: null,
      serverUrl: 'http://192.168.1.30:8080',
    });
    expect(url).toBe('http://192.168.1.30:5173/controller/');
  });

  it("garde l'hôte local quand le serveur est local aussi", () => {
    const url = controllerJoinUrl({
      location: local,
      code: null,
      serverUrl: 'http://127.0.0.1:8080',
    });
    expect(url).toBe('http://localhost:5173/controller/');
  });
});
