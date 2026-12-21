import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, P, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs/data-model');

const groups: [string, [string, string][]][] = [
  ['Setup', [
    ['platform_connections', 'One per platform account: platform, name, encrypted credentials, status, last error.'],
    ['agents', 'Fetched agents with role (tester or target), platform, remote id, stored config and version.'],
    ['agent_versions', 'Config snapshots, so runs can say which version they tested.'],
    ['suites, cases', 'Test suites and their cases: key, title, intent, expected, details, category, tags.'],
    ['scoring_sheets, criteria', 'Sheets (transcript source, judge and STT model) and criteria (kind, scope, weight, rollup, metric, rubric).'],
    ['model_configs', 'LLM and STT providers: provider, model, encrypted credentials, priority, enabled.'],
    ['components', 'Default adapter per kind (VAD, storage) chosen on the Components page.'],
    ['settings', 'Key/value JSON: workspace, run_defaults, scoring, cost, rooms, security, retention, storage, notify.'],
  ]],
  ['Runs', [
    ['runs', 'Status, tester, target, suite, sheet, batch, frozen snapshot of cases, criteria and tester brief, target version, room, score, cost, metrics (including case coverage, cost breakdown and the run summary), error, timestamps, stop request.'],
    ['run_sessions', 'One per side: platform, remote session id, transport, track, recording key, end reason.'],
    ['run_events', 'Timeline: speech start/stop per side, case markers, logs, judge calls, other model calls (run summary, case splitter).'],
    ['turns', 'Turn number, side, case, start and end, latency, text, source.'],
    ['case_segments', 'Each case’s stretch of the call.'],
    ['scores', 'One row per criterion per case (or per call): level, max level, value, evidence, reasoning, confidence.'],
    ['batches', 'Groups of runs, with repeat and their own concurrency limit.'],
    ['schedules', 'Recurring batches: tester, targets, suite, sheet, repeat, concurrency, hourly / daily / weekly, next and last run.'],
    ['run_rescores', 'Rescore requests with the reason, previous and new score.'],
    ['talk_sessions', 'Talk sessions: agent, who started it, status, room, transcript, cost, end reason, timestamps.'],
  ]],
  ['Quality', [
    ['alert_rules, alerts', 'Regression rules and the alerts they open, with occurrences and resolution notes.'],
    ['reviews', 'Low-confidence judgements and reviewer decisions.'],
  ]],
  ['Access and operations', [
    ['users', 'People: email, name, role (built-in or custom role id), two-factor flag, disabled.'],
    ['session, account, verification, twoFactor', 'Better Auth: sign-in sessions; credential accounts (the Argon2id password hash) and linked Google / Microsoft accounts; reset and verification tokens; two-factor secrets and backup codes.'],
    ['apikey', 'Better Auth API keys: hashed key, owner, permissions, expiry, rate limit, last request.'],
    ['roles', 'Custom roles: name, description and permissions.'],
    ['auth_throttle', 'Failed sign-in counts per address and email, for the lockout.'],
    ['audit_log', 'Who did what and when: actor, action, target, IP address.'],
    ['webhooks', 'Endpoints, events, secret, last delivery.'],
    ['api_calls', 'Every platform API call with its duration and result, for the Platforms page health view.'],
  ]],
  ['Kept for rollback', [
    ['api_keys', 'API keys from before Better Auth. Copied to apikey by migration 0008 and no longer read.'],
  ]],
];

export default function DataModel() {
  return (
    <>
      <DocTitle title="Data model">PostgreSQL tables, grouped by what they’re for. The authoritative schema is <C>db/migrations/</C>; the generated types are in <C>lib/server/db-types.ts</C>.</DocTitle>
      {groups.map(([g, rows]) => (
        <section key={g}>
          <H2>{g}</H2>
          <Table head={['Table', 'Holds']} rows={rows.map(([t, d]) => [<C key={t}>{t}</C>, d])} />
        </section>
      ))}
      <H2>Conventions</H2>
      <P>Stored platform, model and storage keys are <C>enc:a2:…</C> values (AES-256-GCM; salt, IV and tag included). Passwords are Argon2id hashes and API keys are hashed, so neither can be read back. Runs copy their cases, criteria and tester brief into <C>runs.snapshot</C> when they’re queued, so editing a suite never changes old results. Better Auth’s tables keep its own camelCase column names.</P>
    </>
  );
}
