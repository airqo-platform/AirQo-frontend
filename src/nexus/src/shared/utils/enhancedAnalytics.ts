/**
 * Enhanced Analytics Utility for AirQo Platform
 *
 * This utility provides comprehensive tracking for user interactions,
 * enabling data-driven decision making and research insights.
 */

import type { PostHog } from 'posthog-js';
import { captureGoogleAnalyticsEvent, capturePostHogEvent } from './analytics';
import { ANALYTICS_EVENTS } from './analyticsConstants';

type BrowserWindowWithPostHog = Window & { posthog?: PostHog };

const resolvePostHogClient = (posthog: PostHog | null): PostHog | null => {
  if (posthog) {
    return posthog;
  }

  if (typeof window === 'undefined') {
    return null;
  }

  return (window as BrowserWindowWithPostHog).posthog || null;
};

const pickAllowedMetadata = (
  metadata: Record<string, unknown> | undefined,
  allowedKeys: readonly string[]
): Record<string, unknown> => {
  if (!metadata) {
    return {};
  }

  return allowedKeys.reduce<Record<string, unknown>>((accumulator, key) => {
    if (Object.prototype.hasOwnProperty.call(metadata, key)) {
      const value = metadata[key];
      if (value !== undefined) {
        accumulator[key] = value;
      }
    }

    return accumulator;
  }, {});
};

const ALLOWED_AUTH_METADATA_KEYS = [
  'category',
  'has_token',
  'result',
  'provider',
  'failure_category',
] as const;

const ALLOWED_APICLIENT_METADATA_KEYS = [
  'client_name_length',
  'token_status',
  'mode',
] as const;

// ============================================================================
// Type Definitions
// ============================================================================

const sanitizeErrorMessage = (message: string): string => {
  if (!message) return 'Unknown error';

  // Truncate to 200 characters
  let sanitized = message.substring(0, 200);

  // Redact common PII patterns
  sanitized = sanitized
    // Remove credentials and sensitive URL parameters before general redaction.
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(
      /([?&](?:access_token|refresh_token|token|code|state|password|secret|key|email)=)[^&#\s]*/gi,
      '$1[REDACTED]'
    )
    .replace(
      /\b(?:access_token|refresh_token|token|password|secret|api_key)\s*[:=]\s*[^\s,;]+/gi,
      '[REDACTED]'
    )
    // Redact email addresses
    .replace(/[\w.-]+@[\w.-]+\.\w+/g, '[EMAIL]')
    // Redact UUIDs
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      '[UUID]'
    )
    // Redact file paths
    .replace(/[A-Za-z]:\\[\\\w\s.-]+/g, '[PATH]')
    .replace(/\/[\w./-]+/g, '[PATH]')
    // Redact potential IDs (long numeric strings)
    .replace(/\b\d{10,}\b/g, '[ID]');

  return sanitized;
};

const sanitizeErrorContext = (
  context: Record<string, unknown>
): Record<string, unknown> => {
  if (!context) return {};

  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(context)) {
    if (typeof value === 'string') {
      // Sanitize string values to prevent PII exposure
      sanitized[key] = sanitizeErrorMessage(value);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      // Keep primitive values as-is
      sanitized[key] = value;
    } else if (value === null || value === undefined) {
      // Keep null/undefined as-is
      sanitized[key] = value;
    } else {
      // For complex objects, convert to string and sanitize
      sanitized[key] = sanitizeErrorMessage(String(value));
    }
  }

  return sanitized;
};

const sanitizeEndpoint = (endpoint: string): string => {
  if (!endpoint) return 'unknown';

  // Replace path parameters that look like IDs, UUIDs, or emails with placeholders
  const sanitized = endpoint
    // Replace UUIDs
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      ':uuid'
    )
    // Replace long numeric IDs
    .replace(/\/(\d{5,})/g, '/:id')
    // Replace email-like patterns in paths
    .replace(/\/([\w.-]+@[\w.-]+\.\w+)/g, '/:email')
    // Replace short alphanumeric IDs (but not common route segments)
    .replace(/\/([a-zA-Z0-9_-]{20,})/g, '/:param');

  return sanitized;
};

export interface LocationSelection {
  locationId: string;
  locationName: string;
  city?: string;
  country?: string;
  source: 'map' | 'favorites' | 'search' | 'suggestions' | 'insights';
}

export interface DataDownloadEvent {
  dataType: 'raw' | 'averaged' | 'calibrated' | 'consolidated';
  fileType: 'csv' | 'json';
  frequency: 'raw' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  pollutants: string[];
  locationCount?: number;
  deviceCount?: number;
  startDate: string;
  endDate: string;
  durationDays: number;
  deviceCategory?: 'lowcost' | 'reference';
  source: 'sites' | 'devices' | 'countries' | 'cities';
  datasetLabel?: string;
  locationNames?: string[];
  timePeriodType?: 'real_time' | 'historical';
  selectedGridIds?: string[];
  selectedSiteIds?: string[];
}

export interface MapInteraction {
  action: 'zoom' | 'pan' | 'marker_click' | 'cluster_expand' | 'filter_apply';
  locationId?: string;
  zoomLevel?: number;
  filterType?: string;
  filterValue?: string;
}

export interface ChartInteraction {
  chartType: 'line' | 'bar' | 'pie' | 'scatter';
  pollutant: string;
  timeRange: string;
  locationCount: number;
  action: 'view' | 'export' | 'refresh' | 'download';
}

export interface UserPreference {
  preferenceType: 'theme' | 'language' | 'notification' | 'display';
  preferenceValue: string;
  previousValue?: string;
}

export interface SearchEvent {
  searchTerm: string;
  searchType: 'location' | 'site' | 'device' | 'general';
  resultsCount: number;
  selectedResult?: boolean;
}

// ============================================================================
// Analytics Tracking Functions
// ============================================================================

/**
 * Track location selection events
 */
export const trackLocationSelection = (
  posthog: PostHog | null,
  selection: LocationSelection
) => {
  const analyticsClient = resolvePostHogClient(posthog);

  const eventData = {
    source: selection.source,
    selection_count: 1,
  };

  capturePostHogEvent(analyticsClient, 'location_selected', eventData);

  captureGoogleAnalyticsEvent('Location', 'Select', {
    label: selection.source,
  });
};

/**
 * Track data download events with comprehensive details
 */
export const trackDataDownload = (
  posthog: PostHog | null,
  download: DataDownloadEvent
) => {
  const analyticsClient = resolvePostHogClient(posthog);

  const eventData = {
    data_type: download.dataType,
    file_type: download.fileType,
    frequency: download.frequency,
    pollutants: download.pollutants,
    pollutant_count: download.pollutants.length,
    location_count: download.locationCount,
    device_count: download.deviceCount,
    duration_days: download.durationDays,
    device_category: download.deviceCategory,
    source: download.source,
    time_period_type: download.timePeriodType,
  };

  capturePostHogEvent(analyticsClient, 'data_downloaded', eventData);

  captureGoogleAnalyticsEvent('Data Export', 'Download', {
    label: `${download.fileType}_${download.frequency}`,
    value: download.durationDays,
  });
};

/**
 * Track map interactions
 */
export const trackMapInteraction = (
  posthog: PostHog | null,
  interaction: MapInteraction
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  const eventData = {
    action: interaction.action,
    zoom_level: interaction.zoomLevel,
    filter_type: interaction.filterType,
  };

  capturePostHogEvent(analyticsClient, 'map_interaction', eventData);
};

/**
 * Track chart/visualization interactions
 */
export const trackChartInteraction = (
  posthog: PostHog | null,
  interaction: ChartInteraction
) => {
  const analyticsClient = resolvePostHogClient(posthog);

  const eventData = {
    chart_type: interaction.chartType,
    pollutant: interaction.pollutant,
    time_range: interaction.timeRange,
    location_count: interaction.locationCount,
    action: interaction.action,
  };

  capturePostHogEvent(analyticsClient, 'chart_interaction', eventData);

  captureGoogleAnalyticsEvent('Visualization', interaction.action, {
    label: `${interaction.chartType}_${interaction.pollutant}`,
  });
};

/**
 * Track user preference changes
 */
export const trackPreferenceChange = (
  posthog: PostHog | null,
  preference: UserPreference
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  const eventData = {
    preference_type: preference.preferenceType,
    preference_value: preference.preferenceValue,
    previous_value: preference.previousValue,
  };

  capturePostHogEvent(analyticsClient, 'preference_changed', eventData);
};

/**
 * Track search events
 * Search text is deliberately omitted from analytics.
 */
export const trackSearch = (posthog: PostHog | null, search: SearchEvent) => {
  const analyticsClient = resolvePostHogClient(posthog);

  const eventData = {
    search_type: search.searchType,
    results_count: search.resultsCount,
    selected_result: search.selectedResult,
    has_results: search.resultsCount > 0,
  };

  capturePostHogEvent(analyticsClient, 'search_performed', eventData);

  // Track aggregate search metadata, never the entered search text.
  captureGoogleAnalyticsEvent('Search', search.searchType, {
    label: search.resultsCount > 0 ? 'results_found' : 'no_results',
    value: search.resultsCount,
  });
};

/**
 * Track page dwell time
 */
export const trackPageDwell = (
  posthog: PostHog | null,
  pagePath: string,
  dwellTimeSeconds: number,
  options?: Parameters<PostHog['capture']>[2]
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  capturePostHogEvent(
    analyticsClient,
    'page_dwell',
    {
      page_path: pagePath,
      dwell_time_seconds: dwellTimeSeconds,
      dwell_time_minutes: Math.round(dwellTimeSeconds / 60),
    },
    options
  );
};

/**
 * Track feature usage
 */
export const trackFeatureUsage = (
  posthog: PostHog | null,
  featureName: string,
  action: string,
  metadata?: Record<string, unknown>
) => {
  const analyticsClient = resolvePostHogClient(posthog);

  capturePostHogEvent(analyticsClient, 'feature_used', {
    feature_name: featureName,
    action,
    metadata: metadata || {},
  });

  captureGoogleAnalyticsEvent('Feature', action, {
    label: featureName,
  });
};

/**
 * Track error events
 * Note: Error messages are sanitized to prevent PII exposure.
 * Callers should not pass raw user data in error messages or context.
 */
export const trackError = (
  posthog: PostHog | null,
  errorType: string,
  errorMessage: string,
  errorContext?: Record<string, unknown>
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  const sanitizedMessage = sanitizeErrorMessage(errorMessage);
  const sanitizedContext = sanitizeErrorContext(errorContext || {});

  capturePostHogEvent(analyticsClient, 'error_occurred', {
    error_type: errorType,
    error_message: sanitizedMessage,
    error_context: sanitizedContext,
  });
};

/**
 * Track API performance
 * Note: Endpoints are sanitized to prevent PII exposure from path parameters
 */
export const trackApiPerformance = (
  posthog: PostHog | null,
  endpoint: string,
  method: string,
  duration: number,
  status: number
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  const sanitizedEndpoint = sanitizeEndpoint(endpoint);

  capturePostHogEvent(analyticsClient, 'api_call', {
    endpoint: sanitizedEndpoint,
    method,
    duration_ms: duration,
    status_code: status,
    is_success: status >= 200 && status < 300,
  });
};

/**
 * Track favorite locations management
 */
export const trackFavoriteAction = (
  posthog: PostHog | null,
  action: 'add' | 'remove' | 'view'
) => {
  const analyticsClient = resolvePostHogClient(posthog);

  capturePostHogEvent(analyticsClient, 'favorite_action', {
    action,
  });

  captureGoogleAnalyticsEvent(
    'Favorites',
    action.charAt(0).toUpperCase() + action.slice(1)
  );
};

export const trackAuthEvent = (
  posthog: PostHog | null,
  action:
    | 'login'
    | 'register'
    | 'password_reset_requested'
    | 'password_reset_completed',
  metadata?: Record<string, unknown>
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  const sanitizedMetadata = pickAllowedMetadata(
    metadata,
    ALLOWED_AUTH_METADATA_KEYS
  );

  capturePostHogEvent(analyticsClient, `auth_${action}`, {
    ...sanitizedMetadata,
  });

  captureGoogleAnalyticsEvent('Authentication', action);
};

export const trackGroupChange = (
  posthog: PostHog | null,
  metadata: {
    fromGroupId?: string;
    fromGroupName?: string;
    fromOrganizationSlug?: string;
    toGroupId: string;
    toGroupName?: string;
    toOrganizationSlug?: string;
  }
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  capturePostHogEvent(analyticsClient, ANALYTICS_EVENTS.GROUP_SWITCHED, {
    from_group_flow: metadata.fromOrganizationSlug
      ? 'organization'
      : 'individual',
    to_group_flow: metadata.toOrganizationSlug ? 'organization' : 'individual',
  });
};

export const trackApiClientAction = (
  posthog: PostHog | null,
  action: 'create' | 'generate_token' | 'update' | 'refresh_token' | 'view',
  metadata?: Record<string, unknown>
) => {
  const analyticsClient = resolvePostHogClient(posthog);
  if (!analyticsClient) return;

  const sanitizedMetadata = pickAllowedMetadata(
    metadata,
    ALLOWED_APICLIENT_METADATA_KEYS
  );

  capturePostHogEvent(analyticsClient, 'api_client_action', {
    action,
    metadata: sanitizedMetadata,
  });
};

// ============================================================================
// Exports
// ============================================================================

const enhancedAnalytics = {
  trackLocationSelection,
  trackDataDownload,
  trackMapInteraction,
  trackChartInteraction,
  trackPreferenceChange,
  trackSearch,
  trackPageDwell,
  trackFeatureUsage,
  trackError,
  trackApiPerformance,
  trackFavoriteAction,
  trackAuthEvent,
  trackGroupChange,
  trackApiClientAction,
};

export default enhancedAnalytics;
