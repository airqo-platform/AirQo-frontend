import axios, {
  AxiosHeaders,
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios';
import { getSession } from 'next-auth/react';
import logger from '@/shared/lib/logger';
import {
  buildServerApiUrl,
  normalizeApiBaseUrl,
} from '@/shared/lib/api-routing';
import { normalizeOAuthAccessToken } from '@/shared/lib/oauth-session';
import { trackApiPerformance } from '@/shared/utils/enhancedAnalytics';
import {
  recordBackendResponded,
  recordBackendUnreachable,
} from '@/shared/lib/backendStatus';

const UNAUTHORIZED_EVENT_NAME = 'auth:unauthorized';
const UNAUTHORIZED_EVENT_COOLDOWN_MS = 1500;
const API_FAILURE_NOTIFY_COOLDOWN_MS = 10 * 60 * 1000;
const DEFAULT_REQUEST_TIMEOUT_MS = 30000;
const JWT_REFRESH_SKEW_MS = 2 * 60 * 1000;

const apiFailureNotificationCache = new Map<string, number>();

let _isRefreshing = false;
let _pendingQueue: Array<{
  resolve: (authHeader: string) => void;
  reject: (err: unknown) => void;
}> = [];

const flushPendingQueue = (authHeader: string | null, err: unknown = null) => {
  _pendingQueue.forEach(({ resolve, reject }) =>
    authHeader ? resolve(authHeader) : reject(err)
  );
  _pendingQueue = [];
};

class SessionRefreshRejected extends Error {
  constructor(readonly matchesToken: (token: string | null) => boolean) {
    super('The API rejected the session refresh');
  }
}

const _refreshAuthToken = async (): Promise<{
  token: string;
  expiresIn?: number;
}> => {
  const session = await getSession({ broadcast: false });
  const currentToken = normalizeOAuthAccessToken(
    (session as { accessToken?: string })?.accessToken || ''
  );

  if (!currentToken) {
    throw new Error('No token available for refresh');
  }

  const refreshUrl = buildServerApiUrl('/users/token/refresh');
  const response = await axios
    .post(
      refreshUrl,
      {},
      {
        timeout: DEFAULT_REQUEST_TIMEOUT_MS,
        headers: { Authorization: `JWT ${currentToken}` },
      }
    )
    .catch(error => {
      const status = axios.isAxiosError(error) && error.response?.status;
      if (status === 401 || status === 403) {
        throw new SessionRefreshRejected(token => token === currentToken);
      }
      throw error;
    });

  const newToken = normalizeOAuthAccessToken(response.data?.token ?? '');
  if (!response.data?.success || !newToken) {
    throw new Error('Refresh response invalid');
  }

  return {
    token: newToken,
    expiresIn:
      typeof response.data?.expiresIn === 'number'
        ? response.data.expiresIn
        : undefined,
  };
};

const decodeBase64Url = (value: string): string | null => {
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');

    if (typeof window !== 'undefined' && typeof window.atob === 'function') {
      return window.atob(padded);
    }

    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return null;
  }
};

const getJwtExpiryMs = (token: string): number | null => {
  const [, payload] = token.split('.');
  if (!payload) {
    return null;
  }

  try {
    const decodedPayload = decodeBase64Url(payload);
    if (!decodedPayload) {
      return null;
    }

    const parsedPayload = JSON.parse(decodedPayload) as { exp?: unknown };
    return typeof parsedPayload.exp === 'number'
      ? parsedPayload.exp * 1000
      : null;
  } catch {
    return null;
  }
};

const isJwtExpiring = (token: string): boolean => {
  const expiryMs = getJwtExpiryMs(token);
  return expiryMs !== null && expiryMs <= Date.now() + JWT_REFRESH_SKEW_MS;
};

const readAuthorizationToken = (
  headers: AxiosHeaders | InternalAxiosRequestConfig['headers']
): string => {
  const normalizedHeaders = AxiosHeaders.from(headers);
  const authorizationHeader = normalizedHeaders.get('Authorization');
  if (typeof authorizationHeader !== 'string') {
    return '';
  }

  return normalizeOAuthAccessToken(authorizationHeader);
};

const dispatchTokenRefreshedEvent = (token: string, expiresIn?: number) => {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(
    new CustomEvent('auth:token-refreshed', {
      detail: { token, expiresIn },
    })
  );
};

// Extended type for config with metadata
type ApiRequestConfig = AxiosRequestConfig & {
  suppressErrorLogging?: boolean;
};

interface RequestConfigWithMetadata extends InternalAxiosRequestConfig {
  metadata?: {
    startTime: number;
  };
  suppressErrorLogging?: boolean;
}

export interface UnauthorizedEventDetail {
  status: number;
  message: string;
  url?: string;
  refreshRejectedFor?: (token: string | null) => boolean;
}

declare global {
  interface Window {
    __airqoUnauthorizedEventLastAt?: number;
  }
}

// Safe JSON stringification to prevent circular reference errors and memory leaks
const safeStringify = (obj: unknown, maxLength = 1000): string => {
  try {
    const seen = new WeakSet();
    const result = JSON.stringify(
      obj,
      (key, value) => {
        // Handle circular references
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) {
            return '[Circular]';
          }
          seen.add(value);
        }
        // Redact sensitive keys
        if (
          typeof key === 'string' &&
          /password|token|secret|authorization|api[-_]?key/i.test(key)
        ) {
          return '[REDACTED]';
        }
        return value;
      },
      2
    );
    // Truncate if too long to prevent memory issues
    return result.length > maxLength
      ? result.substring(0, maxLength) + '... [truncated]'
      : result;
  } catch {
    return '[Unstringifiable]';
  }
};

const dispatchUnauthorizedEvent = (
  detail: UnauthorizedEventDetail,
  refreshError?: unknown
) => {
  if (typeof window === 'undefined') {
    return;
  }

  const now = Date.now();
  const lastEventAt = window.__airqoUnauthorizedEventLastAt || 0;
  const rejectedRefresh = refreshError instanceof SessionRefreshRejected;
  if (!rejectedRefresh && now - lastEventAt < UNAUTHORIZED_EVENT_COOLDOWN_MS) {
    return;
  }

  window.__airqoUnauthorizedEventLastAt = now;
  if (rejectedRefresh) {
    detail.refreshRejectedFor = refreshError.matchesToken;
  }
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT_NAME, { detail }));
};

const shouldNotifyApiFailure = (key: string): boolean => {
  const now = Date.now();

  apiFailureNotificationCache.forEach((ts, cacheKey) => {
    if (now - ts > API_FAILURE_NOTIFY_COOLDOWN_MS) {
      apiFailureNotificationCache.delete(cacheKey);
    }
  });

  const lastNotifiedAt = apiFailureNotificationCache.get(key);
  if (lastNotifiedAt && now - lastNotifiedAt < API_FAILURE_NOTIFY_COOLDOWN_MS) {
    return false;
  }

  apiFailureNotificationCache.set(key, now);
  return true;
};

// Auth types
export enum AuthType {
  NONE = 'none',
  JWT = 'jwt', // From next-auth session
  API_TOKEN = 'api_token', // From env, attached server-side via BFF
}

// Base API client class
export class ApiClient {
  private client: AxiosInstance;
  private baseUrl: string;
  private authType: AuthType;

  constructor(authType: AuthType = AuthType.NONE) {
    this.authType = authType;
    this.baseUrl = this.buildBaseUrl();

    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: DEFAULT_REQUEST_TIMEOUT_MS,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private buildBaseUrl(): string {
    // API_TOKEN-mode requests go through the server-side BFF which attaches
    // the token server-side. Use a relative URL so axios resolves it against
    // the current origin (same Next.js app).
    if (this.authType === AuthType.API_TOKEN) {
      return '/api/data';
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || '';

    if (!baseUrl) {
      throw new Error(
        'API base URL is not defined. Set NEXT_PUBLIC_API_BASE_URL or API_BASE_URL in environment variables.'
      );
    }

    return normalizeApiBaseUrl(baseUrl);
  }

  private isRefreshRequest(config?: InternalAxiosRequestConfig): boolean {
    const url = config?.url;
    return typeof url === 'string' && url.includes('/users/token/refresh');
  }

  private async refreshAuthHeader(): Promise<string> {
    if (_isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        _pendingQueue.push({ resolve, reject });
      });
    }

    _isRefreshing = true;

    try {
      const { token, expiresIn } = await _refreshAuthToken();
      const authHeader = `JWT ${token}`;

      this.setAuthToken(token);
      flushPendingQueue(authHeader);
      dispatchTokenRefreshedEvent(token, expiresIn);

      return authHeader;
    } catch (refreshError) {
      flushPendingQueue(null, refreshError);
      throw refreshError;
    } finally {
      _isRefreshing = false;
    }
  }

  private setupInterceptors() {
    // Request interceptor to add auth headers
    this.client.interceptors.request.use(
      async config => {
        // Add metadata for timing
        (config as RequestConfigWithMetadata).metadata = {
          startTime: Date.now(),
        };

        // Log outgoing requests at debug level (dev only)
        // Only compute expensive data size when debug logging is actually enabled
        // API request logging removed to reduce console noise

        if (this.authType === AuthType.JWT) {
          const headers = AxiosHeaders.from(config.headers);
          let token = readAuthorizationToken(headers);

          if (!token) {
            const session = await getSession({ broadcast: false });
            token = normalizeOAuthAccessToken(
              (session as { accessToken?: string })?.accessToken || ''
            );

            if (token) {
              headers.set('Authorization', `JWT ${token}`);
            }
          }

          if (token && isJwtExpiring(token) && !this.isRefreshRequest(config)) {
            try {
              const authHeader = await this.refreshAuthHeader();
              headers.set('Authorization', authHeader);
            } catch (refreshError) {
              dispatchUnauthorizedEvent(
                {
                  status: 401,
                  message: 'Session refresh failed',
                  url: config.url,
                },
                refreshError
              );
              return Promise.reject(refreshError);
            }
          }

          config.headers = headers;
        } else if (this.authType === AuthType.API_TOKEN) {
          // API token endpoints must never receive Authorization headers;
          // the token is attached server-side by the BFF.
          const headers = AxiosHeaders.from(config.headers);
          headers.delete('Authorization');
          config.headers = headers;
        }
        return config;
      },
      async error => {
        logger.error('API Request failed to send', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      response => {
        const responseConfig = response.config as RequestConfigWithMetadata;
        const duration = responseConfig.metadata?.startTime
          ? Date.now() - responseConfig.metadata.startTime
          : 0;

        trackApiPerformance(
          null,
          responseConfig.url || 'unknown-url',
          responseConfig.method?.toUpperCase() || 'UNKNOWN',
          duration,
          response.status
        );

        // Any real HTTP response means the backend is reachable.
        recordBackendResponded();

        // Log successful responses at debug level (dev only)
        // Only compute expensive data size when debug logging is actually enabled
        // API response logging removed to reduce console noise

        return response;
      },
      async error => {
        // Proactive refresh already dispatched the token-scoped unauthorized
        // event in the request interceptor. This is an auth rejection, not a
        // failed API request or a network outage.
        if (error instanceof SessionRefreshRejected) {
          return Promise.reject(error);
        }

        const errorConfig = error.config as RequestConfigWithMetadata;
        const duration = errorConfig?.metadata?.startTime
          ? Date.now() - errorConfig.metadata.startTime
          : 0;
        trackApiPerformance(
          null,
          errorConfig?.url || 'unknown-url',
          errorConfig?.method?.toUpperCase() || 'UNKNOWN',
          duration,
          error.response?.status || 0
        );

        // Build comprehensive error context for logging
        // Use safe stringification to prevent circular reference errors and memory leaks
        const errorContext = {
          url: error.config?.url,
          method: error.config?.method?.toUpperCase(),
          status: error.response?.status,
          statusText: error.response?.statusText,
          baseURL: error.config?.baseURL,
          duration: error.config?.metadata?.startTime
            ? Date.now() - error.config.metadata.startTime
            : undefined,
          // Sanitize request data - avoid logging sensitive info
          hasRequestData: !!error.config?.data,
          requestDataSize: error.config?.data
            ? safeStringify(error.config.data, 500).length
            : 0,
        };

        const method = error.config?.method?.toUpperCase() || 'UNKNOWN';
        const url = error.config?.url || 'unknown-url';
        const status = error.response?.status;
        const errorCode = error.code || 'no-code';
        const notifyKey = `${method}:${url}:${status || errorCode}`;
        const canNotify = shouldNotifyApiFailure(notifyKey);
        const isCanceledRequest =
          error.code === 'ERR_CANCELED' ||
          error.name === 'CanceledError' ||
          error.message === 'canceled' ||
          error.config?.signal?.aborted;

        if (isCanceledRequest) {
          logger.debug('API request canceled', errorContext);
          return Promise.reject(error);
        }

        // --- Backend-outage tracking (addition-only, no behavior change) ---
        // AbortError / ERR_CANCELED are filtered above and must NOT count.
        if (error.response) {
          const s = error.response.status;
          if (s === 502 || s === 503 || s === 504) {
            // Gateway can't reach the upstream backend.
            recordBackendUnreachable(`Gateway error ${s}`);
          } else {
            // Server answered — even 5xx means the backend is reachable.
            recordBackendResponded();
          }
        } else if (
          error.code === 'ERR_NETWORK' ||
          error.code === 'ECONNABORTED' ||
          error.name === 'TimeoutError'
        ) {
          recordBackendUnreachable('Network error');
        }

        if (
          errorConfig?.suppressErrorLogging &&
          error.response?.status !== 401
        ) {
          return Promise.reject(error);
        }

        if (error.response?.status === 401) {
          if (this.authType !== AuthType.JWT) {
            logger.warn('Unauthorized API access', {
              ...errorContext,
              message: 'Session may have expired or insufficient permissions',
            });
            return Promise.reject(error);
          }

          const originalRequest = error.config as InternalAxiosRequestConfig & {
            _retry?: boolean;
          };
          const isRefreshCall = this.isRefreshRequest(originalRequest);

          if (originalRequest?._retry || isRefreshCall) {
            logger.warn('Unauthorized API access', {
              ...errorContext,
              message:
                'Session refresh failed or user lacks required permissions',
            });
            dispatchUnauthorizedEvent({
              status: error.response.status,
              message: error.response.statusText || 'unauthorized',
              url: error.config?.url,
            });
            return Promise.reject(error);
          }

          originalRequest._retry = true;

          try {
            const authHeader = await this.refreshAuthHeader();
            const headers = AxiosHeaders.from(originalRequest.headers);
            headers.set('Authorization', authHeader);
            originalRequest.headers = headers;

            // Retry the original request with the new token
            return this.client(originalRequest);
          } catch (refreshError) {
            logger.warn('Unauthorized API access', {
              ...errorContext,
              message: 'Silent token refresh failed',
            });
            dispatchUnauthorizedEvent(
              {
                status: error.response?.status ?? 401,
                message: error.response?.statusText || 'unauthorized',
                url: error.config?.url,
              },
              refreshError
            );
            return Promise.reject(error);
          }
        } else if (error.response?.status === 403) {
          // 403 Forbidden - permission issue, log but don't spam Slack
          logger.warn('Forbidden API access', {
            ...errorContext,
            message: 'User lacks required permissions',
          });
        } else if (error.response?.status === 404) {
          // 404 Not Found - could be expected behavior, log at debug level
          logger.debug('API resource not found', errorContext);
        } else if (error.response?.status >= 500) {
          // 5xx Server errors - CRITICAL, always notify
          // These indicate backend issues that need immediate attention
          const apiError = new Error(
            `API Server Error: ${error.response.status} ${error.response.statusText}`
          );
          apiError.name = 'APIServerError';
          if (canNotify) {
            logger.critical('API server error occurred', apiError, {
              ...errorContext,
              responseData: error.response.data,
            });
          } else {
            logger.error('Suppressed duplicate API server error notification', {
              ...errorContext,
              responseData: error.response.data,
            });
          }
        } else if (error.response?.status === 429) {
          // 429 Rate Limit - warn but don't spam Slack
          logger.warn('API rate limit exceeded', {
            ...errorContext,
            retryAfter: error.response.headers?.['retry-after'],
          });
        } else if (error.code === 'ECONNABORTED') {
          // Request timed out. Treat as a handled warning so slow endpoints do
          // not page the team, but still surface the error to the caller.
          logger.warn('API request timed out', {
            ...errorContext,
            errorCode,
          });
        } else if (error.response?.status >= 400) {
          // Other 4xx Client errors - log locally but only send serious ones to Slack
          // Avoid sending validation errors (400, 422) to Slack in production
          const status = error.response.status;
          if (status === 409) {
            // 409 Conflict is often an expected business-rule outcome
            // (e.g. duplicate account/email) and should not page on-call.
            logger.warn('API conflict response', {
              ...errorContext,
              responseData: error.response.data,
            });
            return Promise.reject(error);
          }

          const shouldNotifySlack =
            status >= 405 && // Skip validation errors (400, 404 already handled)
            status !== 422 && // Skip 422 validation errors (client payload issues)
            status !== 429; // Skip rate limiting (already handled)

          if (shouldNotifySlack) {
            const apiError = new Error(
              `API Client Error: ${status} ${error.response.statusText}`
            );
            apiError.name = 'APIClientError';
            if (canNotify) {
              logger.errorWithSlack('API client error occurred', apiError, {
                ...errorContext,
                responseData: error.response.data,
              });
            } else {
              logger.error(
                'Suppressed duplicate API client error notification',
                {
                  ...errorContext,
                  responseData: error.response.data,
                }
              );
            }
          } else {
            // Log validation and expected errors locally only
            logger.warn('API validation error', {
              ...errorContext,
              responseData: error.response.data,
            });
          }
        } else if (error.code === 'ERR_NETWORK' || !error.response) {
          // Network errors - critical infrastructure issues, notify Slack
          const networkError = new Error(
            `Network error: ${error.message || 'Unable to reach API'}`
          );
          networkError.name = 'APINetworkError';
          if (canNotify) {
            logger.errorWithSlack(
              'API network error occurred',
              networkError,
              errorContext
            );
          } else {
            logger.error(
              'Suppressed duplicate API network error notification',
              {
                ...errorContext,
                errorCode,
              }
            );
          }
        } else {
          // Unknown/other errors - log but evaluate if Slack notification is needed
          const otherError = new Error(`API error: ${error.message}`);
          otherError.name = 'APIError';
          logger.error('Unexpected API error occurred', {
            ...errorContext,
            errorCode: error.code,
            errorMessage: error.message,
          });

          // Only send truly unexpected errors to Slack
          if (error.code && error.code !== 'ERR_CANCELED') {
            logger.errorWithSlack(
              'Unexpected API error',
              otherError,
              errorContext
            );
          }
        }

        return Promise.reject(error);
      }
    );
  }

  // Generic request methods
  async get<T>(
    url: string,
    config?: ApiRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.get<T>(url, config);
  }

  async post<T>(
    url: string,
    data?: unknown,
    config?: ApiRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.post<T>(url, data, config);
  }

  async put<T>(
    url: string,
    data?: unknown,
    config?: ApiRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.put<T>(url, data, config);
  }

  async patch<T>(
    url: string,
    data?: unknown,
    config?: ApiRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.patch<T>(url, data, config);
  }

  async delete<T>(
    url: string,
    config?: ApiRequestConfig
  ): Promise<AxiosResponse<T>> {
    return this.client.delete<T>(url, config);
  }

  // Method to add JWT token for authenticated requests
  setAuthToken(token: string) {
    const normalizedToken = normalizeOAuthAccessToken(token);
    if (!normalizedToken) {
      this.removeAuthToken();
      return;
    }
    const cleanToken = `JWT ${normalizedToken}`;
    this.client.defaults.headers.common['Authorization'] = cleanToken;
  }

  // Get current auth token
  getAuthToken(): string | undefined {
    return this.client.defaults.headers.common['Authorization'] as string;
  }

  // Remove auth token
  removeAuthToken() {
    delete this.client.defaults.headers.common['Authorization'];
  }
}

// Factory functions for different clients
export const createOpenClient = () => new ApiClient(AuthType.NONE);
export const createAuthenticatedClient = () => new ApiClient(AuthType.JWT);
export const createServerClient = () => new ApiClient(AuthType.API_TOKEN);
