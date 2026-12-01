import { buildRouteTemplate } from '@/modules/usage/utils/usageTracking';

type RouteParams = Record<string, string | string[]>;

const looksLikeOpaqueIdentifier = (segment: string): boolean =>
  /^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(segment) ||
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    segment
  ) ||
  /^\d{5,}$/.test(segment) ||
  (segment.length >= 24 && /^[A-Za-z0-9_.=+-]+$/.test(segment));

/** Returns a route template safe for analytics, excluding dynamic values. */
export const sanitizeAnalyticsPath = (
  pathname: string | null | undefined,
  params: RouteParams = {}
): string => {
  if (!pathname || !pathname.startsWith('/')) {
    return '/unresolved';
  }

  const routeTemplate = buildRouteTemplate(pathname, params);
  if (!routeTemplate) {
    return '/unresolved';
  }

  return routeTemplate
    .split('/')
    .map(segment => {
      if (segment.startsWith('[') && segment.endsWith(']')) {
        return segment;
      }

      let decodedSegment = segment;
      try {
        decodedSegment = decodeURIComponent(segment);
      } catch {
        // Keep the encoded value; opaque-looking encoded values are redacted below.
      }

      return decodedSegment.includes('/') ||
        decodedSegment.includes('\\') ||
        looksLikeOpaqueIdentifier(decodedSegment)
        ? ':dynamic'
        : segment;
    })
    .join('/');
};
