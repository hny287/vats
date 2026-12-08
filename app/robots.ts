import type { MetadataRoute } from 'next';
import { liveSiteUrl } from '@/lib/seo';

// Required by the static export. On a server, liveSiteUrl() still makes this run per request.
export const revalidate = false;

/** Public site and docs are indexable; the app behind sign-in and the API are not. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await liveSiteUrl();
  return {
    rules: { userAgent: '*', allow: ['/', '/get-started', '/product', '/use-cases', '/integrations', '/security', '/faq', '/docs', '/llms.txt'], disallow: ['/api/', '/login', '/forgot-password', '/reset-password', '/runs', '/run', '/settings', '/agents', '/suites', '/sheets', '/platforms', '/providers', '/rooms', '/batches', '/compare', '/insights', '/alerts', '/traces'] },
    ...(base && { sitemap: `${base}/sitemap.xml`, host: base }),
  };
}
