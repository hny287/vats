'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { confirmTwoFactor, disableTwoFactor, startTwoFactor } from '@/lib/server/auth-actions';

/** Two-factor with an authenticator app: password → QR + backup codes → confirm a code. */
export function TwoFactorCard({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pw, setPw] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<{ qr: string; uri: string; backupCodes: string[] } | null>(null);
  const go = async <T,>(p: Promise<T>) => { setBusy(true); try { return await p; } finally { setBusy(false); } };
  return (
    <Card>
      <CardHeader><CardTitle>Two-factor sign-in</CardTitle><CardDescription>{enabled ? 'On. Signing in asks for a code from your authenticator app.' : 'Off. Turn it on to ask for a code from an authenticator app (1Password, Google Authenticator, Authy) after your password.'}</CardDescription></CardHeader>
      <CardContent className="grid gap-4">
        {!setup && <div className="grid gap-2"><Label htmlFor="tfpw">Your password</Label><Input id="tfpw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>}
        {setup && (
          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt="QR code for your authenticator app" width={180} height={180} className="border bg-white p-1" />
            <div className="grid content-start gap-2 text-sm">
              <span>Scan this with your app, then enter the 6-digit code it shows.</span>
              <span className="text-muted-foreground">Backup codes, each works once if you lose your phone. Save them now:</span>
              <code className="grid grid-cols-2 gap-1 bg-muted p-2 font-mono text-xs">{setup.backupCodes.map((c) => <span key={c}>{c}</span>)}</code>
              <Label htmlFor="tfc">Code</Label>
              <Input id="tfc" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
          </div>
        )}
      </CardContent>
      <CardFooter className="gap-2">
        {enabled ? (
          <Button variant="outline" disabled={busy || !pw} onClick={async () => { const r = await go(disableTwoFactor(pw)); if (!r.ok) toast.error(r.error); else { toast.success('Two-factor turned off'); setPw(''); router.refresh(); } }}>Turn off</Button>
        ) : setup ? (
          <Button disabled={busy || code.trim().length < 6} onClick={async () => { const r = await go(confirmTwoFactor(code)); if (!r.ok) toast.error(r.error); else { toast.success('Two-factor is on'); setSetup(null); setPw(''); setCode(''); router.refresh(); } }}>Confirm and turn on</Button>
        ) : (
          <Button disabled={busy || !pw} onClick={async () => { const r = await go(startTwoFactor(pw)); if (!r.ok) toast.error(r.error); else setSetup(r); }}>Set up</Button>
        )}
      </CardFooter>
    </Card>
  );
}
