import { isSupportedGameProtocol, manifestSchema, type Manifest } from '@capslock/protocol';
import { unzipSync, type UnzipFileInfo } from 'fflate';
import { extname } from 'node:path';
import type { Result } from '../realtime/rooms.ts';

export interface ArchiveLimits {
  // Taille maximale de l'archive et du jeu décompressé, en octets.
  maxBytes: number;
  maxFiles: number;
}

export interface GameArchive {
  manifest: Manifest;
  files: Map<string, Uint8Array>;
}

const ALLOWED_EXTENSIONS: ReadonlySet<string> = new Set([
  '.html',
  '.js',
  '.css',
  '.json',
  '.map',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.avif',
  '.ico',
  '.woff2',
  '.mp3',
  '.ogg',
  '.wav',
  '.wasm',
  '.md',
  '.txt',
]);

const SAFE_PATH = /^[A-Za-z0-9_-][A-Za-z0-9._/-]*$/;
const PATH_MAX_LENGTH = 200;
const SYMLINK_MODE = 0o120000;
const FILE_TYPE_MASK = 0o170000;

class ArchiveRefused extends Error {}

function refused(message: string): Result<never> {
  return { ok: false, error: { code: 'import-failed', message } };
}

function checkEntry(file: UnzipFileInfo): void {
  const { name } = file;
  const segments = name.split('/');
  if (
    name.length > PATH_MAX_LENGTH ||
    !SAFE_PATH.test(name) ||
    segments.some((segment) => segment === '..' || segment === '.')
  ) {
    throw new ArchiveRefused(`Chemin refusé dans l'archive : ${name.slice(0, 80)}.`);
  }
  // Le mode Unix est dans les 16 bits hauts des attributs externes.
  if (((file.attrs >>> 16) & FILE_TYPE_MASK) === SYMLINK_MODE) {
    throw new ArchiveRefused(`Lien symbolique refusé dans l'archive : ${name}.`);
  }
  if (!ALLOWED_EXTENSIONS.has(extname(name).toLowerCase())) {
    throw new ArchiveRefused(`Type de fichier refusé dans l'archive : ${name}.`);
  }
}

// Vérifie l'archive d'un jeu sans rien écrire sur le disque (ADR-0017, point 3).
export function readGameArchive(
  data: Uint8Array,
  limits: ArchiveLimits,
  platformIds: ReadonlySet<string> = new Set(),
): Result<GameArchive> {
  if (data.byteLength > limits.maxBytes) return refused('Archive trop grande.');

  const unpacked: Record<string, Uint8Array> = {};
  try {
    let count = 0;
    let total = 0;
    Object.assign(
      unpacked,
      unzipSync(data, {
        filter: (file) => {
          if (file.name.endsWith('/')) return false;
          checkEntry(file);
          count += 1;
          // La taille déclarée borne la sortie : fflate réserve exactement cette taille.
          total += file.originalSize;
          if (count > limits.maxFiles) throw new ArchiveRefused('Trop de fichiers dans l’archive.');
          if (total > limits.maxBytes) throw new ArchiveRefused('Jeu décompressé trop grand.');
          return true;
        },
      }),
    );
  } catch (error) {
    return refused(error instanceof ArchiveRefused ? error.message : 'Archive zip illisible.');
  }
  const files = new Map(Object.entries(unpacked));

  const rawManifest = files.get('manifest.json');
  if (!rawManifest) return refused('manifest.json manque à la racine de l’archive.');
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(rawManifest));
  } catch {
    return refused('manifest.json est illisible.');
  }
  const parsed = manifestSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return refused(
      `Manifeste invalide : ${first?.path.join('.') || '(racine)'} : ${first?.message}`,
    );
  }
  const manifest = parsed.data;
  if (!isSupportedGameProtocol(manifest.protocol)) {
    return refused(`Protocole ${manifest.protocol} non accepté par cette console.`);
  }
  if (!files.has(`dist/${manifest.entry}`)) {
    return refused(`Fichier d'entrée absent : dist/${manifest.entry}.`);
  }
  if (!files.has(manifest.credits)) {
    return refused(`Fichier de crédits absent : ${manifest.credits}.`);
  }
  if (platformIds.has(manifest.id)) {
    return refused(`L'id ${manifest.id} est déjà pris par un jeu de la plateforme.`);
  }
  return { ok: true, value: { manifest, files } };
}
