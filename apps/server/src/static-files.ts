import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { isSupportedGameProtocol } from '@capslock/protocol';

export type StaticRoots = {
  console: string;
  sdk: { screen: string; controller: string };
  games: string;
};

type Target = { file: string; kind: 'sdk' | 'game' | 'console' };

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

  const file = inside(resolve(roots.console), pathname);
  return file ? { file, kind: 'console' } : null;
}

async function readTarget(target: Target, roots: StaticRoots): Promise<[string, Buffer] | null> {
  let file = target.file;
  const info = await stat(file).catch(() => null);
  if (info?.isDirectory()) file = join(file, 'index.html');
  // Une route de la console (application monopage) renvoie sa page d'accueil.
  else if (!info && target.kind === 'console') file = join(roots.console, 'index.html');
  const body = await readFile(file).catch(() => null);
  return body ? [file, body] : null;
}

function notFound(res: ServerResponse, text = 'Introuvable.'): void {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
}

export function createStaticHandler(roots: StaticRoots) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    const target = resolveStaticFile(pathname, roots);
    const found = target && (await readTarget(target, roots));
    if (!target || !found) {
      notFound(
        res,
        target?.kind === 'console'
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
    // Ses modules et ceux du SDK sont donc chargés en CORS.
    if (target.kind !== 'console') headers['Access-Control-Allow-Origin'] = '*';
    res.writeHead(200, headers).end(body);
  };
}
