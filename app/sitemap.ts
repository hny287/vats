import type { MetadataRoute } from 'next';
import { SITE_PAGES, siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return SITE_PAGES.map((p) => ({ url: `${base}${p.path}`, changeFrequency: 'weekly', priority: p.path === '/' ? 1 : p.path.startsWith('/docs') ? 0.6 : 0.8 }));
}
