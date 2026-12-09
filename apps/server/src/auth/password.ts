import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

// Recommandations OWASP pour argon2id (SECURITY.md, section 7).
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

const ARGON2_VERSION = 19;
const ARGON2_MEMORY_KIB = 19_456;
const ARGON2_PASSES = 2;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LENGTH = 32;
const SALT_BYTES = 16;

// Empreinte factice utilisée quand un compte n'existe pas pour éviter un oracle de temps.
const DUMMY_SALT = Buffer.alloc(SALT_BYTES, 7);

interface Argon2Params {
  memory: number;
  passes: number;
  parallelism: number;
  salt: Buffer;
  hash: Buffer;
}

function deriveArgon2id(
  password: string,
  salt: Buffer,
  params: { memory: number; passes: number; parallelism: number; tagLength: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: password,
        nonce: salt,
        memory: params.memory,
        passes: params.passes,
        parallelism: params.parallelism,
        tagLength: params.tagLength,
      },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      },
    );
  });
}

function toBase64Unpadded(buffer: Buffer): string {
  return buffer.toString('base64').replace(/=+$/, '');
}

function parsePhcHash(encoded: string): Argon2Params | null {
  const parts = encoded.split('$');
  if (parts.length !== 6 || parts[0] !== '' || parts[1] !== 'argon2id') return null;
  if (parts[2] !== `v=${ARGON2_VERSION}`) return null;

  const match = /^m=(\d+),t=(\d+),p=(\d+)$/.exec(parts[3] ?? '');
  if (!match) return null;

  const memory = Number(match[1]);
  const passes = Number(match[2]);
  const parallelism = Number(match[3]);
  if (memory < 8 || passes < 1 || parallelism < 1) return null;

  const salt = Buffer.from(parts[4] ?? '', 'base64');
  const hash = Buffer.from(parts[5] ?? '', 'base64');
  if (salt.length < 8 || hash.length < 16) return null;

  return { memory, passes, parallelism, salt, hash };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await deriveArgon2id(password, salt, {
    memory: ARGON2_MEMORY_KIB,
    passes: ARGON2_PASSES,
    parallelism: ARGON2_PARALLELISM,
    tagLength: ARGON2_TAG_LENGTH,
  });
  return `$argon2id$v=${ARGON2_VERSION}$m=${ARGON2_MEMORY_KIB},t=${ARGON2_PASSES},p=${ARGON2_PARALLELISM}$${toBase64Unpadded(salt)}$${toBase64Unpadded(hash)}`;
}

export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  const parsed = parsePhcHash(encodedHash);
  if (!parsed) return false;
  const computed = await deriveArgon2id(password, parsed.salt, {
    memory: parsed.memory,
    passes: parsed.passes,
    parallelism: parsed.parallelism,
    tagLength: parsed.hash.length,
  });
  return computed.length === parsed.hash.length && timingSafeEqual(computed, parsed.hash);
}

// Exécute un calcul argon2id factice pour garder un temps de réponse proche si le compte n'existe pas.
export async function dummyVerifyPassword(password: string): Promise<void> {
  await deriveArgon2id(password, DUMMY_SALT, {
    memory: ARGON2_MEMORY_KIB,
    passes: ARGON2_PASSES,
    parallelism: ARGON2_PARALLELISM,
    tagLength: ARGON2_TAG_LENGTH,
  });
}
