import { randomBytes } from 'node:crypto';
import {
  DEFAULT_ACCESSIBILITY_OPTIONS,
  accessibilityOptionsSchema,
  avatarSchema,
  localeSchema,
  type AccessibilityOptions,
  type PublicPlayer,
} from '@capslock/protocol';
import { z } from 'zod';
import { SlidingWindowLimiter } from '../realtime/rate-limit.ts';
import { filterNickname } from '../realtime/text-filter.ts';
import { SESSION_TTL_MS } from './cookies.ts';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  dummyVerifyPassword,
  hashPassword,
  verifyPassword,
} from './password.ts';

// 5 échecs par 15 minutes et par compte (SECURITY.md, section 4).
export const LOGIN_FAILURE_LIMIT = 5;
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;

const SESSION_ID_BYTES = 32;
const DEFAULT_AVATAR: PublicPlayer['avatar'] = { type: 'preset', id: 'default' };

export type Locale = 'fr' | 'en';

export interface AccountRecord {
  id: string;
  username: string;
  passwordHash: string;
  email: string | null;
  avatar: unknown;
  accessibility: unknown;
  locale: Locale;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  accountId: string;
  expiresAt: Date;
  createdAt: Date;
  account?: AccountRecord;
}

export interface PublicAccount {
  id: string;
  username: string;
  email: string | null;
  avatar: PublicPlayer['avatar'];
  accessibility: AccessibilityOptions;
  locale: Locale;
  createdAt: string;
}

// Sous-ensemble de PrismaClient utilisé par AuthService : facilement simulable en test unitaire.
export interface AuthStore {
  account: {
    findUnique(args: {
      where: { id?: string; username?: string; email?: string };
    }): Promise<AccountRecord | null>;
    create(args: {
      data: {
        username: string;
        passwordHash: string;
        email: string | null;
        avatar: PublicPlayer['avatar'];
        accessibility: AccessibilityOptions;
        locale: Locale;
      };
    }): Promise<AccountRecord>;
    delete(args: { where: { id: string } }): Promise<unknown>;
  };
  session: {
    create(args: {
      data: { id: string; accountId: string; expiresAt: Date };
    }): Promise<SessionRecord>;
    findUnique(args: {
      where: { id: string };
      include: { account: true };
    }): Promise<(SessionRecord & { account: AccountRecord }) | null>;
    deleteMany(args: { where: { id: string } }): Promise<unknown>;
  };
}

export type AuthErrorCode =
  | 'invalid-payload'
  | 'username-taken'
  | 'email-taken'
  | 'invalid-credentials'
  | 'rate-limited'
  | 'unauthorized';

export type AuthError = { code: AuthErrorCode; message: string };
export type AuthResult<T> = { ok: true; value: T } | { ok: false; error: AuthError };

const optionalEmailSchema = z
  .union([z.string().trim().max(254), z.null(), z.undefined()])
  .optional()
  .transform((value) => (value === null || value === undefined || value === '' ? null : value))
  .refine(
    (value) => value === null || z.email().safeParse(value).success,
    'Adresse e-mail invalide.',
  );

const registerSchema = z.object({
  username: z.string(),
  password: z
    .string()
    .min(
      PASSWORD_MIN_LENGTH,
      `Le mot de passe doit faire au moins ${PASSWORD_MIN_LENGTH} caractères.`,
    )
    .max(
      PASSWORD_MAX_LENGTH,
      `Le mot de passe doit faire au plus ${PASSWORD_MAX_LENGTH} caractères.`,
    ),
  email: optionalEmailSchema,
  avatar: avatarSchema.optional(),
  accessibility: accessibilityOptionsSchema.optional(),
  locale: localeSchema.optional(),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Indique ton pseudo.'),
  password: z.string().min(1, 'Indique ton mot de passe.').max(PASSWORD_MAX_LENGTH),
});

function fail<T>(code: AuthErrorCode, message: string): AuthResult<T> {
  return { ok: false, error: { code, message } };
}

function toPublicAccount(record: AccountRecord): PublicAccount {
  const avatar = avatarSchema.safeParse(record.avatar);
  const accessibility = accessibilityOptionsSchema.safeParse(record.accessibility);
  return {
    id: record.id,
    username: record.username,
    email: record.email,
    avatar: avatar.success ? avatar.data : DEFAULT_AVATAR,
    accessibility: accessibility.success
      ? accessibility.data
      : { ...DEFAULT_ACCESSIBILITY_OPTIONS },
    locale: record.locale,
    createdAt: record.createdAt.toISOString(),
  };
}

function newSessionId(): string {
  return randomBytes(SESSION_ID_BYTES).toString('base64url');
}

function isUniqueConstraintError(error: unknown, field: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: unknown; meta?: { target?: unknown } };
  if (candidate.code !== 'P2002') return false;
  const target = candidate.meta?.target;
  if (Array.isArray(target)) return target.includes(field);
  return typeof target === 'string' && target.includes(field);
}

export interface AuthServiceOptions {
  now?: () => number;
  loginLimiter?: SlidingWindowLimiter;
}

export class AuthService {
  private readonly store: AuthStore;
  private readonly now: () => number;
  private readonly loginLimiter: SlidingWindowLimiter;

  constructor(store: AuthStore, options: AuthServiceOptions = {}) {
    this.store = store;
    this.now = options.now ?? (() => Date.now());
    this.loginLimiter =
      options.loginLimiter ??
      new SlidingWindowLimiter(LOGIN_FAILURE_LIMIT, LOGIN_FAILURE_WINDOW_MS);
  }

  async register(
    input: unknown,
  ): Promise<AuthResult<{ account: PublicAccount; sessionId: string }>> {
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return fail('invalid-payload', firstIssue?.message ?? 'Données d’inscription invalides.');
    }

    const nicknameCheck = filterNickname(parsed.data.username);
    if (!nicknameCheck.ok) {
      return fail('invalid-payload', nicknameCheck.message);
    }

    const username = nicknameCheck.nickname;
    const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;

    if (await this.store.account.findUnique({ where: { username } })) {
      return fail('username-taken', 'Ce pseudo est déjà utilisé.');
    }
    if (email && (await this.store.account.findUnique({ where: { email } }))) {
      return fail('email-taken', 'Cette adresse e-mail est déjà utilisée.');
    }

    const passwordHash = await hashPassword(parsed.data.password);
    let record: AccountRecord;
    try {
      record = await this.store.account.create({
        data: {
          username,
          passwordHash,
          email,
          avatar: parsed.data.avatar ?? DEFAULT_AVATAR,
          accessibility: parsed.data.accessibility ?? { ...DEFAULT_ACCESSIBILITY_OPTIONS },
          locale: parsed.data.locale ?? 'fr',
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error, 'username')) {
        return fail('username-taken', 'Ce pseudo est déjà utilisé.');
      }
      if (isUniqueConstraintError(error, 'email')) {
        return fail('email-taken', 'Cette adresse e-mail est déjà utilisée.');
      }
      throw error;
    }

    const sessionId = await this.createSession(record.id);
    return { ok: true, value: { account: toPublicAccount(record), sessionId } };
  }

  async login(input: unknown): Promise<AuthResult<{ account: PublicAccount; sessionId: string }>> {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return fail('invalid-payload', firstIssue?.message ?? 'Identifiants incomplets.');
    }

    const username = parsed.data.username;
    const rateKey = username.toLowerCase();
    if (this.loginLimiter.isBlocked(rateKey)) {
      return fail('rate-limited', 'Trop de tentatives échouées. Réessaie dans 15 minutes.');
    }

    const record = await this.store.account.findUnique({ where: { username } });
    if (!record) {
      await dummyVerifyPassword(parsed.data.password);
      this.loginLimiter.hit(rateKey);
      return fail('invalid-credentials', 'Pseudo ou mot de passe incorrect.');
    }

    const valid = await verifyPassword(parsed.data.password, record.passwordHash);
    if (!valid) {
      this.loginLimiter.hit(rateKey);
      return fail('invalid-credentials', 'Pseudo ou mot de passe incorrect.');
    }

    const sessionId = await this.createSession(record.id);
    return { ok: true, value: { account: toPublicAccount(record), sessionId } };
  }

  async getSessionAccount(sessionId: string | null): Promise<PublicAccount | null> {
    if (!sessionId) return null;
    const session = await this.store.session.findUnique({
      where: { id: sessionId },
      include: { account: true },
    });
    if (!session) return null;
    if (session.expiresAt.getTime() <= this.now()) {
      await this.store.session.deleteMany({ where: { id: sessionId } });
      return null;
    }
    return toPublicAccount(session.account);
  }

  async logout(sessionId: string | null): Promise<void> {
    if (!sessionId) return;
    await this.store.session.deleteMany({ where: { id: sessionId } });
  }

  async deleteAccount(sessionId: string | null): Promise<AuthResult<null>> {
    const account = await this.getSessionAccount(sessionId);
    if (!account) {
      return fail('unauthorized', 'Connecte-toi pour supprimer ton compte.');
    }
    await this.store.account.delete({ where: { id: account.id } });
    return { ok: true, value: null };
  }

  private async createSession(accountId: string): Promise<string> {
    const id = newSessionId();
    const expiresAt = new Date(this.now() + SESSION_TTL_MS);
    await this.store.session.create({ data: { id, accountId, expiresAt } });
    return id;
  }
}
