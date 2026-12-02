import { resolveAuthCookieDomain } from '../auth-cookie-domain';

describe('resolveAuthCookieDomain', () => {
  it('keeps the configured parent domain for a matching subdomain', () => {
    expect(
      resolveAuthCookieDomain('.airqo.net', 'https://nexus.airqo.net')
    ).toBe('.airqo.net');
  });

  it('keeps the cookie host-only until an app URL can validate its domain', () => {
    expect(resolveAuthCookieDomain('.airqo.net', undefined)).toBeUndefined();
  });

  it.each([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://[::1]:3000',
  ])('does not set a parent cookie domain for local URL %s', referenceUrl => {
    expect(resolveAuthCookieDomain('.airqo.net', referenceUrl)).toBeUndefined();
  });

  it('rejects a configured domain that does not contain the app host', () => {
    expect(
      resolveAuthCookieDomain('.airqo.net', 'https://nexus.example.test')
    ).toBeUndefined();
  });

  it('rejects malformed reference URLs and reports the configuration issue', () => {
    const warn = jest.fn();

    expect(
      resolveAuthCookieDomain('.airqo.net', 'not a url', warn)
    ).toBeUndefined();
    expect(warn).toHaveBeenCalledWith({
      kind: 'invalid-reference-url',
      configuredCookieDomain: '.airqo.net',
      referenceUrl: 'not a url',
    });
  });
});
