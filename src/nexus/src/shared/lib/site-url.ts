const configuredBaseUrl =
  process.env.NEXT_PUBLIC_BASE_URL?.trim() || 'https://nexus.airqo.net';

export const publicSiteOrigin = new URL(configuredBaseUrl).origin;
