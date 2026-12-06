import { C, DocTitle, H2, P, Table } from '@/components/site/docs';

export const metadata = { title: 'Data model · Docs · VATS' };

const groups: [string, [string, string][]][] = [
  ['Setup', [
    ['platform_connections', 'One per platform account: platform, name, encrypted credentials, status, last error.'],
    ['agents', 'Fetched agents with role (tester or target), platform, remote id, stored config and version.'],
    ['agent_versions', 'Config snapshots, so runs can say which version they tested.'],
    ['suites, cases', 'Test suites and their cases: key, title, intent, expected, details, category, tags.'],
    ['scoring_sheets, criteria', 'Sheets (transcript source, judge and STT model) and criteria (kind, scope, weight, rollup, metric, rubric).'],
    ['model_configs', 'LLM and STT providers: provider, model, encrypted credentials, priority, enabled.'],
    ['components', 'Default adapter per kind (VAD, storage) chosen on the Components page.'],
    ['settings', 'Key/value JSON: run_defaults, retention, storage, notify.'],
  ]],
  ['Runs', [
    ['runs', 'Status, tester, target, suite, sheet, batch, frozen snapshot of cases and criteria, target version, room, score, metrics, error, timestamps, stop request.'],
    ['run_sessions', 'One per side: platform, remote session id, transport, track, recording key, end reason.'],
    ['run_events', 'Timeline: speech start/stop per side, case markers, logs, judge calls.'],
    ['turns', 'Turn number, side, case, start and end, latency, text, source.'],
    ['case_segments', 'Each case’s stretch of the call.'],
    ['scores', 'One row per criterion per case (or per call): level, max level, value, evidence, reasoning, confidence.'],
    ['batches', 'Groups of runs.'],
    ['run_rescores', 'Rescore requests with the reviewer’s note, previous and new score.'],
  ]],
  ['Quality', [
    ['alert_rules, alerts', 'Regression rules and the alerts they open, with occurrences and resolution notes.'],
    ['reviews', 'Low-confidence judgements and reviewer decisions.'],
  ]],
  ['Access and operations', [
    ['users', 'Accounts with Argon2id password hashes and roles.'],
    ['api_keys', 'SHA-256 hashes, scope, revoked and last-used times.'],
    ['webhooks', 'Endpoints, events, secret, last delivery.'],
    ['api_calls', 'Every platform API call with its duration and result, for the Platforms page health view.'],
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
      <P>Every secret column stores <C>enc:a2:…</C> values (AES-256-GCM; salt, IV and tag included). Runs copy their cases and criteria into <C>runs.snapshot</C> when they’re queued, so editing a suite never changes old results.</P>
    </>
  );
}
