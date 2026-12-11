import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import {
  RELEASE_ASSET_NAME,
  manifestSchema,
  parseGithubRepoUrl,
  semverSchema,
  slugSchema,
  type GithubRepo,
  type Manifest,
} from '@capslock/protocol';
import type { Result } from '../realtime/rooms.ts';
import { readGameArchive, type ArchiveLimits } from './archive.ts';

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export interface ImporterOptions {
  // Dossier des jeux importés : <id>/<version>/ (même forme qu'un jeu de games/), et <id>/current.
  dir: string;
  limits: ArchiveLimits;
  // Catalogue partagé avec le serveur : un import y ajoute le jeu.
  catalog: Map<string, Manifest>;
  imported: Set<string>;
  fetcher?: Fetcher;
  timeoutMs?: number;
}

export const DEFAULT_IMPORT_LIMITS: ArchiveLimits = { maxBytes: 50 * 1024 * 1024, maxFiles: 500 };
const DEFAULT_TIMEOUT_MS = 20_000;
const GITHUB_API = 'https://api.github.com';
const DOWNLOAD_PREFIX = 'https://github.com/';
// Version servie d'un jeu importé : les autres versions restent sur le disque.
const CURRENT_FILE = 'current';

const releaseSchema = z.object({
  tag_name: z.string(),
  assets: z.array(
    z.object({ name: z.string(), size: z.number(), browser_download_url: z.string() }),
  ),
});

function failed(message: string): Result<never> {
  return { ok: false, error: { code: 'import-failed', message } };
}

export class GameImporter {
  readonly #options: ImporterOptions;
  readonly #fetch: Fetcher;

  constructor(options: ImporterOptions) {
    this.#options = options;
    this.#fetch = options.fetcher ?? ((url, init) => fetch(url, init));
  }

  // Au démarrage : les jeux déjà importés reviennent dans le catalogue.
  async load(): Promise<number> {
    const entries = await readdir(this.#options.dir, { withFileTypes: true }).catch(() => []);
    let loaded = 0;
    for (const entry of entries) {
      if (!entry.isDirectory() || !slugSchema.safeParse(entry.name).success) continue;
      const manifest = await this.#readCurrent(entry.name);
      if (!manifest || this.#options.catalog.has(manifest.id)) continue;
      this.#options.catalog.set(manifest.id, manifest);
      this.#options.imported.add(manifest.id);
      loaded += 1;
    }
    return loaded;
  }

  async #readCurrent(id: string): Promise<Manifest | null> {
    try {
      const version = semverSchema.parse(
        (await readFile(join(this.#options.dir, id, CURRENT_FILE), 'utf8')).trim(),
      );
      const raw = await readFile(join(this.#options.dir, id, version, 'manifest.json'), 'utf8');
      const manifest = manifestSchema.parse(JSON.parse(raw));
      if (manifest.id === id && manifest.version === version) return manifest;
    } catch {
      // Signalé ci-dessous.
    }
    console.warn(`Jeu importé ignoré (${id}) : version courante illisible.`);
    return null;
  }

  async import(url: string): Promise<Result<Manifest>> {
    const repo = parseGithubRepoUrl(url);
    if (!repo) return failed('Lien de dépôt GitHub invalide.');
    try {
      const archive = await this.#download(repo);
      if (!archive.ok) return archive;
      const platformIds = new Set(
        [...this.#options.catalog.keys()].filter((id) => !this.#options.imported.has(id)),
      );
      const checked = readGameArchive(archive.value, this.#options.limits, platformIds);
      if (!checked.ok) return checked;
      const { manifest, files } = checked.value;
      await this.#store(manifest, files);
      this.#options.catalog.set(manifest.id, manifest);
      this.#options.imported.add(manifest.id);
      return { ok: true, value: manifest };
    } catch (error) {
      console.warn(`Import refusé (${repo.owner}/${repo.repo}) :`, String(error));
      return failed('Import impossible : GitHub ne répond pas ou le disque est plein.');
    }
  }

  async #download({ owner, repo }: GithubRepo): Promise<Result<Uint8Array>> {
    const timeout = this.#options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const response = await this.#fetch(`${GITHUB_API}/repos/${owner}/${repo}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'capslock-server',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: AbortSignal.timeout(timeout),
    });
    if (response.status === 404) return failed('Dépôt introuvable ou sans release publiée.');
    if (response.status === 403 || response.status === 429) {
      return failed('GitHub limite les requêtes : réessaie plus tard.');
    }
    if (!response.ok) return failed(`GitHub répond ${response.status}.`);
    const release = releaseSchema.safeParse(await response.json());
    if (!release.success) return failed('Réponse de GitHub illisible.');
    const asset = release.data.assets.find((item) => item.name === RELEASE_ASSET_NAME);
    if (!asset)
      return failed(`La release ${release.data.tag_name} n'a pas d'archive ${RELEASE_ASSET_NAME}.`);
    if (asset.size > this.#options.limits.maxBytes) return failed('Archive trop grande.');
    if (!asset.browser_download_url.startsWith(DOWNLOAD_PREFIX)) {
      return failed('Adresse de téléchargement inattendue.');
    }
    const download = await this.#fetch(asset.browser_download_url, {
      headers: { 'User-Agent': 'capslock-server' },
      signal: AbortSignal.timeout(timeout),
    });
    if (!download.ok || !download.body) return failed('Téléchargement de l’archive impossible.');
    return this.#readLimited(download.body);
  }

  // La taille annoncée par GitHub ne suffit pas : les octets reçus sont comptés.
  async #readLimited(body: ReadableStream<Uint8Array>): Promise<Result<Uint8Array>> {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of body) {
      total += chunk.byteLength;
      if (total > this.#options.limits.maxBytes) {
        await body.cancel().catch(() => {});
        return failed('Archive trop grande.');
      }
      chunks.push(chunk);
    }
    const data = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, value: data };
  }

  // Une version déjà importée n'est jamais réécrite : une partie en cours garde ses fichiers.
  async #store(manifest: Manifest, files: Map<string, Uint8Array>): Promise<void> {
    const gameDir = join(this.#options.dir, manifest.id);
    const versionDir = join(gameDir, manifest.version);
    await mkdir(gameDir, { recursive: true });
    if (!(await stat(versionDir).catch(() => null))) {
      const temporary = join(gameDir, `.import-${randomUUID()}`);
      try {
        for (const [path, content] of files) {
          const target = join(temporary, path);
          await mkdir(dirname(target), { recursive: true });
          await writeFile(target, content);
        }
        // Deux imports de la même version : le premier arrivé garde son dossier.
        await rename(temporary, versionDir).catch(async (error: unknown) => {
          if (!(await stat(versionDir).catch(() => null))) throw error;
        });
      } finally {
        await rm(temporary, { recursive: true, force: true });
      }
    }
    const current = join(gameDir, `.current-${randomUUID()}`);
    await writeFile(current, manifest.version);
    await rename(current, join(gameDir, CURRENT_FILE));
  }
}
