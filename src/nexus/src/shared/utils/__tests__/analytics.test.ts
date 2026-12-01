import type { CaptureResult, PostHog } from 'posthog-js';
import ReactGA from 'react-ga4';
import {
  captureGoogleAnalyticsEvent,
  capturePostHogEvent,
  sanitizePostHogEvent,
  trackPageView,
} from '../analytics';

jest.mock('react-ga4', () => ({
  __esModule: true,
  default: { event: jest.fn(), send: jest.fn() },
}));

jest.mock('../analyticsConstants', () => ({
  AIRQO_APP_NAME: 'AirQo Nexus',
  AIRQO_APP_VERSION: 'test-version',
  GA_MEASUREMENT_ID: 'G-TEST',
}));

describe('PostHog analytics privacy boundary', () => {
  const originalKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    window.history.replaceState({}, '', '/');
    Object.defineProperty(document, 'referrer', {
      configurable: true,
      value: '',
    });
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.NEXT_PUBLIC_POSTHOG_KEY;
    } else {
      process.env.NEXT_PUBLIC_POSTHOG_KEY = originalKey;
    }
  });

  it('does not send events when the project key is absent', () => {
    delete process.env.NEXT_PUBLIC_POSTHOG_KEY;
    const capture = jest.fn();

    capturePostHogEvent(
      { capture } as unknown as Pick<PostHog, 'capture'>,
      'test_event',
      { action: 'view' }
    );

    expect(capture).not.toHaveBeenCalled();
  });

  it('drops direct identifiers and weak hashes from nested event properties', () => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
    const capture = jest.fn();

    capturePostHogEvent(
      { capture } as unknown as Pick<PostHog, 'capture'>,
      'test_event',
      {
        action: 'select',
        user_id: 'user-123',
        user_email_hash: 'weak-email-hash',
        location_id_hashed: 'weak-location-hash',
        search_term_hashed: 'weak-search-hash',
        query: 'private search',
        metadata: {
          site_ids_hashed: ['weak-site-hash'],
          result_count: 3,
        },
      }
    );

    expect(capture).toHaveBeenCalledTimes(1);
    const properties = capture.mock.calls[0][1] as Record<string, unknown>;
    expect(properties).toEqual(
      expect.objectContaining({
        action: 'select',
        metadata: { result_count: 3 },
      })
    );
    expect(properties).not.toHaveProperty('user_id');
    expect(properties).not.toHaveProperty('user_email_hash');
    expect(properties).not.toHaveProperty('location_id_hashed');
    expect(properties).not.toHaveProperty('search_term_hashed');
    expect(properties).not.toHaveProperty('query');
  });

  it('sanitizes SDK-enriched URLs and keeps PostHog identity fields', () => {
    const sanitized = sanitizePostHogEvent({
      uuid: 'event-id',
      event: '$pageview',
      properties: {
        distinct_id: 'person-id',
        $device_id: 'device-id',
        $session_id: 'session-id',
        $current_url:
          'https://nexus.example/user/delete/confirm/550e8400-e29b-41d4-a716-446655440000?token=secret',
        $pathname: '/user/delete/confirm/550e8400-e29b-41d4-a716-446655440000',
        email: 'person@example.com',
      },
    } as CaptureResult);

    expect(sanitized?.properties).toEqual(
      expect.objectContaining({
        distinct_id: 'person-id',
        $device_id: 'device-id',
        $session_id: 'session-id',
        $current_url: 'https://nexus.example/user/delete/confirm/:dynamic',
        $pathname: '/user/delete/confirm/:dynamic',
      })
    );
    expect(sanitized?.properties).not.toHaveProperty('email');
  });

  it('recursively sanitizes URLs in event, $set and $set_once properties', () => {
    const sanitized = sanitizePostHogEvent({
      uuid: 'event-id',
      event: '$identify',
      properties: {
        $anon_distinct_id: 'anonymous-id',
        nested: {
          page_location:
            'https://nexus.example/user/delete/confirm/short-token?code=secret',
          page_path: '/system/users/42?token=secret',
          safe_value: 'retained',
        },
      },
      $set: {
        current_url:
          'https://nexus.example/system/users/42?access_token=private',
        safe_scalar: 'kept',
      },
      $set_once: {
        $initial_current_url:
          'https://nexus.example/user/delete/confirm/reset-secret?token=private',
        $initial_referrer: 'https://referrer.example/user/home?code=private',
        nested: {
          route_path: '/system/users/17?secret=private',
          safe_count: 3,
        },
      },
    } as CaptureResult);

    expect(sanitized?.properties).toEqual({
      $anon_distinct_id: 'anonymous-id',
      nested: {
        page_location:
          'https://nexus.example/user/delete/confirm/:dynamic',
        page_path: '/system/users/:dynamic',
        safe_value: 'retained',
      },
    });
    expect(sanitized?.$set).toEqual({
      current_url: 'https://nexus.example/system/users/:dynamic',
      safe_scalar: 'kept',
    });
    expect(sanitized?.$set_once).toEqual({
      $initial_current_url:
        'https://nexus.example/user/delete/confirm/:dynamic',
      $initial_referrer: 'https://referrer.example/user/home',
      nested: { route_path: '/system/users/:dynamic', safe_count: 3 },
    });
  });

  it('overrides Google Analytics URL defaults with sanitized page context', () => {
    window.history.replaceState(
      {},
      '',
      '/user/delete/confirm/short-token?token=private#fragment'
    );
    Object.defineProperty(document, 'referrer', {
      configurable: true,
      value: 'https://referrer.example/user/home?code=private',
    });

    captureGoogleAnalyticsEvent('engagement', 'click', {
      page_location: 'https://attacker.example/?token=private',
    });
    trackPageView('/user/delete/confirm/short-token?token=private');

    expect(ReactGA.event).toHaveBeenCalledWith(
      expect.objectContaining({
        page_location: 'http://localhost/user/delete/confirm/:dynamic',
        page_referrer: 'https://referrer.example/user/home',
      })
    );
    expect(ReactGA.send).toHaveBeenCalledWith(
      expect.objectContaining({
        hitType: 'pageview',
        page: '/user/delete/confirm/:dynamic',
        page_location: 'http://localhost/user/delete/confirm/:dynamic',
        page_referrer: 'https://referrer.example/user/home',
      })
    );
  });
});
