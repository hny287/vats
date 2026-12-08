import type { NextConfig } from 'next';
import { existsSync } from 'node:fs';
import pkg from './package.json' with { type: 'json' };

// The dev server accepts requests for PUBLIC_URL's host (e.g. behind a reverse proxy).
const publicHost = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).hostname : null;

/*
 * SITE_ONLY=1 builds only the public website and docs. The application's route files are named page.app.tsx,
 * route.app.ts, layout.app.tsx...: they are routes only when "app.tsx"/"app.ts" is a page extension, so with SITE_ONLY
 * they are never compiled. The site's own "/" (page.site.tsx) is a route only in that mode.
 */
const SITE_ONLY = ['1', 'true'].includes(process.env.SITE_ONLY ?? '');
// STATIC=1 (with SITE_ONLY) exports plain files for static hosting such as GitHub Pages; BASE_PATH serves it under a
// sub-path (e.g. /vats) and PUBLIC_URL must then include it. The middleware (middleware.app.ts) is left out like the app.
const STATIC = SITE_ONLY && ['1', 'true'].includes(process.env.STATIC ?? '');
// A static export always does its work in .next, even with distDir set, so on a server it would overwrite the
// deployed application. It runs in CI (GitHub Pages workflow); locally only after removing .next on purpose.
if (STATIC && !process.env.CI && existsSync('.next/BUILD_ID')) {
  throw new Error('STATIC=1 would overwrite the application build in .next. Run it in CI, or delete .next first if this machine serves no app.');
}

// The version from package.json, available everywhere (server and browser) as NEXT_PUBLIC_VATS_VERSION.
const nextConfig: NextConfig = {
  devIndicators: false, allowedDevOrigins: publicHost ? [publicHost] : [],
  distDir: SITE_ONLY ? '.next-site' : '.next',  // the site build never overwrites the app's
  typescript: { tsconfigPath: SITE_ONLY ? 'tsconfig.site.json' : 'tsconfig.json' },  // each build checks against its own route types
  pageExtensions: SITE_ONLY ? ['site.tsx', 'tsx', 'ts'] : ['app.tsx', 'app.ts', 'tsx', 'ts'],
  ...(STATIC && { output: 'export' as const, trailingSlash: true, basePath: process.env.BASE_PATH || undefined, images: { unoptimized: true } }),
  env: { NEXT_PUBLIC_VATS_VERSION: pkg.version, VATS_STATIC: STATIC ? '1' : '' },
};

export default nextConfig;
