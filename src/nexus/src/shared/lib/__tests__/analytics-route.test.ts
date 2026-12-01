import { sanitizeAnalyticsPath } from '../analytics-route';

describe('sanitizeAnalyticsPath', () => {
  it('replaces Next.js dynamic route values with their route parameter', () => {
    expect(
      sanitizeAnalyticsPath('/user/delete/confirm/reset-secret', {
        token: 'reset-secret',
      })
    ).toBe('/user/delete/confirm/[token]');
  });

  it('redacts opaque IDs when route params are unavailable', () => {
    expect(
      sanitizeAnalyticsPath(
        '/org/organization-name/sites/550e8400-e29b-41d4-a716-446655440000'
      )
    ).toBe('/org/organization-name/sites/:dynamic');
  });

  it('redacts email-like segments when route params are unavailable', () => {
    expect(sanitizeAnalyticsPath('/user/invite/person@example.com')).toBe(
      '/user/invite/:dynamic'
    );
  });

  it('fails closed for missing and invalid paths', () => {
    expect(sanitizeAnalyticsPath(null)).toBe('/unresolved');
    expect(sanitizeAnalyticsPath('https://nexus.example/user/home')).toBe(
      '/unresolved'
    );
  });
});
