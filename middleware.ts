import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth-token';

const PUBLIC = ['/login', '/welcome', '/product', '/use-cases', '/integrations', '/docs', '/security', '/faq', '/api/health', '/api/markers', '/api/v1'];  // /api/v1 checks its own API keys

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (await verifySession(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  // signed out at '/': the (app) layout shows the homepage. Not a rewrite: behind nginx (X-Forwarded-Proto https) Next proxies rewrites to itself over TLS and 500s.
  if (pathname === '/') { const headers = new Headers(req.headers); headers.set('x-vats-home', '1'); return NextResponse.next({ request: { headers } }); }
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)'] };
