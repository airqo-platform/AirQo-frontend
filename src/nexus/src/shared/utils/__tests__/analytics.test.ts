import type { CaptureResult, PostHog } from 'posthog-js';
import { capturePostHogEvent, sanitizePostHogEvent } from '../analytics';

describe('PostHog analytics privacy boundary', () => {
  const originalKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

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
});
