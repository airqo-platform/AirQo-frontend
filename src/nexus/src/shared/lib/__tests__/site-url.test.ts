import { getRequestMetadataBase } from '../site-url';

describe('getRequestMetadataBase', () => {
  it('uses the forwarded public origin when the app is behind a proxy', () => {
    const requestHeaders = new Headers({
      host: 'internal-service:3000',
      'x-forwarded-host':
        'nexus-update-preview.azurecontainerapps.io, internal-service:3000',
      'x-forwarded-proto': 'https, http',
    });

    expect(getRequestMetadataBase(requestHeaders)?.origin).toBe(
      'https://nexus-update-preview.azurecontainerapps.io'
    );
  });

  it('uses the direct host when no forwarded host is available', () => {
    const requestHeaders = new Headers({
      host: 'localhost:3000',
      'x-forwarded-proto': 'http',
    });

    expect(getRequestMetadataBase(requestHeaders)?.origin).toBe(
      'http://localhost:3000'
    );
  });

  it('rejects forwarded values that are not a host origin', () => {
    const requestHeaders = new Headers({
      'x-forwarded-host': 'social.example/path',
      'x-forwarded-proto': 'https',
    });

    expect(getRequestMetadataBase(requestHeaders)).toBeUndefined();
  });
});
