import { PageHead, Section, Tiles } from '@/components/site/shell';

export const metadata = { title: 'Security · VATS' };

const items: [string, string][] = [
  ['Self-hosted', 'VATS runs on your server, with its own database and its own LiveKit room server. Recordings stay on your disk or your S3 bucket.'],
  ['Passwords', 'Hashed with Argon2id. The first account becomes the admin; nobody else can sign up on their own.'],
  ['Keys at rest', 'Platform, model and storage keys are encrypted with AES-256-GCM using a key derived from your app secret with Argon2id.'],
  ['Sessions', 'Signed HMAC cookies. Every page and every server action checks the session.'],
  ['API keys', 'Stored only as SHA-256 hashes, scoped to read or write, revocable, with last-used times.'],
  ['Signed webhooks', 'Every delivery can carry an HMAC-SHA256 signature of its body.'],
  ['Per-run tokens', 'Case markers and listen-only room tokens are issued per run, so one run can’t touch another.'],
  ['Retention', 'Recordings are deleted after the retention period you set.'],
];

export default function Security() {
  return (
    <>
      <PageHead eyebrow="Security" title="Your agents, your keys, your server.">
        VATS handles platform credentials and call recordings, so it treats both as secrets.
      </PageHead>
      <Section title="How data is protected"><Tiles items={items} cols="sm:grid-cols-2 lg:grid-cols-4" /></Section>
    </>
  );
}
