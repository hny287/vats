import type { MetadataRoute } from 'next';
import { SITE_PAGES, liveSiteUrl, pagePath } from '@/lib/seo';

// Required by the static export. On a server, liveSiteUrl() still makes this run per request.
export const revalidate = false;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await liveSiteUrl();
  return SITE_PAGES.map((p) => ({ url: `${base}${pagePath(p.path)}`, changeFrequency: 'weekly', priority: p.path === '/' ? 1 : p.path.startsWith('/docs') ? 0.6 : 0.8 }));
}
