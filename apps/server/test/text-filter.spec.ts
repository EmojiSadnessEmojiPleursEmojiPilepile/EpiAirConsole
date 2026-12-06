import { describe, expect, it } from 'vitest';
import {
  MASK,
  cleanText,
  containsBanned,
  filterGameText,
  filterNickname,
} from '../src/realtime/text-filter.ts';

describe('nettoyage', () => {
  it('applique NFKC', () => {
    expect(cleanText('ｃａｆé')).toBe('café');
    expect(cleanText('ﬁn')).toBe('fin');
  });

  it('retire les caractères invisibles et de contrôle', () => {
    expect(cleanText('Zo​é\u0007‮')).toBe('Zoé');
    expect(cleanText('  deux \n\t mots  ')).toBe('deux mots');
  });
});

describe('mots interdits', () => {
  it.each(['connard', 'salope', 'fuck', 'shit', 'enculé'])('trouve « %s »', (word) => {
    expect(containsBanned(word)).toBe(true);
  });

  it.each([
    ['majuscules', 'CONNARD'],
    ['accents retirés', 'encule'],
    ['accents ajoutés', 'cönnàrd'],
    ['chiffres', 'c0nn4rd'],
    ['symboles', '$h!t'],
    ['lettres répétées', 'connnnnard'],
    ['lettres séparées', 'c.o.n.n.a.r.d'],
    ['lettres espacées', 'f u c k'],
    ['pluriel', 'connards'],
    ['caractères invisibles', 'con​nard'],
    ['pleine chasse', 'ｃｏｎｎａｒｄ'],
    ['expression', 'brouter le cresson'],
  ])('trouve une variante : %s', (_, text) => {
    expect(containsBanned(text)).toBe(true);
  });

  it.each([
    'Scunthorpe',
    'concours',
    'cultiver',
    'assassin',
    'therapist',
    'un cône glacé',
    'bitter',
    'pros and cons',
    'Bonjour à tous',
    'class',
  ])('ne bloque pas un mot correct : « %s »', (text) => {
    expect(containsBanned(text)).toBe(false);
  });
});

describe('pseudos', () => {
  it('accepte et nettoie un pseudo correct', () => {
    expect(filterNickname('  Zoé​ ')).toEqual({ ok: true, nickname: 'Zoé' });
  });

  it('refuse un pseudo trop court une fois nettoyé', () => {
    expect(filterNickname('a​​')).toMatchObject({ ok: false });
  });

  it('refuse un pseudo de plus de 16 caractères', () => {
    expect(filterNickname('a'.repeat(17))).toMatchObject({ ok: false });
    expect(filterNickname('a'.repeat(16))).toMatchObject({ ok: true });
  });

  it('refuse un pseudo injurieux sans répéter le mot', () => {
    const result = filterNickname('C0nnard');
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result).toLowerCase()).not.toContain('nnard');
  });
});

describe('textes de jeu', () => {
  it('masque seulement les mots interdits', () => {
    expect(filterGameText('Espèce de c0nnard, bravo !')).toBe(`Espèce de ${MASK}, bravo !`);
    expect(filterGameText('fuck this shit')).toBe(`${MASK} this ${MASK}`);
  });

  it('masque une expression entière', () => {
    expect(filterGameText('va brouter le cresson')).toBe(`va ${MASK}`);
  });

  it('laisse un texte correct sans changement', () => {
    expect(filterGameText('Le concours de Scunthorpe')).toBe('Le concours de Scunthorpe');
  });

  it('rend null pour un texte vide une fois nettoyé', () => {
    expect(filterGameText(' ​ ')).toBeNull();
  });
});
