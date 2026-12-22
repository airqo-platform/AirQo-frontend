/** @jest-environment node */

import { NextRequest } from 'next/server';
import { encode } from 'next-auth/jwt';
import middleware, { config } from '../../../middleware';

const secret = 'isolated-test-session-secret';
const sessionCookie = 'next-auth.session-token';
const accessToken = 'test-access-token';

describe('page auth middleware', () => {
  const previousSecret = process.env.NEXTAUTH_SECRET;

  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = secret;
  });

  afterEach(() => {
    if (previousSecret === undefined) delete process.env.NEXTAUTH_SECRET;
    else process.env.NEXTAUTH_SECRET = previousSecret;
  });

  it('accepts a session from another AirQo app with the shared secret', async () => {
    const token = await encode({
      secret,
      token: { sub: 'user-1', accessToken },
    });
    const request = new NextRequest('https://nexus.airqo.net/user/home', {
      headers: { cookie: `${sessionCookie}=${token}` },
    });

    expect((await middleware(request)).headers.get('x-middleware-next')).toBe(
      '1'
    );
  });

  it('rejects sessions issued with a different secret', async () => {
    const token = await encode({
      secret: 'unrelated-test-session-secret',
      token: { sub: 'user-1' },
    });
    const request = new NextRequest('https://nexus.airqo.net/user/home', {
      headers: { cookie: `${sessionCookie}=${token}` },
    });

    expect((await middleware(request)).status).toBe(307);
  });

  it('leaves the public home route accessible without a session', async () => {
    const request = new NextRequest('https://nexus.airqo.net/');
    expect((await middleware(request)).headers.get('x-middleware-next')).toBe(
      '1'
    );
  });

  it('redirects to sign-in with the original destination', async () => {
    const originalUrl =
      'https://nexus.airqo.net/system/clients?request_id=client-123';
    const response = await middleware(new NextRequest(originalUrl));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get('location')!);
    expect(location.pathname).toBe('/user/login');
    expect(location.searchParams.get('callbackUrl')).toBe(
      '/system/clients?request_id=client-123'
    );
  });

  it('keeps protected routes behind the server-side redirect during OAuth', async () => {
    const response = await middleware(
      new NextRequest('https://nexus.airqo.net/user/home?success=google')
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location')!).pathname).toBe(
      '/user/login'
    );
  });

  it('allows the dedicated OAuth callback route without a session', async () => {
    const response = await middleware(
      new NextRequest(
        'https://nexus.airqo.net/oauth/callback?callbackUrl=%2Fuser%2Fhome&success=google'
      )
    );

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('does not allow a lookalike OAuth callback path through middleware', async () => {
    const response = await middleware(
      new NextRequest('https://nexus.airqo.net/oauth/callback/extra')
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location')!).pathname).toBe(
      '/user/login'
    );
  });

  it('does not bypass sign-in for an unsupported OAuth handoff marker', async () => {
    const response = await middleware(
      new NextRequest('https://nexus.airqo.net/user/home?success=unknown')
    );

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location')!).pathname).toBe(
      '/user/login'
    );
  });

  it('continues to reject unauthenticated RSC OAuth handoff requests', async () => {
    const response = await middleware(
      new NextRequest('https://nexus.airqo.net/user/home?success=google', {
        headers: { rsc: '1' },
      })
    );

    expect(response.status).toBe(401);
  });

  it('sends an authenticated visit to the login route straight to home', async () => {
    const token = await encode({
      secret,
      token: { sub: 'user-1', accessToken },
    });
    const request = new NextRequest('https://nexus.airqo.net/user/login', {
      headers: { cookie: `${sessionCookie}=${token}` },
    });

    const response = await middleware(request);

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location')!).pathname).toBe(
      '/user/home'
    );
  });

  it('preserves a same-origin callback for an authenticated login visit', async () => {
    const token = await encode({
      secret,
      token: { sub: 'user-1', accessToken },
    });
    const request = new NextRequest(
      'https://nexus.airqo.net/user/login?callbackUrl=%2Fuser%2Fmap%3Fview%3Dmap',
      { headers: { cookie: `${sessionCookie}=${token}` } }
    );

    const response = await middleware(request);

    expect(new URL(response.headers.get('location')!).toString()).toBe(
      'https://nexus.airqo.net/user/map?view=map'
    );
  });

  it('rejects external callbacks and keeps the unauthenticated login route public', async () => {
    const token = await encode({
      secret,
      token: { sub: 'user-1', accessToken },
    });
    const authenticatedRequest = new NextRequest(
      'https://nexus.airqo.net/user/login?callbackUrl=https%3A%2F%2Fevil.example%2F',
      { headers: { cookie: `${sessionCookie}=${token}` } }
    );
    const unauthenticatedRequest = new NextRequest(
      'https://nexus.airqo.net/user/login'
    );

    const authenticatedResponse = await middleware(authenticatedRequest);
    const unauthenticatedResponse = await middleware(unauthenticatedRequest);

    expect(
      new URL(authenticatedResponse.headers.get('location')!).pathname
    ).toBe('/user/home');
    expect(unauthenticatedResponse.headers.get('x-middleware-next')).toBe('1');
  });

  it('keeps login available when the decoded session has no access token', async () => {
    const token = await encode({ secret, token: { sub: 'user-1' } });
    const request = new NextRequest('https://nexus.airqo.net/user/login', {
      headers: { cookie: `${sessionCookie}=${token}` },
    });

    expect((await middleware(request)).headers.get('x-middleware-next')).toBe(
      '1'
    );
  });

  it('keeps login available when an opaque session access token has expired', async () => {
    const token = await encode({
      secret,
      token: {
        sub: 'user-1',
        accessToken,
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      },
    });
    const request = new NextRequest('https://nexus.airqo.net/user/login', {
      headers: { cookie: `${sessionCookie}=${token}` },
    });

    expect((await middleware(request)).headers.get('x-middleware-next')).toBe(
      '1'
    );
  });

  it('keeps the home redirect for JWT access tokens that can be refreshed', async () => {
    const token = await encode({
      secret,
      token: {
        sub: 'user-1',
        accessToken: 'header.payload.signature',
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      },
    });
    const request = new NextRequest('https://nexus.airqo.net/user/login', {
      headers: { cookie: `${sessionCookie}=${token}` },
    });

    const response = await middleware(request);

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location')!).pathname).toBe(
      '/user/home'
    );
  });

  it('runs middleware for the login route so signed-in tabs skip the login page', () => {
    expect(config.matcher.join('')).not.toContain('user/login');
  });

  it('does not accept an OAuth handshake cookie as an app session', async () => {
    const response = await middleware(
      new NextRequest('https://nexus.airqo.net/user/home', {
        headers: { cookie: 'airqo_auth.sid=oauth-state' },
      })
    );
    expect(response.status).toBe(307);
  });

  it('returns 401 for unauthenticated RSC requests', async () => {
    const response = await middleware(
      new NextRequest('https://nexus.airqo.net/user/home', {
        headers: { rsc: '1' },
      })
    );
    expect(response.status).toBe(401);
  });
});
