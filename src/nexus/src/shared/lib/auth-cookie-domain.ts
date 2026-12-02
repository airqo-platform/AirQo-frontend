export type CookieDomainWarning =
  | { kind: 'host-mismatch'; configuredCookieDomain: string; host: string }
  | {
      kind: 'invalid-reference-url';
      configuredCookieDomain: string;
      referenceUrl: string;
    };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export const shouldUseSecureAuthCookies = (
  isProduction: boolean,
  authUrl: string | undefined
): boolean => {
  if (!authUrl) return isProduction;

  try {
    const parsedUrl = new URL(authUrl);
    if (parsedUrl.protocol === 'https:') return true;

    const host = parsedUrl.hostname.toLowerCase();
    const isLocalHost = LOCAL_HOSTS.has(host) || host.endsWith('.localhost');

    if (parsedUrl.protocol === 'http:' && isLocalHost) return false;

    return isProduction;
  } catch {
    return isProduction;
  }
};

/**
 * Resolve the NextAuth cookie domain from the configured app URL. This stays
 * pure so auth config can call it after the request route has resolved its URL.
 */
export const resolveAuthCookieDomain = (
  configuredCookieDomain: string | undefined,
  referenceUrl: string | undefined,
  warn?: (warning: CookieDomainWarning) => void
): string | undefined => {
  if (!configuredCookieDomain) {
    return undefined;
  }

  if (!referenceUrl) {
    return undefined;
  }

  let host: string;
  try {
    host = new URL(referenceUrl).hostname.toLowerCase();
  } catch {
    warn?.({
      kind: 'invalid-reference-url',
      configuredCookieDomain,
      referenceUrl,
    });
    return undefined;
  }

  if (LOCAL_HOSTS.has(host)) {
    return undefined;
  }

  const normalizedDomain = configuredCookieDomain
    .replace(/^\./, '')
    .toLowerCase();
  const hostMatches =
    host === normalizedDomain || host.endsWith(`.${normalizedDomain}`);

  if (hostMatches) {
    return configuredCookieDomain;
  }

  warn?.({ kind: 'host-mismatch', configuredCookieDomain, host });
  return undefined;
};
