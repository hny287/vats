import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center p-4 text-center">
      <div className="grid gap-3">
        <p className="font-mono text-sm text-muted-foreground">404</p>
        <h1 className="text-3xl font-semibold">Nothing here</h1>
        <p className="text-muted-foreground">That run, agent or page doesn&apos;t exist, or it was deleted.</p>
        <Button asChild className="justify-self-center"><Link href="/">Back to overview</Link></Button>
      </div>
    </main>
  );
}
