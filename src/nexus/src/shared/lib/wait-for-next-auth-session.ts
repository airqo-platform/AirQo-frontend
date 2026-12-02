import type { Session } from 'next-auth';
import { getSessionAccessTokenFromSession } from '@/shared/services/sessionAuthToken';

const DEFAULT_SESSION_TIMEOUT_MS = 15_000;
const DEFAULT_SESSION_POLL_INTERVAL_MS = 250;

interface WaitForNextAuthSessionOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
  fetchSession?: typeof fetch;
}

/**
 * Waits for NextAuth's session cookie to become visible after credentials
 * sign-in. Only successful reads that have not observed the expected session
 * are polled again; failed, network, and aborted requests fail once.
 */
export const waitForNextAuthSession = async (
  shouldContinue: () => boolean,
  expectedAccessToken: string | null,
  {
    timeoutMs = DEFAULT_SESSION_TIMEOUT_MS,
    pollIntervalMs = DEFAULT_SESSION_POLL_INTERVAL_MS,
    fetchSession = fetch,
  }: WaitForNextAuthSessionOptions = {}
): Promise<Session | null> => {
  const deadline = Date.now() + timeoutMs;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    do {
      if (!shouldContinue() || controller.signal.aborted) return null;

      const response = await fetchSession('/api/auth/session', {
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!response.ok) return null;

      const session = (await response.json()) as Session | null;
      if (
        !shouldContinue() ||
        controller.signal.aborted ||
        Date.now() > deadline
      ) {
        return null;
      }

      const tokenMatches =
        expectedAccessToken === null ||
        getSessionAccessTokenFromSession(session) === expectedAccessToken;

      if (session?.user && tokenMatches) return session;

      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) return null;

      await new Promise<void>(resolve =>
        setTimeout(resolve, Math.min(pollIntervalMs, remainingMs))
      );
    } while (shouldContinue() && !controller.signal.aborted);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }

  return null;
};
