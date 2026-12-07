'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Row, Section } from '@/components/vats/settings-ui';
import { Input } from '@/components/ui/input';
import { confirmTwoFactor, disableTwoFactor, startTwoFactor } from '@/lib/server/auth-actions';

/** Two-factor with an authenticator app: password → QR + backup codes → confirm a code. */
export function TwoFactorCard({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pw, setPw] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<{ qr: string; uri: string; backupCodes: string[] } | null>(null);
  const go = async <T,>(p: Promise<T>) => { setBusy(true); try { return await p; } finally { setBusy(false); } };
  return (
    <Section title="Two-factor sign-in"
      description={enabled ? 'On. Signing in asks for a code from your authenticator app after your password.' : 'Off. Turn it on to ask for a code from an authenticator app (1Password, Google Authenticator, Authy) after your password.'}
      footer={<>{enabled ? (
          <Button variant="outline" disabled={busy || !pw} onClick={async () => { const r = await go(disableTwoFactor(pw)); if (!r.ok) toast.error(r.error); else { toast.success('Two-factor turned off'); setPw(''); router.refresh(); } }}>Turn off</Button>
        ) : setup ? (
          <Button disabled={busy || code.trim().length < 6} onClick={async () => { const r = await go(confirmTwoFactor(code)); if (!r.ok) toast.error(r.error); else { toast.success('Two-factor is on'); setSetup(null); setPw(''); setCode(''); router.refresh(); } }}>Confirm and turn on</Button>
        ) : (
          <Button disabled={busy || !pw} onClick={async () => { const r = await go(startTwoFactor(pw)); if (!r.ok) toast.error(r.error); else setSetup(r); }}>Set up</Button>
        )}</>}>
      {!setup && <Row label="Your password" htmlFor="tfpw" hint={enabled ? 'Needed to turn it off.' : 'Needed to set it up.'}><Input id="tfpw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Row>}
      {setup && <>
        <Row label="1. Scan the code" hint="With your authenticator app.">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt="QR code for your authenticator app" width={180} height={180} className="border bg-white p-1" />
        </Row>
        <Row label="2. Save your backup codes" hint="Each works once if you lose your phone. They aren't shown again.">
          <code className="grid grid-cols-2 gap-1 bg-muted p-3 font-mono text-xs">{setup.backupCodes.map((c) => <span key={c}>{c}</span>)}</code>
        </Row>
        <Row label="3. Enter the code" htmlFor="tfc" hint="The 6 digits your app shows now."><Input id="tfc" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} className="max-w-40" /></Row>
      </>}
    </Section>
  );
}
