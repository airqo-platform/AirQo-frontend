import { readdirSync, statSync } from 'fs';
import path from 'path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

// These tests cover analytics switched off. analytics.ts reads the key when it loads, and the
// import below is hoisted, so clear the key before it runs (a developer may have one exported).
const originalKey = vi.hoisted(() => {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  process.env.NEXT_PUBLIC_POSTHOG_KEY = '';
  return key;
});
afterAll(() => {
  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_POSTHOG_KEY;
  else process.env.NEXT_PUBLIC_POSTHOG_KEY = originalKey;
});

import {
  ROUTE_TEMPLATES,
  beforeSend,
  clearPendingSignIn,
  completeSignIn,
  consumePendingSignIn,
  getAnalyticsEnvironment,
  getPlatform,
  getRouteTemplate,
  isAnalyticsEnabled,
  isTestServerHost,
  sanitizeProperties,
  startSignIn,
  stripUrlDetails,
  trackEvent,
  trackPageview,
  withAppProperties,
} from './analytics';
import type { CaptureResult } from 'posthog-js';

const APP_DIR = path.resolve(__dirname, '../app');

/** Every page route under app/, as a Next.js path such as /devices/overview/[id]. */
function listPageRoutes(dir = APP_DIR, segments: string[] = []): string[] {
  const routes: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === 'api') continue;
      // Route groups such as (authenticated) don't appear in the URL
      const segment = /^\(.*\)$/.test(entry) ? [] : [entry];
      routes.push(...listPageRoutes(full, [...segments, ...segment]));
    } else if (/^page\.(tsx|ts|jsx|js)$/.test(entry)) {
      routes.push(`/${segments.join('/')}`);
    }
  }
  return routes;
}

const event = (properties: Record<string, unknown>, extra: Partial<CaptureResult> = {}) =>
  ({ uuid: '1', event: '$pageview', properties, ...extra }) as CaptureResult;

describe('route templates', () => {
  it('cover every page in app/, so new pages are reported under their own name', () => {
    const missing = listPageRoutes().filter(
      route => !(ROUTE_TEMPLATES as readonly string[]).includes(route)
    );
    expect(missing, `add these to ROUTE_TEMPLATES in lib/analytics.ts`).toEqual([]);
  });

  it('turn concrete paths into their template', () => {
    expect(getRouteTemplate('/devices/overview/64f0c2a1e4b0a1b2c3d4e5f6')).toBe('/devices/overview/[id]');
    expect(getRouteTemplate('/admin/cohorts/abc/devices/aq_g5_87')).toBe(
      '/admin/cohorts/[id]/devices/[deviceId]'
    );
    expect(getRouteTemplate('/admin/shipping/batch-12')).toBe('/admin/shipping/[batchId]');
    expect(getRouteTemplate('/home')).toBe('/home');
    expect(getRouteTemplate('/')).toBe('/');
  });

  it('prefer a static page over a dynamic one at the same depth', () => {
    expect(getRouteTemplate('/admin/networks/requests')).toBe('/admin/networks/requests');
    expect(getRouteTemplate('/admin/networks/airqo')).toBe('/admin/networks/[id]');
  });

  it('ignore query strings, hashes and trailing slashes', () => {
    expect(getRouteTemplate('/sites/abc?tab=devices#map')).toBe('/sites/[id]');
    expect(getRouteTemplate('/devices/my-devices/')).toBe('/devices/my-devices');
  });

  it('report unknown paths as unmatched rather than the raw path', () => {
    expect(getRouteTemplate('/nope/1/2/3')).toBe('unmatched');
    expect(getRouteTemplate(undefined)).toBe('unmatched');
  });
});

describe('sanitizeProperties', () => {
  it('drops properties that could identify a person or carry typed text', () => {
    expect(
      sanitizeProperties({
        email: 'someone@example.com',
        userEmail: 'someone@example.com',
        firstName: 'Some',
        phoneNumber: '0700000000',
        accessToken: 'JWT abc',
        description: 'free text',
        searchQuery: 'kampala',
        name: 'Device 1',
        method: 'qr',
        device_count: 3,
        has_query: true,
        query_length: 7,
      })
    ).toEqual({ method: 'qr', device_count: 3, has_query: true, query_length: 7 });
  });

  it('keeps values plain and bounded', () => {
    const clean = sanitizeProperties({
      long: 'x'.repeat(500),
      list: Array.from({ length: 80 }, (_, index) => index),
      nested: { status: 'deployed', user_email: 'someone@example.com' },
      callback: () => undefined,
      infinite: Number.POSITIVE_INFINITY,
    });
    expect((clean.long as string).length).toBe(200);
    expect((clean.list as number[]).length).toBe(50);
    expect(clean.nested).toEqual({ status: 'deployed' });
    expect('callback' in clean).toBe(false);
    expect(clean.infinite).toBeNull();
  });
});

describe('before an event is sent', () => {
  it('URLs lose their query string and hash', () => {
    expect(stripUrlDetails('https://vertex.airqo.net/login#token=abc')).toBe('https://vertex.airqo.net/login');
    expect(stripUrlDetails('/devices/overview?search=kampala')).toBe('/devices/overview');

    const sent = beforeSend(
      event(
        {
          $current_url: 'https://vertex.airqo.net/login?token=secret',
          $referrer: 'https://beacon.airqo.net/dashboard/home#token=secret',
          $pathname: '/login',
        },
        { $set_once: { $initial_current_url: 'https://vertex.airqo.net/?token=secret' } }
      )
    )!;
    expect(sent.properties.$current_url).toBe('https://vertex.airqo.net/login');
    expect(sent.properties.$referrer).toBe('https://beacon.airqo.net/dashboard/home');
    expect(sent.properties.$pathname).toBe('/login');
    expect(sent.$set_once!.$initial_current_url).toBe('https://vertex.airqo.net/');
    expect(beforeSend(null)).toBeNull();
  });

  it('every event says which app, environment, platform and context it came from', () => {
    // The context is applied in queue order with the organisation (see analytics.client.test.ts)
    const sent = withAppProperties(event({ route: '/home', platform: 'custom' }))!;
    expect(sent.properties).toMatchObject({
      app_name: 'vertex',
      environment: 'development',
      platform: 'custom',
      user_context: 'unknown',
      route: '/home',
    });
    expect(withAppProperties(null)).toBeNull();
  });
});

describe('platform', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is desktop inside the Vertex desktop app and web otherwise', () => {
    expect(getPlatform()).toBe('web');
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/128.0 Electron/32.0.0 Safari/537.36'
    );
    expect(getPlatform()).toBe('desktop');
  });
});

describe('environment', () => {
  it('comes from the host, since NODE_ENV is production on staging too', () => {
    expect(getAnalyticsEnvironment('localhost')).toBe('development');
    expect(getAnalyticsEnvironment('127.0.0.1')).toBe('development');
    expect(getAnalyticsEnvironment('vertex.localhost')).toBe('development');
    expect(getAnalyticsEnvironment('staging-vertex.airqo.net')).toBe('staging');
    expect(getAnalyticsEnvironment('vertex-stage.airqo.net')).toBe('staging');
    expect(getAnalyticsEnvironment('vertex.airqo.net')).toBe('production');
  });

  it('falls back to NEXT_PUBLIC_ENV when the page has no host', () => {
    expect(getAnalyticsEnvironment('')).toBe(process.env.NEXT_PUBLIC_ENV || 'development');
  });
});

describe('test servers', () => {
  it('are staging and PR preview hosts, where PostHog stays off', () => {
    expect(isTestServerHost('staging-vertex.airqo.net')).toBe(true);
    expect(isTestServerHost('vertex-stage.airqo.net')).toBe(true);
    expect(isTestServerHost('feat-x-vertex-preview-abc123-ew.a.run.app')).toBe(true);
    expect(isTestServerHost('vertex.airqo.net')).toBe(false);
    expect(isTestServerHost('localhost')).toBe(false);
    expect(isTestServerHost('')).toBe(false);
  });
});

describe('without NEXT_PUBLIC_POSTHOG_KEY', () => {
  it('nothing is loaded or sent', () => {
    expect(isAnalyticsEnabled()).toBe(false);
    expect(() => trackEvent('device_claimed', { method: 'qr' })).not.toThrow();
    expect(() => trackPageview('/home')).not.toThrow();
  });
});

describe('campaign parameters', () => {
  it('are dropped in every form PostHog adds them, along with the query they came from', () => {
    const sent = beforeSend(
      event(
        {
          $current_url: 'https://vertex.airqo.net/download?utm_term=person%40example.com',
          utm_term: 'person@example.com',
          gclid: 'abc',
          $session_entry_utm_term: 'person@example.com',
          $session_entry_url: 'https://vertex.airqo.net/download?utm_term=person%40example.com',
          route: '/download',
        },
        {
          $set_once: { $initial_utm_term: 'person@example.com', $initial_fbclid: 'x', $initial_pathname: '/download' },
          $set: { utm_source: 'newsletter' },
        }
      )
    )!;
    expect(sent.properties).toEqual({
      $current_url: 'https://vertex.airqo.net/download',
      $session_entry_url: 'https://vertex.airqo.net/download',
      route: '/download',
    });
    expect(sent.$set_once).toEqual({ $initial_pathname: '/download' });
    expect(sent.$set).toEqual({});
  });
});

describe('flag and count exceptions', () => {
  it('only allow values of the right type', () => {
    expect(
      sanitizeProperties({
        has_query: true,
        query_length: 7,
        has_email: 'someone@example.com',
        email_count: '3',
        nested: [{ has_name: 'Someone', name_length: 7 }],
      })
    ).toEqual({ has_query: true, query_length: 7, nested: [{ name_length: 7 }] });
  });
});

describe('sign-in record', () => {
  afterEach(() => {
    clearPendingSignIn();
    vi.useRealTimers();
  });

  it('reports a password sign-in with its duration', () => {
    vi.useFakeTimers();
    startSignIn('password');
    vi.advanceTimersByTime(1500);
    expect(consumePendingSignIn()).toEqual({ method: 'password', duration_ms: 1500 });
    expect(consumePendingSignIn()).toBeNull();
  });

  it("doesn't report an OAuth click until its hand-off completes", () => {
    startSignIn('google', { awaitingHandoff: true });
    expect(consumePendingSignIn()).toBeNull();

    vi.useFakeTimers();
    startSignIn('google', { awaitingHandoff: true });
    vi.advanceTimersByTime(2000);
    completeSignIn('google');
    expect(consumePendingSignIn()).toEqual({ method: 'google', duration_ms: 2000 });
  });

  it('times a completion only from a start with the same method', () => {
    startSignIn('google', { awaitingHandoff: true });
    completeSignIn('sso_session');
    expect(consumePendingSignIn()).toEqual({ method: 'sso_session', duration_ms: null });
  });

  it('drops a duration whose start is older than the window', () => {
    vi.useFakeTimers();
    startSignIn('google', { awaitingHandoff: true });
    vi.advanceTimersByTime(9 * 60 * 1000);
    completeSignIn('google');
    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(consumePendingSignIn()).toEqual({ method: 'google', duration_ms: null });
  });
});
