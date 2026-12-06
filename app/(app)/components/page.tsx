import { ComponentsView } from '@/components/vats/components-view';
import { listComponents } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function ComponentsPage() {
  const items = await listComponents();
  return <ComponentsView key={items.map((i) => `${i.id}${i.isDefault ? '*' : ''}`).join()} initial={items} />;
}
