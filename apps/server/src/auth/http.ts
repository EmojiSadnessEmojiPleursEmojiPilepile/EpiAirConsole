import type { IncomingMessage, ServerResponse } from 'node:http';
import { clearSessionCookie, readSessionCookie, serializeSessionCookie } from './cookies.ts';
import type { AuthError, AuthService } from './service.ts';

const MAX_BODY_BYTES = 16 * 1024;
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function isHttpsRequest(req: IncomingMessage): boolean {
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0]?.trim().toLowerCase() === 'https';
  }
  return Boolean((req.socket as { encrypted?: boolean }).encrypted);
}

// Vérifie que Origin correspond à l'hôte de la requête sur les routes d'écriture (SECURITY.md, §7).
function isAllowedOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  const candidates = new Set<string>();
  const addHost = (raw: string | string[] | undefined) => {
    const value = raw?.toString().split(',')[0]?.trim();
    if (value) candidates.add(value.toLowerCase());
  };

  addHost(req.headers['x-forwarded-host']);
  addHost(req.headers.host);

  const forwardedHost = req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim();
  const forwardedPort = req.headers['x-forwarded-port']?.toString().split(',')[0]?.trim();
  if (forwardedHost && forwardedPort && !forwardedHost.includes(':')) {
    candidates.add(`${forwardedHost}:${forwardedPort}`.toLowerCase());
  }

  if (candidates.has(originUrl.host.toLowerCase())) return true;

  // En développement local (Vite sur un autre port que le serveur), même machine loopback.
  const isLoopback = (hostname: string) =>
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  const serverHostname = req.headers.host?.split(':')[0]?.toLowerCase() ?? '';
  return isLoopback(originUrl.hostname.toLowerCase()) && isLoopback(serverHostname);
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  res.writeHead(status, { ...JSON_HEADERS, ...extraHeaders }).end(JSON.stringify(body));
}

function statusForError(error: AuthError): number {
  switch (error.code) {
    case 'invalid-payload':
      return 400;
    case 'unauthorized':
    case 'invalid-credentials':
      return 401;
    case 'username-taken':
    case 'email-taken':
      return 409;
    case 'rate-limited':
      return 429;
  }
}

async function readJsonBody(
  req: IncomingMessage,
): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413; message: string }> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    total += buffer.length;
    if (total > MAX_BODY_BYTES) {
      return { ok: false, status: 413, message: 'Requête trop volumineuse.' };
    }
    chunks.push(buffer);
  }
  if (total === 0) return { ok: true, value: {} };
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { ok: false, status: 400, message: 'Corps JSON illisible.' };
  }
}

export function createAuthHandler(authService: AuthService | null) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      return false;
    }

    if (!pathname.startsWith('/api/auth/') && pathname !== '/api/account') {
      return false;
    }

    const method = (req.method ?? 'GET').toUpperCase();
    const secure = isHttpsRequest(req);

    if (method !== 'GET' && method !== 'HEAD' && !isAllowedOrigin(req)) {
      sendJson(res, 403, { error: { code: 'forbidden', message: 'Origine non autorisée.' } });
      return true;
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      if (!authService) {
        sendJson(res, 200, { available: false, account: null });
        return true;
      }
      const sessionId = readSessionCookie(req.headers.cookie);
      const account = await authService.getSessionAccount(sessionId);
      sendJson(res, 200, { available: true, account });
      return true;
    }

    if (!authService) {
      sendJson(res, 503, {
        error: {
          code: 'database-unavailable',
          message:
            'Les comptes sont temporairement indisponibles. Tu peux continuer en mode invité.',
        },
      });
      return true;
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.ok) {
        sendJson(res, body.status, { error: { code: 'invalid-payload', message: body.message } });
        return true;
      }
      const result = await authService.register(body.value);
      if (!result.ok) {
        sendJson(res, statusForError(result.error), { error: result.error });
        return true;
      }
      sendJson(
        res,
        201,
        { account: result.value.account },
        { 'Set-Cookie': serializeSessionCookie(result.value.sessionId, { secure }) },
      );
      return true;
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.ok) {
        sendJson(res, body.status, { error: { code: 'invalid-payload', message: body.message } });
        return true;
      }
      const result = await authService.login(body.value);
      if (!result.ok) {
        sendJson(res, statusForError(result.error), { error: result.error });
        return true;
      }
      sendJson(
        res,
        200,
        { account: result.value.account },
        { 'Set-Cookie': serializeSessionCookie(result.value.sessionId, { secure }) },
      );
      return true;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const sessionId = readSessionCookie(req.headers.cookie);
      await authService.logout(sessionId);
      res
        .writeHead(204, {
          'Cache-Control': 'no-store',
          'Set-Cookie': clearSessionCookie(secure),
        })
        .end();
      return true;
    }

    if (pathname === '/api/account' && method === 'DELETE') {
      const sessionId = readSessionCookie(req.headers.cookie);
      const result = await authService.deleteAccount(sessionId);
      if (!result.ok) {
        sendJson(res, statusForError(result.error), { error: result.error });
        return true;
      }
      res
        .writeHead(204, {
          'Cache-Control': 'no-store',
          'Set-Cookie': clearSessionCookie(secure),
        })
        .end();
      return true;
    }

    sendJson(res, 405, {
      error: { code: 'method-not-allowed', message: 'Méthode non autorisée.' },
    });
    return true;
  };
}
