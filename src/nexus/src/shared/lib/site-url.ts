const configuredBaseUrl =
  process.env.NEXT_PUBLIC_BASE_URL?.trim() || 'https://nexus.airqo.net';

export const publicSiteOrigin = new URL(configuredBaseUrl).origin;

type HeaderReader = Pick<Headers, 'get'>;

/** Resolve the current request origin for metadata rendered by a deployment. */
export function getRequestMetadataBase(
  requestHeaders: HeaderReader
): URL | undefined {
  const forwardedHost = requestHeaders.get('x-forwarded-host');
  const host =
    forwardedHost?.split(',')[0]?.trim() || requestHeaders.get('host')?.trim();

  if (!host) return undefined;

  const forwardedProtocol = requestHeaders
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  const protocol =
    forwardedProtocol === 'http' || forwardedProtocol === 'https'
      ? forwardedProtocol
      : process.env.NODE_ENV === 'production'
        ? 'https'
        : 'http';

  try {
    const metadataBase = new URL(`${protocol}://${host}`);
    if (
      metadataBase.username ||
      metadataBase.password ||
      metadataBase.pathname !== '/' ||
      metadataBase.search ||
      metadataBase.hash
    ) {
      return undefined;
    }

    return metadataBase;
  } catch {
    return undefined;
  }
}
