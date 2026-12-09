import type { AccessibilityOptions, PublicPlayer } from '@capslock/protocol';
import { t } from '../i18n/fr';

export interface PublicAccount {
  id: string;
  username: string;
  email: string | null;
  avatar: PublicPlayer['avatar'];
  accessibility: AccessibilityOptions;
  locale: 'fr' | 'en';
  createdAt: string;
}

export interface AuthSessionState {
  available: boolean;
  account: PublicAccount | null;
}

export type AuthApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

type FetchFn = typeof fetch;

interface ErrorBody {
  error?: { message?: unknown };
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ErrorBody;
    if (typeof body?.error?.message === 'string' && body.error.message.trim() !== '') {
      return body.error.message;
    }
  } catch {
    // Corps non JSON : message générique ci-dessous.
  }
  return t.account.networkError;
}

export async function fetchMe(fetchImpl: FetchFn = fetch): Promise<AuthSessionState> {
  try {
    const response = await fetchImpl('/api/auth/me', { credentials: 'same-origin' });
    if (!response.ok) return { available: false, account: null };
    const body = (await response.json()) as {
      available?: unknown;
      account?: PublicAccount | null;
    };
    return {
      available: body.available === true,
      account: body.account ?? null,
    };
  } catch {
    return { available: false, account: null };
  }
}

export async function registerAccount(
  payload: {
    username: string;
    password: string;
    email?: string;
    accessibility?: AccessibilityOptions;
  },
  fetchImpl: FetchFn = fetch,
): Promise<AuthApiResult<PublicAccount>> {
  try {
    const response = await fetchImpl('/api/auth/register', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return { ok: false, error: await readErrorMessage(response) };
    const body = (await response.json()) as { account: PublicAccount };
    return { ok: true, data: body.account };
  } catch {
    return { ok: false, error: t.account.networkError };
  }
}

export async function loginAccount(
  payload: { username: string; password: string },
  fetchImpl: FetchFn = fetch,
): Promise<AuthApiResult<PublicAccount>> {
  try {
    const response = await fetchImpl('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return { ok: false, error: await readErrorMessage(response) };
    const body = (await response.json()) as { account: PublicAccount };
    return { ok: true, data: body.account };
  } catch {
    return { ok: false, error: t.account.networkError };
  }
}

export async function logoutAccount(fetchImpl: FetchFn = fetch): Promise<AuthApiResult<null>> {
  try {
    const response = await fetchImpl('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
    if (!response.ok) return { ok: false, error: await readErrorMessage(response) };
    return { ok: true, data: null };
  } catch {
    return { ok: false, error: t.account.networkError };
  }
}

export async function deleteAccount(fetchImpl: FetchFn = fetch): Promise<AuthApiResult<null>> {
  try {
    const response = await fetchImpl('/api/account', {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    if (!response.ok) return { ok: false, error: await readErrorMessage(response) };
    return { ok: true, data: null };
  } catch {
    return { ok: false, error: t.account.networkError };
  }
}
