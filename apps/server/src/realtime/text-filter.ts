import { NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH } from '@capslock/protocol';
import en from 'naughty-words/en.json' with { type: 'json' };
import fr from 'naughty-words/fr.json' with { type: 'json' };

export const MASK = '***';

const INVISIBLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/gu;
const SPACES = /[\s\p{Zs}]+/gu;
const MARKS = /\p{M}/gu;
const LETTER = /\p{L}/u;

const LIGATURES: Record<string, string> = { œ: 'oe', æ: 'ae', ß: 'ss' };
const SUBSTITUTIONS: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  $: 's',
  '€': 'e',
  '!': 'i',
  '|': 'i',
  '+': 't',
};

export function cleanText(text: string): string {
  return text.normalize('NFKC').replace(SPACES, ' ').replace(INVISIBLE, '').trim();
}

function keyOf(char: string): string {
  const lower = char.toLowerCase();
  const plain = LIGATURES[lower] ?? lower.normalize('NFD').replace(MARKS, '');
  return [...plain].map((c) => SUBSTITUTIONS[c] ?? c).join('');
}

interface Token {
  key: string;
  start: number;
  end: number;
}

// Découpe en mots de lettres. « c.o.n » ou « c o n » redevient un seul mot.
function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let current: Token | null = null;
  let index = 0;
  for (const char of text) {
    const key = keyOf(char);
    if (key !== '' && [...key].every((c) => LETTER.test(c))) {
      current ??= { key: '', start: index, end: index };
      current.key += key;
      current.end = index + char.length;
    } else if (current) {
      tokens.push(current);
      current = null;
    }
    index += char.length;
  }
  if (current) tokens.push(current);
  return mergeSpelledOut(tokens);
}

const SPELLED_OUT_MIN = 3;

function mergeSpelledOut(tokens: Token[]): Token[] {
  const merged: Token[] = [];
  let run: Token[] = [];
  const flush = () => {
    if (run.length >= SPELLED_OUT_MIN) {
      merged.push({
        key: run.map((t) => t.key).join(''),
        start: run[0]!.start,
        end: run.at(-1)!.end,
      });
    } else {
      merged.push(...run);
    }
    run = [];
  };
  for (const token of tokens) {
    const previous = run.at(-1);
    const isLetter = [...token.key].length === 1;
    if (isLetter && (!previous || token.start - previous.end <= 1)) {
      run.push(token);
    } else {
      flush();
      if (isLetter) run.push(token);
      else merged.push(token);
    }
  }
  flush();
  return merged;
}

const collapse = (word: string) => word.replace(/(.)\1+/gu, '$1');

interface BannedEntry {
  words: string[];
}

const MIN_ENTRY_LENGTH = 2;
const PLURAL_MIN_LENGTH = 4;

const entriesByFirstWord = new Map<string, BannedEntry[]>();
for (const phrase of [...fr, ...en]) {
  const words = tokenize(cleanText(phrase)).map((token) => token.key);
  if (words.join('').length < MIN_ENTRY_LENGTH) continue;
  const first = collapse(words[0]!);
  const list = entriesByFirstWord.get(first) ?? [];
  list.push({ words });
  entriesByFirstWord.set(first, list);
}

// Accepte les lettres répétées (« connnard ») et le pluriel des mots de 4 lettres et plus.
function sameWord(typed: string, banned: string): boolean {
  const matches = (candidate: string) =>
    collapse(candidate) === collapse(banned) && candidate.length >= banned.length;
  if (matches(typed)) return true;
  return banned.length >= PLURAL_MIN_LENGTH && /[sx]$/u.test(typed) && matches(typed.slice(0, -1));
}

function candidates(word: string): BannedEntry[] {
  const plural = /[sx]$/u.test(word)
    ? (entriesByFirstWord.get(collapse(word.slice(0, -1))) ?? [])
    : [];
  return [...(entriesByFirstWord.get(collapse(word)) ?? []), ...plural];
}

interface Match {
  start: number;
  end: number;
}

function findBanned(text: string): Match[] {
  const tokens = tokenize(text);
  const matches: Match[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const length = candidates(tokens[i]!.key)
      .filter(({ words }) =>
        words.every((word, offset) => {
          const token = tokens[i + offset];
          return token !== undefined && sameWord(token.key, word);
        }),
      )
      .reduce((longest, { words }) => Math.max(longest, words.length), 0);
    if (length === 0) continue;
    matches.push({ start: tokens[i]!.start, end: tokens[i + length - 1]!.end });
    i += length - 1;
  }
  return matches;
}

export function containsBanned(text: string): boolean {
  return findBanned(cleanText(text)).length > 0;
}

export type NicknameResult = { ok: true; nickname: string } | { ok: false; message: string };

export function filterNickname(raw: string): NicknameResult {
  const nickname = cleanText(raw);
  const length = [...nickname].length;
  if (length < NICKNAME_MIN_LENGTH || length > NICKNAME_MAX_LENGTH) {
    return {
      ok: false,
      message: `Le pseudo doit faire ${NICKNAME_MIN_LENGTH} à ${NICKNAME_MAX_LENGTH} caractères visibles.`,
    };
  }
  if (findBanned(nickname).length > 0) {
    return { ok: false, message: 'Ce pseudo n’est pas accepté. Choisis-en un autre.' };
  }
  return { ok: true, nickname };
}

// Texte de jeu : les mots interdits sont masqués. Rend null si rien de visible ne reste.
export function filterGameText(raw: string): string | null {
  const text = cleanText(raw);
  if (text === '') return null;
  let masked = text;
  for (const { start, end } of findBanned(text).reverse()) {
    masked = masked.slice(0, start) + MASK + masked.slice(end);
  }
  return masked;
}
