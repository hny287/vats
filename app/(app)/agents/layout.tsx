import { requirePage } from '@/lib/server/auth';

// The page is a client component; the permission check lives here.
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePage('agent', 'read');
  return children;
}
