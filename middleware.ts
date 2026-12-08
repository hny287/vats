import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

const PUBLIC = ['/robots.txt', '/sitemap.xml', '/llms.txt', '/opengraph-image', '/login', '/get-started', '/welcome', '/product', '/use-cases', '/integrations', '/docs', '/security', '/faq', '/api/health', '/api/markers', '/api/v1', '/api/auth', '/forgot-password', '/reset-password'];  // /api/v1 checks its own API keys; /api/auth is Better Auth (sign-in callbacks, reset links)

export async function middleware(req: NextRequest) {
  if (process.env.VATS_SITE_ONLY) return NextResponse.next();  // website-only build: nothing to sign in to
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  // Optimistic: a Better Auth session cookie is present. Pages and actions check the session for real (lib/server/auth.ts).
  if (getSessionCookie(req, { cookiePrefix: 'vats' })) {
    // The path, for server layouts that need it (two-factor enrolment redirect).
    const headers = new Headers(req.headers); headers.set('x-vats-path', pathname);
    return NextResponse.next({ request: { headers } });
  }
  // signed out at '/': the (app) layout shows the homepage. Not a rewrite: behind nginx (X-Forwarded-Proto https) Next proxies rewrites to itself over TLS and 500s.
  if (pathname === '/') { const headers = new Headers(req.headers); headers.set('x-vats-home', '1'); return NextResponse.next({ request: { headers } }); }
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)'] };
