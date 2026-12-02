import posthog from 'posthog-js';
import type { BeforeSendFn, PostHog } from 'posthog-js';
import ReactGA from 'react-ga4';
import {
  AIRQO_APP_NAME,
  AIRQO_APP_VERSION,
  GA_MEASUREMENT_ID,
} from './analyticsConstants';
import { sanitizeAnalyticsPath } from '@/shared/lib/analytics-route';

const ANALYTICS_EVENT_REDACTIONS = new Set([
  'email',
  'user_email',
  'phone',
  'phone_number',
  'password',
  'token',
  'user_id',
  'userid',
  'name',
  'user_name',
  'username',
  'first_name',
  'last_name',
  'full_name',
  'site_id',
  'site_ids',
  'location_id',
  'location_ids',
  'site_name',
  'location_name',
  'chart_title',
  'title',
  'user_email_hash',
  'message_hash',
  'search_term_hashed',
  'location_id_hashed',
  'location_name_hashed',
  'location_names_hashed',
  'site_id_hashed',
  'selected_site_ids_hashed',
  'selected_grid_ids_hashed',
  'search_term',
  'search_query',
  'query',
  'filter_value',
]);

const isSensitiveAnalyticsKey = (key: string): boolean => {
  const normalizedKey = key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();
  if (
    normalizedKey === 'has_token' ||
    normalizedKey === 'token_status' ||
    normalizedKey === 'distinct_id' ||
    normalizedKey === '$anon_distinct_id' ||
    normalizedKey === '$device_id' ||
    normalizedKey === '$session_id'
  ) {
    return false;
  }

  return (
    ANALYTICS_EVENT_REDACTIONS.has(normalizedKey) ||
    /(?:^|_)(?:id|ids)(?:_hashed)?$/i.test(normalizedKey) ||
    /(?:^|_)(?:password|token|secret|authorization|api_key)(?:_|$)|(?:email|phone)/i.test(
      normalizedKey
    ) ||
    /(?:^|_)(?:site|location)_ids?$/i.test(normalizedKey) ||
    /(?:^|_)(?:site|location)_names?$/i.test(normalizedKey)
  );
};

const sanitizeAnalyticsUrl = (value: string): string | null => {
  try {
    const url = new URL(value, 'https://analytics.invalid');
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return `${url.origin}${sanitizeAnalyticsPath(url.pathname)}`;
  } catch {
    return null;
  }
};

const isAnalyticsUrlKey = (key: string): boolean =>
  /(?:url|referrer|page_location)$/i.test(key);

const isAnalyticsPathKey = (key: string): boolean =>
  /(?:^|[_$])(?:path|pathname|page_path)$/i.test(key);

const sanitizeAnalyticsProperties = (
  properties: Record<string, unknown>
): Record<string, unknown> =>
  Object.entries(properties).reduce<Record<string, unknown>>(
    (sanitized, [key, value]) => {
      if (isSensitiveAnalyticsKey(key) || value === undefined) {
        return sanitized;
      }

      let sanitizedValue: unknown = value;
      if (Array.isArray(value)) {
        sanitizedValue = value
          .map(item =>
            item && typeof item === 'object' && !Array.isArray(item)
              ? sanitizeAnalyticsProperties(item as Record<string, unknown>)
              : sanitizeAnalyticsPropertyValue(key, item)
          )
          .filter(item => item !== undefined);
      } else if (value && typeof value === 'object') {
        sanitizedValue = sanitizeAnalyticsProperties(
          value as Record<string, unknown>
        );
      } else {
        sanitizedValue = sanitizeAnalyticsPropertyValue(key, value);
      }

      if (sanitizedValue !== undefined) sanitized[key] = sanitizedValue;
      return sanitized;
    },
    {}
  );

const sanitizeAnalyticsPropertyValue = (
  key: string,
  value: unknown
): unknown => {
  if (typeof value !== 'string') return value;

  if (isAnalyticsUrlKey(key)) {
    return sanitizeAnalyticsUrl(value) ?? undefined;
  }

  if (isAnalyticsPathKey(key)) {
    return sanitizeAnalyticsPath(value.split(/[?#]/, 1)[0]);
  }

  return value;
};

/** Safe GA4 location parameters that override the SDK's full-URL defaults. */
export const getSanitizedAnalyticsPageContext = (): Record<string, string> => {
  if (typeof window === 'undefined') return {};

  const pageLocation = sanitizeAnalyticsUrl(window.location.href);
  const pageReferrer = document.referrer
    ? sanitizeAnalyticsUrl(document.referrer)
    : null;

  return {
    ...(pageLocation ? { page_location: pageLocation } : {}),
    ...(pageReferrer ? { page_referrer: pageReferrer } : {}),
  };
};

/** Sanitize SDK-enriched URLs as well as properties supplied by the app. */
export const sanitizePostHogEvent: BeforeSendFn = event => {
  if (!event) return null;

  const properties = sanitizeAnalyticsProperties(
    (event.properties || {}) as Record<string, unknown>
  );

  return {
    ...event,
    properties,
    ...(event.$set
      ? {
          $set: sanitizeAnalyticsProperties(
            event.$set as Record<string, unknown>
          ),
        }
      : {}),
    ...(event.$set_once
      ? {
          $set_once: sanitizeAnalyticsProperties(
            event.$set_once as Record<string, unknown>
          ),
        }
      : {}),
  };
};

const getProductFlow = (): 'individual' | 'organization' | 'shared' => {
  if (typeof window === 'undefined') return 'shared';

  const pathname = window.location.pathname;
  if (pathname.startsWith('/org/')) return 'organization';
  if (pathname.startsWith('/user/')) return 'individual';
  return 'shared';
};

/**
 * Capture a PostHog event through one privacy-aware path. Behavioral events
 * use the identified person's distinct ID; callers should not add user IDs
 * or direct identifiers to event properties.
 */
export const capturePostHogEvent = (
  client: Pick<PostHog, 'capture'> | null | undefined,
  eventName: string,
  properties: Record<string, unknown> = {},
  options?: Parameters<PostHog['capture']>[2]
): void => {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return;

  const analyticsClient = client || posthog;
  analyticsClient.capture(
    eventName,
    {
      ...sanitizeAnalyticsProperties(properties),
      app_name: AIRQO_APP_NAME,
      app_version: AIRQO_APP_VERSION,
      environment: process.env.NODE_ENV || 'production',
      product_flow: getProductFlow(),
    },
    options
  );
};

/**
 * Track events to both PostHog and Google Analytics.
 */
export const trackEvent = (
  eventName: string,
  properties?: Record<string, unknown>
) => {
  capturePostHogEvent(null, eventName, properties);

  captureGoogleAnalyticsEvent('engagement', eventName, properties);
};

/** Capture a sanitized GA4 event only when a measurement ID is configured. */
export const captureGoogleAnalyticsEvent = (
  category: string,
  action: string,
  properties?: Record<string, unknown>
) => {
  if (!GA_MEASUREMENT_ID) return;

  try {
    ReactGA.event({
      ...sanitizeAnalyticsProperties(properties || {}),
      category,
      action,
      app_name: AIRQO_APP_NAME,
      ...getSanitizedAnalyticsPageContext(),
    } as never);
  } catch (error) {
    console.warn('Google Analytics tracking failed:', error);
  }
};

/**
 * Track page views to Google Analytics
 */
export const trackPageView = (page: string) => {
  if (!GA_MEASUREMENT_ID) return;

  try {
    ReactGA.send({
      hitType: 'pageview',
      page: sanitizeAnalyticsPath(page.split(/[?#]/, 1)[0]),
      app_name: AIRQO_APP_NAME,
      ...getSanitizedAnalyticsPageContext(),
    } as never);
  } catch (error) {
    console.warn('Google Analytics pageview tracking failed:', error);
  }
};
