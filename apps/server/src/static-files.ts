import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import {
  ASSET_BANK_PATH,
  GAME_INDEX_PATH,
  IMPORTED_GAMES_PATH,
  isSupportedGameProtocol,
  type GameIndexEntry,
} from '@capslock/protocol';

export type StaticRoots = {
  console: string;
  controller: string;
  sdk: { screen: string; controller: string };
  games: string;
  // Jeux importés depuis une release GitHub (ADR-0017), servis à /imported-games/<id>/<version>/.
  imported: string;
  // Banque d'assets partagée (packages/assets/bank), servie à /assets/bank/.
  bank: string;
};

// Applications monopages : une route inconnue renvoie leur page d'accueil.
type AppKind = 'console' | 'controller';
type Target = { file: string; kind: 'sdk' | 'game' | 'imported-game' | 'asset' | AppKind };

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.ts': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
};

const SDK_PATH = /^\/sdk\/v(\d+)\/(sdk-(screen|controller)\.(?:js|d\.ts))$/;
const GAME_PATH = /^\/games\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(.*)$/;
const IMPORTED_GAME_PATH =
  /^\/imported-games\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\/(.*)$/;

// Jeu importé, non vérifié : il ne parle qu'à la console, par postMessage (ADR-0017).
// Ses ressources viennent de ce site : ses fichiers, le SDK et la banque d'assets.
export const IMPORTED_GAME_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
export const CONTROLLER_PATH = '/controller/';

function inside(base: string, relative: string): string | null {
  const file = resolve(join(base, relative));
  return file === base || file.startsWith(base + sep) ? file : null;
}

export function resolveStaticFile(pathname: string, roots: StaticRoots): Target | null {
  const sdk = SDK_PATH.exec(pathname);
  if (sdk) {
    const [, version, name, part] = sdk;
    if (!isSupportedGameProtocol(Number(version))) return null;
    const dir = part === 'screen' ? roots.sdk.screen : roots.sdk.controller;
    return { file: join(dir, name!), kind: 'sdk' };
  }
  if (pathname.startsWith('/sdk/')) return null;

  const game = GAME_PATH.exec(pathname);
  if (game) {
    const file = inside(resolve(roots.games, game[1]!, 'dist'), game[2]!);
    return file ? { file, kind: 'game' } : null;
  }
  if (pathname.startsWith('/games/')) return null;

  const imported = IMPORTED_GAME_PATH.exec(pathname);
  if (imported) {
    const [, id, version, path] = imported;
    const file = inside(resolve(roots.imported, id!, version!, 'dist'), path!);
    return file ? { file, kind: 'imported-game' } : null;
  }
  if (pathname.startsWith(IMPORTED_GAMES_PATH)) return null;

  if (pathname.startsWith(ASSET_BANK_PATH)) {
    const file = inside(resolve(roots.bank), pathname.slice(ASSET_BANK_PATH.length));
    return file ? { file, kind: 'asset' } : null;
  }

  if (pathname.startsWith(CONTROLLER_PATH)) {
    const file = inside(resolve(roots.controller), pathname.slice(CONTROLLER_PATH.length));
    return file ? { file, kind: 'controller' } : null;
  }

  const file = inside(resolve(roots.console), pathname);
  return file ? { file, kind: 'console' } : null;
}

async function readTarget(target: Target, roots: StaticRoots): Promise<[string, Buffer] | null> {
  let file = target.file;
  const info = await stat(file).catch(() => null);
  if (info?.isDirectory()) file = join(file, 'index.html');
  else if (!info && isApp(target.kind)) file = join(roots[target.kind], 'index.html');
  const body = await readFile(file).catch(() => null);
  return body ? [file, body] : null;
}

function isApp(kind: Target['kind']): kind is AppKind {
  return kind === 'console' || kind === 'controller';
}

function notFound(res: ServerResponse, text = 'Introuvable.'): void {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
}

export type HealthStatus = {
  status: 'ok';
  database: 'up' | 'unavailable';
};

export const HEALTH_PATH = '/health';

export function createStaticHandler(
  roots: StaticRoots,
  gameIndex: () => GameIndexEntry[] = () => [],
  health?: () => HealthStatus,
) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname === HEALTH_PATH && health) {
      res
        .writeHead(200, { 'Content-Type': MIME['.json']!, 'X-Content-Type-Options': 'nosniff' })
        .end(JSON.stringify(health()));
      return;
    }
    // Sans la barre finale, les fichiers relatifs de la manette ne chargent pas.
    if (pathname === CONTROLLER_PATH.slice(0, -1)) {
      const { search } = new URL(req.url ?? '/', 'http://x');
      res.writeHead(301, { Location: CONTROLLER_PATH + search }).end();
      return;
    }
    if (pathname === GAME_INDEX_PATH) {
      res
        .writeHead(200, { 'Content-Type': MIME['.json']!, 'X-Content-Type-Options': 'nosniff' })
        .end(JSON.stringify(gameIndex()));
      return;
    }
    const target = resolveStaticFile(pathname, roots);
    const found = target && (await readTarget(target, roots));
    if (!target || !found) {
      notFound(
        res,
        target && isApp(target.kind)
          ? 'Front introuvable. Lance "npm run build" à la racine du dépôt (ou utilise "npm run dev").'
          : undefined,
      );
      return;
    }
    const [file, body] = found;
    const headers: Record<string, string> = {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    };
    // Le jeu tourne dans une iframe sans allow-same-origin : son origine est « null ».
    // Ses modules, ceux du SDK et les images de la banque sont donc chargés en CORS.
    if (!isApp(target.kind)) headers['Access-Control-Allow-Origin'] = '*';
    if (target.kind === 'imported-game') headers['Content-Security-Policy'] = IMPORTED_GAME_CSP;
    res.writeHead(200, headers).end(body);
  };
}
