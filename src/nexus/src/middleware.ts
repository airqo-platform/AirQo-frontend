import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';

const isProduction = process.env.NODE_ENV === 'production';
const sessionCookieName = isProduction
  ? '__Secure-next-auth.session-token'
  : 'next-auth.session-token';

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
