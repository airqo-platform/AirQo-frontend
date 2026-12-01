import { buildRouteTemplate } from '@/modules/usage/utils/usageTracking';

type RouteParams = Record<string, string | string[]>;

const KNOWN_DYNAMIC_ROUTE_TEMPLATES = [
  '/system/feedback/:dynamic',
  '/system/users/:dynamic',
  '/system/roles-permissions/:dynamic',
  '/system/clients/:dynamic',
  '/system/team-members/:dynamic',
  '/system/api-keys/:dynamic',
  '/system/billing/customers/:dynamic',
  '/system/billing/invoices/:dynamic',
  '/system/billing/invoices/:dynamic/edit',
  '/system/user-statistics/:dynamic',
  '/system/organizations/:dynamic',
  '/system/learn/:dynamic',
  '/system/surveys/:dynamic',
  '/user/data-export/sites/:dynamic',
  '/user/creation/individual/interest/:dynamic/:dynamic',
  '/user/delete/confirm/:dynamic',
  '/user/air-quality/analytics/sites/:dynamic',
  '/org/:dynamic',
  '/org/:dynamic/dashboard',
  '/org/:dynamic/login',
  '/org/:dynamic/register',
  '/org/:dynamic/forgot-password',
  '/org/:dynamic/data-export/sites/:dynamic',
  '/org/:dynamic/members/:dynamic',
  '/org/:dynamic/roles/:dynamic',
  '/org/:dynamic/air-quality/analytics',
  '/org/:dynamic/air-quality/rankings',
  '/org/:dynamic/map',
] as const;

const looksLikeOpaqueIdentifier = (segment: string): boolean =>
  /^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(segment) ||
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    segment
  ) ||
  /^\d{5,}$/.test(segment) ||
  (segment.length >= 24 && /^[A-Za-z0-9_.=+-]+$/.test(segment));

const getKnownDynamicSegmentIndexes = (pathname: string): Set<number> => {
  const segments = pathname.split('/');
  const dynamicIndexes = new Set<number>();

  // Every organization URL has a dynamic tenant slug, including routes that
  // do not have another dynamic parameter.
  if (segments[1] === 'org' && segments.length > 2) {
    dynamicIndexes.add(2);
  }

  for (const template of KNOWN_DYNAMIC_ROUTE_TEMPLATES) {
    const templateSegments = template.split('/');
    if (
      templateSegments.length !== segments.length ||
      templateSegments.some(
        (templateSegment, index) =>
          templateSegment !== ':dynamic' && templateSegment !== segments[index]
      )
    ) {
      continue;
    }

    templateSegments.forEach((segment, index) => {
      if (segment === ':dynamic') dynamicIndexes.add(index);
    });
    break;
  }

  return dynamicIndexes;
};

/** Returns a route template safe for analytics, excluding dynamic values. */
export const sanitizeAnalyticsPath = (
  pathname: string | null | undefined,
  params: RouteParams = {}
): string => {
  if (!pathname || !pathname.startsWith('/')) {
    return '/unresolved';
  }

  const cleanPathname = pathname.split(/[?#]/, 1)[0];
  const routeTemplate = buildRouteTemplate(cleanPathname, params);
  if (!routeTemplate) {
    return '/unresolved';
  }

  const knownDynamicIndexes = getKnownDynamicSegmentIndexes(routeTemplate);

  return routeTemplate
    .split('/')
    .map((segment, index) => {
      if (segment.startsWith('[') && segment.endsWith(']')) {
        return segment;
      }

      let decodedSegment = segment;
      try {
        decodedSegment = decodeURIComponent(segment);
      } catch {
        // Keep the encoded value; opaque-looking encoded values are redacted below.
      }

      return (
        knownDynamicIndexes.has(index) ||
        decodedSegment.includes('/') ||
        decodedSegment.includes('\\') ||
        looksLikeOpaqueIdentifier(decodedSegment)
      )
        ? ':dynamic'
        : segment;
    })
    .join('/');
};
