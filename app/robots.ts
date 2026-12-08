import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

/** Public site and docs are indexable; the app behind sign-in and the API are not. */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: { userAgent: '*', allow: ['/', '/get-started', '/product', '/use-cases', '/integrations', '/security', '/faq', '/docs', '/llms.txt'], disallow: ['/api/', '/login', '/forgot-password', '/reset-password', '/runs', '/run', '/settings', '/agents', '/suites', '/sheets', '/platforms', '/providers', '/rooms', '/batches', '/compare', '/insights', '/alerts', '/traces'] },
    ...(base && { sitemap: `${base}/sitemap.xml`, host: base }),
  };
}
