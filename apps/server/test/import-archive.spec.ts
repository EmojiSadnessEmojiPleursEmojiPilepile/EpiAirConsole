import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readGameArchive } from '../src/import/archive.ts';
import { gameZip } from './fixtures/archive.ts';

const limits = { maxBytes: 1024 * 1024, maxFiles: 20 };

function refusal(data: Uint8Array, platformIds?: Set<string>): string {
  const result = readGameArchive(data, limits, platformIds);
  if (result.ok) throw new Error('Archive acceptée.');
  expect(result.error.code).toBe('import-failed');
  return result.error.message;
}

describe('vérification de l’archive d’un jeu', () => {
  it('accepte une archive valide', () => {
    const result = readGameArchive(gameZip(), limits);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.manifest.id).toBe('emoji-arc');
    expect([...result.value.files.keys()].sort()).toEqual([
      'CREDITS.md',
      'dist/assets/main.js',
      'dist/index.html',
      'manifest.json',
    ]);
  });

  it('refuse un chemin qui sort du dossier du jeu', () => {
    expect(refusal(gameZip({ '../evil.js': strToU8('x') }))).toMatch(/Chemin refusé/);
    expect(refusal(gameZip({ dist: { '../../evil.js': strToU8('x') } }))).toMatch(/Chemin refusé/);
  });

  it('refuse un chemin absolu', () => {
    expect(refusal(zipSync({ '/etc/evil.js': strToU8('x') }))).toMatch(/Chemin refusé/);
  });

  it('refuse un lien symbolique', () => {
    const link = zipSync({
      'link.txt': [strToU8('/etc/passwd'), { os: 3, attrs: (0o120777 << 16) >>> 0 }],
    });
    expect(refusal(link)).toMatch(/Lien symbolique/);
  });

  it('refuse une extension non autorisée', () => {
    expect(refusal(gameZip({ 'run.sh': strToU8('rm -rf /') }))).toMatch(/Type de fichier/);
  });

  it('refuse une archive trop grande', () => {
    expect(refusal(new Uint8Array(limits.maxBytes + 1))).toBe('Archive trop grande.');
  });

  it('refuse un jeu décompressé trop grand', () => {
    const big = new Uint8Array(limits.maxBytes + 1);
    expect(refusal(gameZip({ 'big.txt': big }))).toMatch(/décompressé trop grand/);
  });

  it('refuse trop de fichiers', () => {
    const many = Object.fromEntries(
      Array.from({ length: limits.maxFiles }, (_, i) => [`f${i}.txt`, strToU8('x')]),
    );
    expect(refusal(gameZip(many))).toMatch(/Trop de fichiers/);
  });

  it('refuse un fichier qui n’est pas un zip', () => {
    expect(refusal(strToU8('pas un zip'))).toBe('Archive zip illisible.');
  });

  it('refuse un manifeste absent, illisible ou invalide', () => {
    expect(refusal(zipSync({ 'CREDITS.md': strToU8('x') }))).toMatch(/manifest.json manque/);
    expect(refusal(gameZip({ 'manifest.json': strToU8('{') }))).toMatch(/illisible/);
    expect(refusal(gameZip({}, { controllerComponents: [] }))).toMatch(/Manifeste invalide/);
    expect(refusal(gameZip({}, { protocol: 99 }))).toMatch(/Protocole 99/);
  });

  it('refuse un fichier d’entrée ou de crédits absent', () => {
    expect(refusal(gameZip({}, { entry: 'jeu.html' }))).toMatch(/entrée absent/);
    expect(refusal(gameZip({}, { credits: 'AUTEURS.md' }))).toMatch(/crédits absent/);
  });

  it('refuse l’id d’un jeu de la plateforme', () => {
    expect(refusal(gameZip(), new Set(['emoji-arc']))).toMatch(/déjà pris/);
  });
});
