'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useData } from '@/components/vats/data-context';
import { Row, Section } from '@/components/vats/settings-ui';
import { authClient } from '@/lib/auth-client';
import { logoutEverywhere, revokeMySession, unlinkMyAccount } from '@/lib/server/auth-actions';

export type MySession = { id: string; current: boolean; device: string; ip: string | null; created: string; seen: string };

export function SessionsCard({ sessions, days }: { sessions: MySession[]; days: number }) {
  const router = useRouter();
  const { when } = useData();
  return (
    <Section title="Where you're signed in" description={`Each session ends ${days} day${days === 1 ? '' : 's'} after sign-in (set by your workspace).`}
      footer={<form action={logoutEverywhere}><Button type="submit" variant="outline">Sign out everywhere</Button></form>}>
      {sessions.map((s) => (
        <div key={s.id} className="grid gap-1 px-6 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="grid gap-0.5 text-sm">
            <span className="flex items-center gap-2 font-medium">{s.device}{s.current && <Badge variant="secondary">this device</Badge>}</span>
            <span className="text-muted-foreground">{s.ip ?? 'unknown address'} · signed in {when(s.created)} · last active {when(s.seen)}</span>
          </div>
          {!s.current && <Button size="sm" variant="ghost" onClick={async () => { const r = await revokeMySession(s.id); if (!r.ok) toast.error(r.error); else { toast.success('Signed out on that device'); router.refresh(); } }}>Sign out</Button>}
        </div>
      ))}
    </Section>
  );
}

export function LinkedAccounts({ providers, linked }: { providers: { id: 'google' | 'microsoft'; label: string }[]; linked: string[] }) {
  const router = useRouter();
  if (!providers.length) return null;
  return (
    <Section title="Sign in with" description="Link your Google or Microsoft account to sign in with it. It must use the same email as this account.">
      {providers.map((p) => {
        const on = linked.includes(p.id);
        return (
          <Row key={p.id} label={p.label} hint={on ? 'Linked.' : 'Not linked.'}>
            <div>{on
              ? <Button variant="outline" onClick={async () => { const r = await unlinkMyAccount(p.id); if (!r.ok) toast.error(r.error); else { toast.success(`${p.label} unlinked`); router.refresh(); } }}>Unlink</Button>
              : <Button variant="outline" onClick={() => void authClient.linkSocial({ provider: p.id, callbackURL: '/settings/account' })}>Link {p.label}</Button>}</div>
          </Row>
        );
      })}
    </Section>
  );
}
