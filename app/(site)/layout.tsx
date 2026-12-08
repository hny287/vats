import { SiteShell } from '@/components/site/shell';

// Rendered per request so canonical links and share previews use this install's PUBLIC_URL, not the one at build time.
export const dynamic = 'force-dynamic';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
