import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';

const PUBLIC = ['/robots.txt', '/sitemap.xml', '/llms.txt', '/og.png', '/icon.svg', '/login', '/get-started', '/welcome', '/product', '/use-cases', '/integrations', '/docs', '/security', '/faq', '/api/health', '/api/markers', '/api/v1', '/api/auth', '/forgot-password', '/reset-password'];  // /api/v1 checks its own API keys; /api/auth is Better Auth (sign-in callbacks, reset links)

export async function middleware(req: NextRequest) {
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
  // Behind a proxy Next.js builds absolute URLs from the address it listens on (e.g. localhost:3200), so redirect to
  // this install's PUBLIC_URL, or the Host the proxy passed on.
  const base = process.env.PUBLIC_URL || `${req.headers.get('x-forwarded-proto') ?? 'http'}://${req.headers.get('x-forwarded-host') ?? req.headers.get('host')}`;
  return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname + search)}`, base));
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)'] };
