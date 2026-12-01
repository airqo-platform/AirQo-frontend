import type { SupportedSocialAuthProvider } from './oauth-session';

const STORAGE_KEY = 'airqo:auth:pending_analytics';
const MAX_AGE_MS = 15 * 60 * 1000;

export interface PendingAuthAnalytics {
  mode: 'login' | 'register';
  provider: SupportedSocialAuthProvider;
}

const isProvider = (value: unknown): value is SupportedSocialAuthProvider =>
  value === 'google' ||
  value === 'github' ||
  value === 'linkedin' ||
  value === 'twitter';

export const storePendingAuthAnalytics = (
  mode: PendingAuthAnalytics['mode'],
  provider: SupportedSocialAuthProvider,
  now = Date.now()
): void => {
  if (!isProvider(provider)) return;

  try {
    if (typeof sessionStorage === 'undefined') return;

    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ mode, provider, createdAt: now })
    );
  } catch {
    // Analytics state is best-effort and must not block sign-in.
  }
};

export const clearPendingAuthAnalytics = (): void => {
  try {
    if (typeof sessionStorage === 'undefined') return;

    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Analytics state is best-effort and must not block sign-in.
  }
};

export const consumePendingAuthAnalytics = (
  now = Date.now()
): PendingAuthAnalytics | null => {
  try {
    if (typeof sessionStorage === 'undefined') return null;

    const stored = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (!stored) return null;

    const value = JSON.parse(stored) as {
      mode?: unknown;
      provider?: unknown;
      createdAt?: unknown;
    };
    if (
      (value.mode !== 'login' && value.mode !== 'register') ||
      !isProvider(value.provider) ||
      typeof value.createdAt !== 'number' ||
      value.createdAt > now ||
      now - value.createdAt > MAX_AGE_MS
    ) {
      return null;
    }

    return { mode: value.mode, provider: value.provider };
  } catch {
    return null;
  }
};
