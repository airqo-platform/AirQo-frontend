import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';

const isProduction = process.env.NODE_ENV === 'production';
const sessionCookieName = isProduction
  ? '__Secure-next-auth.session-token'
  : 'next-auth.session-token';
const oauthHandoffProviders = new Set([
  'google',
  'github',
  'linkedin',
  'twitter',
]);

const hasOAuthHandoffMarker = (req: NextRequest): boolean => {
  const provider = req.nextUrl.searchParams
    .get('success')
    ?.trim()
    .toLowerCase();

  return Boolean(provider && oauthHandoffProviders.has(provider));
};

const hasUsableAccessToken = (sessionToken: unknown): boolean => {
  if (!sessionToken || typeof sessionToken !== 'object') return false;

  const claims = sessionToken as Record<string, unknown>;
  const rawAccessToken =
    typeof claims.accessToken === 'string' ? claims.accessToken : '';
  const accessToken = rawAccessToken
    .replace(/^JWT\s+/i, '')
    .replace(/^Bearer\s+/i, '')
    .trim();

  if (!accessToken) return false;

  // Match the session callback: JWT access tokens are refreshed by the API
  // client, while opaque tokens are invalid only when their expiry has passed.
  if (accessToken.split('.').length === 3) return true;

  const expiresAt = claims.expiresAt;
  if (typeof expiresAt !== 'string' || !expiresAt.trim()) return true;

  const expiresAtMs = Date.parse(expiresAt);
  return Number.isNaN(expiresAtMs) || expiresAtMs > Date.now();
};

const getAuthenticatedRedirectUrl = (req: NextRequest): URL => {
  const fallbackUrl = new URL('/user/home', req.url);
  const callbackUrl = req.nextUrl.searchParams.get('callbackUrl');

  if (!callbackUrl) return fallbackUrl;

  try {
    const destination = new URL(callbackUrl, req.url);
    if (
      destination.origin !== req.nextUrl.origin ||
      destination.pathname === '/user/login' ||
      destination.pathname.startsWith('/user/login/')
    ) {
      return fallbackUrl;
    }

    return destination;
  } catch {
    return fallbackUrl;
  }
};

export default async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isLoginRoute = pathname === '/user/login';

  if (pathname === '/') {
    return NextResponse.next();
  }

  const token = await getToken({
    req,
    cookieName: sessionCookieName,
    secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  });

  if (token) {
    if (isLoginRoute) {
      // A decodable NextAuth cookie can outlive the API access token it
      // contains. Let the login page render so the user can sign in again.
      if (!hasUsableAccessToken(token)) return NextResponse.next();

      return NextResponse.redirect(getAuthenticatedRedirectUrl(req));
    }

    return NextResponse.next();
  }

  if (isLoginRoute) {
    return NextResponse.next();
  }

  // RSC flight requests expect a payload, not an auth redirect.
  const rscHeader = req.headers.get('rsc');
  const isRscFlight = rscHeader === '1' || req.nextUrl.searchParams.has('_rsc');

  if (isRscFlight) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // The OAuth token is returned in the URL fragment, which is not sent with
  // the request. Let the client auth bootstrap exchange recognized provider
  // handoffs before redirecting unauthenticated page requests to sign-in.
  if (hasOAuthHandoffMarker(req)) {
    return NextResponse.next();
  }

  const signInUrl = new URL('/user/login', req.url);
  signInUrl.searchParams.set('callbackUrl', req.url);
  return NextResponse.redirect(signInUrl);
}

// Protect application pages while leaving APIs and static assets to their own
// auth handlers or public delivery paths.
export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|user/creation|user/forgotPwd|user/delete/confirm|org-invite|request-organization|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)',
  ],
};
