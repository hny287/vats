import { pageMeta } from '@/lib/seo';
import { PageHead, Section, Tiles } from '@/components/site/shell';

export const metadata = pageMeta('/security');

const outbound: [string, string][] = [
  ['Your voice platforms', 'To start sessions, list agents, and fetch transcripts and cost.'],
  ['Your judge model', 'Only a run’s transcript and scores. Audio goes out only if you choose a speech-to-text provider.'],
  ['Notifications and storage', 'Your webhooks, Slack, email and S3 bucket, only if you set them up.'],
  ['Let’s Encrypt', 'For the HTTPS certificate, when you use the bundled Caddy.'],
];

const items: [string, string][] = [
  ['Self-hosted', 'VATS runs on your server, with its own database and its own LiveKit server. The audio between the agents goes through your server only. Recordings stay on your disk or your S3 bucket.'],
  ['Passwords', 'Hashed with Argon2id. The first account becomes the admin; nobody else can sign up on their own. Admins add people.'],
  ['Sessions', 'Handled by Better Auth. You set how long a session lasts, and people can sign out any device. Repeated failed sign-ins lock the account for a while.'],
  ['Two-factor', 'An authenticator app with backup codes. Admins can require it for everyone.'],
  ['Google and Microsoft', 'Optional sign-in for people who already have an account. It never creates new accounts.'],
  ['Roles and permissions', 'Admin, Member, Viewer or your own roles, each a set of permissions per resource and action. Every page, server action and API route checks the exact permission.'],
  ['API keys', 'Stored only as hashes. Each key gets its own permissions per resource and action, an optional expiry and an hourly limit. It stops working when its owner is removed or disabled.'],
  ['Audit log', 'Who changed what and when, plus sign-ins and failed sign-ins.'],
  ['Keys at rest', 'Platform, model and storage keys are encrypted with AES-256-GCM using a key derived from your app secret with Argon2id.'],
  ['Signed webhooks', 'Every delivery can carry an HMAC-SHA256 signature of its body.'],
  ['Per-run tokens', 'Case markers and listen-only room tokens are issued per run, so one run can’t touch another.'],
  ['Retention', 'Recordings and run data are deleted after the retention periods you set.'],
];

export default function Security() {
  return (
    <>
      <PageHead eyebrow="Security" title="Your agents, your keys, your server.">
        VATS handles platform credentials and call recordings, so it treats both as secrets.
      </PageHead>
      <Section title="Nothing leaves your server" intro="VATS sends nothing to its authors or to anyone else. No telemetry, no analytics, no phone-home, no VATS account and no licence check. Everything it stores (agents, suites, runs, recordings, transcripts, scores, users, settings, keys, audit log) lives in your Postgres and your recordings volume.">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
          <div className="grid content-start gap-4 text-sm text-muted-foreground">
            <p>Usage reporting that libraries do by default is switched off in code: Next.js telemetry, Mastra telemetry (PostHog) and Better Auth telemetry. It is also off in the npm scripts and the Docker image.</p>
            <p>The public pages load no third-party scripts, fonts or trackers.</p>
            <p>To keep everything local, use Ollama or vLLM as the judge. Then nothing about a call leaves your network except the platform sessions themselves.</p>
          </div>
          <div>
            <p className="mb-4 text-sm text-muted-foreground">The only outbound connections, all with your own keys:</p>
            <Tiles items={outbound} cols="sm:grid-cols-2" />
          </div>
        </div>
      </Section>
      <Section title="How data is protected"><Tiles items={items} cols="sm:grid-cols-2 lg:grid-cols-4" /></Section>
    </>
  );
}
