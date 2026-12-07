import { Badge } from '@/components/ui/badge';
import { SecurityForm } from '@/components/vats/settings-forms';
import { Row, Section } from '@/components/vats/settings-ui';
import { can, requirePage } from '@/lib/server/auth';
import { SOCIAL } from '@/lib/server/better-auth';
import { db } from '@/lib/server/db';
import { setting } from '@/lib/server/settings';

export const metadata = { title: 'Security · Settings · VATS' };

const PROVIDERS = [
  { id: 'google', label: 'Google', env: 'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET', console: 'Google Cloud console → APIs and services → Credentials → OAuth client (Web application)' },
  { id: 'microsoft', label: 'Microsoft', env: 'MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT_ID (optional, default common)', console: 'Microsoft Entra admin center → App registrations → New registration (Web)' },
] as const;

export default async function SecurityPage() {
  const u = await requirePage('settings', 'read');
  const [sec, users] = await Promise.all([setting('security'), db.selectFrom('users').select(['two_factor_enabled']).where('disabled', '=', false).execute()]);
  const base = (process.env.PUBLIC_URL ?? 'http://localhost:3200').replace(/\/$/, '');
  return (
    <>
      <SecurityForm sec={sec} canEdit={can(u, 'settings', 'manage')} enrolled={users.filter((x) => x.two_factor_enabled).length} people={users.length} />
      <Section title="Google and Microsoft sign-in" description="Lets people who already have an account sign in with that provider. Nobody can sign up through it. Set up on the server, in .env, then restart the app.">
        {PROVIDERS.map((p) => (
          <Row key={p.id} label={p.label} hint={SOCIAL[p.id] ? 'Set up. The button shows on the sign-in page.' : `Not set up. Create an app in ${p.console}.`}>
            <div className="grid gap-2 text-sm">
              <span>{SOCIAL[p.id] ? <Badge>On</Badge> : <Badge variant="secondary">Off</Badge>}</span>
              <span className="text-muted-foreground">Redirect URL to register:</span>
              <code className="bg-muted p-2 font-mono text-xs break-all">{base}/api/auth/callback/{p.id}</code>
              <span className="text-muted-foreground">Environment: <span className="font-mono text-xs">{p.env}</span></span>
            </div>
          </Row>
        ))}
      </Section>
    </>
  );
}
