import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AuthService,
  LOGIN_FAILURE_LIMIT,
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  createAuthHandler,
  dummyVerifyPassword,
  hashPassword,
  parseCookies,
  readSessionCookie,
  serializeSessionCookie,
  verifyPassword,
  type AccountRecord,
  type AuthStore,
  type SessionRecord,
} from '../src/auth/index.ts';

function createMemoryAuthStore(): {
  store: AuthStore;
  accounts: Map<string, AccountRecord>;
  sessions: Map<string, SessionRecord>;
} {
  const accounts = new Map<string, AccountRecord>();
  const sessions = new Map<string, SessionRecord>();

  const store: AuthStore = {
    account: {
      async findUnique({ where }) {
        for (const account of accounts.values()) {
          if (where.id !== undefined && account.id === where.id) return account;
          if (where.username !== undefined && account.username === where.username) return account;
          if (where.email !== undefined && account.email === where.email) return account;
        }
        return null;
      },
      async create({ data }) {
        const record: AccountRecord = {
          id: randomUUID(),
          username: data.username,
          passwordHash: data.passwordHash,
          email: data.email,
          avatar: data.avatar,
          accessibility: data.accessibility,
          locale: data.locale,
          createdAt: new Date(),
        };
        accounts.set(record.id, record);
        return record;
      },
      async delete({ where }) {
        accounts.delete(where.id);
        for (const [id, session] of sessions.entries()) {
          if (session.accountId === where.id) sessions.delete(id);
        }
      },
    },
    session: {
      async create({ data }) {
        const record: SessionRecord = {
          id: data.id,
          accountId: data.accountId,
          expiresAt: data.expiresAt,
          createdAt: new Date(),
        };
        sessions.set(record.id, record);
        return record;
      },
      async findUnique({ where }) {
        const session = sessions.get(where.id);
        if (!session) return null;
        const account = accounts.get(session.accountId);
        if (!account) return null;
        return { ...session, account };
      },
      async deleteMany({ where }) {
        sessions.delete(where.id);
      },
    },
  };

  return { store, accounts, sessions };
}

describe('mots de passe argon2id', () => {
  it('hache avec argon2id et vérifie un mot de passe valide ou invalide', async () => {
    const hash = await hashPassword('mot-de-passe-solide');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=\d+,t=\d+,p=\d+\$[^$]+\$[^$]+$/);
    expect(await verifyPassword('mot-de-passe-solide', hash)).toBe(true);
    expect(await verifyPassword('mauvais-mot-de-passe', hash)).toBe(false);
    expect(await verifyPassword('test', 'pas-un-hash-valide')).toBe(false);
    await expect(dummyVerifyPassword('test')).resolves.toBeUndefined();
  });
});

describe('cookies de session', () => {
  it('lit, sérialise et efface le cookie HttpOnly SameSite=Lax', () => {
    const cookie = serializeSessionCookie('abc-123', { secure: true });
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=abc-123`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Secure');

    expect(parseCookies(`foo=bar; ${SESSION_COOKIE_NAME}=abc-123`)).toEqual({
      foo: 'bar',
      [SESSION_COOKIE_NAME]: 'abc-123',
    });
    expect(readSessionCookie(`${SESSION_COOKIE_NAME}=abc-123`)).toBe('abc-123');
    expect(readSessionCookie(undefined)).toBeNull();
    expect(clearSessionCookie(false)).toContain('Max-Age=0');
    expect(clearSessionCookie(false)).not.toContain('Secure');
  });
});

describe('AuthService', () => {
  it('inscrit, filtre le pseudo, limite les échecs et gère l’expiration', async () => {
    let clock = 1_700_000_000_000;
    const { store } = createMemoryAuthStore();
    const service = new AuthService(store, { now: () => clock });

    const shortPwd = await service.register({ username: 'Alice', password: 'court' });
    expect(shortPwd.ok).toBe(false);

    const banned = await service.register({ username: 'connard', password: 'mot-de-passe-long' });
    expect(banned.ok).toBe(false);

    const badEmail = await service.register({
      username: 'Alice',
      password: 'mot-de-passe-long',
      email: 'pas-un-email',
    });
    expect(badEmail.ok).toBe(false);

    const created = await service.register({
      username: 'Alice',
      password: 'mot-de-passe-long',
      email: 'Alice@Example.com',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.account.username).toBe('Alice');
    expect(created.value.account.email).toBe('alice@example.com');
    expect('passwordHash' in created.value.account).toBe(false);

    const dupUser = await service.register({ username: 'Alice', password: 'autre-mot-de-passe' });
    expect(dupUser).toMatchObject({ ok: false, error: { code: 'username-taken' } });

    const dupEmail = await service.register({
      username: 'Bob',
      password: 'autre-mot-de-passe',
      email: 'ALICE@example.com',
    });
    expect(dupEmail).toMatchObject({ ok: false, error: { code: 'email-taken' } });

    expect(await service.getSessionAccount(created.value.sessionId)).toMatchObject({
      username: 'Alice',
    });

    // Expiration après 30 jours.
    clock += 31 * 24 * 60 * 60 * 1000;
    expect(await service.getSessionAccount(created.value.sessionId)).toBeNull();

    // Limitation de débit après 5 échecs de connexion.
    for (let i = 0; i < LOGIN_FAILURE_LIMIT; i++) {
      const failed = await service.login({ username: 'Alice', password: 'mauvais-mot-de-passe' });
      expect(failed).toMatchObject({ ok: false, error: { code: 'invalid-credentials' } });
    }
    const blocked = await service.login({ username: 'Alice', password: 'mot-de-passe-long' });
    expect(blocked).toMatchObject({ ok: false, error: { code: 'rate-limited' } });
  });
});

describe('API HTTP d’authentification', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const { store } = createMemoryAuthStore();
    const service = new AuthService(store);
    const handleAuth = createAuthHandler(service);
    server = createServer(async (req, res) => {
      if (await handleAuth(req, res)) return;
      res.writeHead(404).end('not-found');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('gère le cycle complet inscription -> session -> déconnexion -> connexion -> suppression', async () => {
    const initial = await fetch(`${base}/api/auth/me`);
    expect(initial.status).toBe(200);
    expect(await initial.json()).toEqual({ available: true, account: null });

    const reg = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Malo', password: 'super-mot-de-passe' }),
    });
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get('set-cookie')!;
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(cookie).toContain('HttpOnly');
    const sessionHeader = cookie.split(';')[0]!;

    const me = await fetch(`${base}/api/auth/me`, { headers: { Cookie: sessionHeader } });
    expect(await me.json()).toMatchObject({ available: true, account: { username: 'Malo' } });

    const logout = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: sessionHeader },
    });
    expect(logout.status).toBe(204);

    const afterLogout = await fetch(`${base}/api/auth/me`, { headers: { Cookie: sessionHeader } });
    expect(await afterLogout.json()).toEqual({ available: true, account: null });

    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' },
      body: JSON.stringify({ username: 'Malo', password: 'super-mot-de-passe' }),
    });
    expect(login.status).toBe(200);
    const loginCookie = login.headers.get('set-cookie')!;
    expect(loginCookie).toContain('Secure');
    const newSession = loginCookie.split(';')[0]!;

    const del = await fetch(`${base}/api/account`, {
      method: 'DELETE',
      headers: { Cookie: newSession },
    });
    expect(del.status).toBe(204);

    const afterDelete = await fetch(`${base}/api/auth/me`, { headers: { Cookie: newSession } });
    expect(await afterDelete.json()).toEqual({ available: true, account: null });
  });

  it('refuse une origine tierce, un JSON invalide, un corps trop grand et les méthodes non gérées', async () => {
    const badOrigin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Malo', password: 'super-mot-de-passe' }),
    });
    expect(badOrigin.status).toBe(403);

    const proxiedOrigin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: {
        Origin: 'http://192.168.1.20:5173',
        'X-Forwarded-Host': '192.168.1.20:5173',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username: 'Inconnu', password: 'super-mot-de-passe' }),
    });
    expect(proxiedOrigin.status).toBe(401);

    const badJson = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    });
    expect(badJson.status).toBe(400);

    const tooBig = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'A', password: 'x'.repeat(20_000) }),
    });
    expect(tooBig.status).toBe(413);

    const unauthDelete = await fetch(`${base}/api/account`, { method: 'DELETE' });
    expect(unauthDelete.status).toBe(401);

    const wrongMethod = await fetch(`${base}/api/auth/login`, { method: 'GET' });
    expect(wrongMethod.status).toBe(405);

    const other = await fetch(`${base}/autre`);
    expect(other.status).toBe(404);
  });

  it('répond proprement quand la base de données est indisponible', async () => {
    const degraded = createAuthHandler(null);
    const srv = createServer(async (req, res) => {
      await degraded(req, res);
    });
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

    try {
      const me = await fetch(`${url}/api/auth/me`);
      expect(me.status).toBe(200);
      expect(await me.json()).toEqual({ available: false, account: null });

      const reg = await fetch(`${url}/api/auth/register`, { method: 'POST' });
      expect(reg.status).toBe(503);
    } finally {
      await new Promise((resolve) => srv.close(resolve));
    }
  });
});
