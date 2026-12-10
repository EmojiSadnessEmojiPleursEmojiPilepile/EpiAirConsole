import { describe, expect, it } from 'vitest';
import {
  gameUrl,
  githubRepoUrlSchema,
  localGameUrlSchema,
  normalizeLocalGameUrl,
  parseGithubRepoUrl,
} from './external-games.ts';

describe('lien d’un dépôt GitHub', () => {
  it.each([
    ['https://github.com/org/emoji-arc', { owner: 'org', repo: 'emoji-arc' }],
    ['https://github.com/org/emoji-arc/', { owner: 'org', repo: 'emoji-arc' }],
    ['https://github.com/org/emoji-arc.git', { owner: 'org', repo: 'emoji-arc' }],
    ['  https://github.com/Org-2/jeu.v2  ', { owner: 'Org-2', repo: 'jeu.v2' }],
  ])('lit %s', (url, repo) => {
    expect(parseGithubRepoUrl(url)).toEqual(repo);
    expect(githubRepoUrlSchema.safeParse(url).success).toBe(true);
  });

  it.each([
    'http://github.com/org/repo',
    'https://github.com/org',
    'https://github.com/org/repo/releases',
    'https://github.com/org/..',
    'https://github.com.evil.example/org/repo',
    'https://gitlab.com/org/repo',
    'github.com/org/repo',
  ])('refuse %s', (url) => {
    expect(parseGithubRepoUrl(url)).toBeNull();
    expect(githubRepoUrlSchema.safeParse(url).success).toBe(false);
  });
});

describe('adresse d’un jeu local', () => {
  it.each([
    ['http://localhost:5175', 'http://localhost:5175/'],
    ['http://127.0.0.1:5175/jeu', 'http://127.0.0.1:5175/jeu/'],
    ['https://[::1]:4000/', 'https://[::1]:4000/'],
  ])('accepte %s', (url, normalized) => {
    expect(normalizeLocalGameUrl(url)).toBe(normalized);
    expect(localGameUrlSchema.parse(url)).toBe(normalized);
  });

  it.each([
    'http://192.168.1.20:5175/',
    'http://localhost.example.com/',
    'http://user:pass@localhost:5175/',
    'http://localhost:5175/?jeu=1',
    'file:///C:/jeu/index.html',
    'javascript:alert(1)',
    'pas une adresse',
  ])('refuse %s', (url) => {
    expect(normalizeLocalGameUrl(url)).toBeNull();
    expect(localGameUrlSchema.safeParse(url).success).toBe(false);
  });
});

describe('adresse de la page du jeu', () => {
  it('dépend de la source du jeu', () => {
    const game = { id: 'demo', version: '1.2.0', entry: 'index.html' };
    expect(gameUrl('platform', game)).toBe('/games/demo/index.html');
    expect(gameUrl('imported', game)).toBe('/imported-games/demo/1.2.0/index.html');
    expect(gameUrl('local', game, 'http://localhost:5175/')).toBe(
      'http://localhost:5175/index.html',
    );
  });
});
