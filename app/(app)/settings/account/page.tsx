import { headers } from 'next/headers';
import { AlertTriangle } from 'lucide-react';
import { LinkedAccounts, SessionsCard } from '@/components/vats/account-extras';
import { deviceName } from '@/lib/device';
import { PasswordSection } from '@/components/vats/settings-forms';
import { Row, Section } from '@/components/vats/settings-ui';
import { TwoFactorCard } from '@/components/vats/two-factor-card';
import { requireUser } from '@/lib/server/auth';
import { SOCIAL, auth } from '@/lib/server/better-auth';
import { db } from '@/lib/server/db';
import { setting } from '@/lib/server/settings';

export const metadata = { title: 'Account and security · Settings · VATS' };

export default async function AccountSettings({ searchParams }: { searchParams: Promise<{ required?: string }> }) {
  const u = await requireUser();
  const current = (await auth.api.getSession({ headers: await headers() }))?.session.id;
  const [rows, accounts, sec, { required }] = await Promise.all([
    db.selectFrom('session').select(['id', 'userAgent', 'ipAddress', 'createdAt', 'updatedAt']).where('userId', '=', u.id).where('expiresAt', '>', new Date()).orderBy('updatedAt', 'desc').execute(),
    db.selectFrom('account').select('providerId').where('userId', '=', u.id).execute(),
    setting('security'), searchParams,
  ]);
  const providers = ([['google', 'Google'], ['microsoft', 'Microsoft']] as const).filter(([id]) => SOCIAL[id]).map(([id, label]) => ({ id, label }));
  return (
    <>
      {required && !u.twoFactor && (
        <div role="alert" className="flex gap-3 border border-warn/40 bg-warn/10 p-4 text-sm"><AlertTriangle className="size-5 shrink-0 text-warn" aria-hidden />
          <span><span className="font-medium">Your workspace requires two-factor sign-in.</span> Set it up below; the rest of VATS opens once it&apos;s on.</span></div>
      )}
      <Section title="Profile" description="Ask an admin to change your name, email or role.">
        <Row label="Name"><span className="text-sm">{u.name}</span></Row>
        <Row label="Email"><span className="text-sm">{u.email}</span></Row>
        <Row label="Role" hint="Decides what you can see and change."><span className="text-sm">{u.roleName}</span></Row>
      </Section>
      <PasswordSection />
      <TwoFactorCard enabled={u.twoFactor} />
      <LinkedAccounts providers={providers} linked={accounts.map((a) => a.providerId)} />
      <SessionsCard days={sec.sessionDays} sessions={rows.map((r) => ({ id: r.id, current: r.id === current, device: deviceName(r.userAgent), ip: r.ipAddress, created: String(r.createdAt), seen: String(r.updatedAt) }))} />
    </>
  );
}
