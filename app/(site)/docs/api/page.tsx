import { C, DocTitle, H2, Note, P, Pre, Table } from '@/components/site/docs';

export const metadata = { title: 'REST API · Docs · VATS' };

const runJson = `{
  "id": "6f1c2a9e-…",
  "status": "done",
  "score": 84,
  "error": null,
  "tester": "<agent id>", "target": "<agent id>", "targetVersion": "…",
  "suite": "<suite id>", "sheet": "<sheet id>", "batch": null,
  "createdAt": "…", "startedAt": "…", "endedAt": "…",
  "metrics": {
    "latencyP50Ms": 820, "latencyP90Ms": 1410,
    "talkOvers": 2, "silences": 1, "minutes": 6.4,
    "passRate": 0.83, "endReason": "grace after last case"
  },
  "criteria": [{ "name": "Reached the expected outcome", "score": 90 }],
  "cases": [{ "key": "c1", "score": 100 }, { "key": "c2", "score": 67 }],
  "report": "https://vats.example.com/runs/6f1c2a9e-…"
}`;

export default function Api() {
  return (
    <>
      <DocTitle title="REST API">Start runs and read their results from CI or scripts. Base path: <C>/api/v1</C>.</DocTitle>

      <H2>Authentication</H2>
      <P>Create a key in Settings → API keys and send it on every request:</P>
      <Pre>{`Authorization: Bearer vats_live_…`}</Pre>
      <Table head={['Scope', 'Allows']} rows={[[<C key="r">runs:read</C>, 'List and fetch runs'], [<C key="w">runs:write</C>, 'Everything above, plus starting runs']]} />
      <P>Keys are shown once and stored as SHA-256 hashes. Revoked keys stop working immediately; each key records when it was last used.</P>

      <H2 id="start">POST /api/v1/runs</H2>
      <P>Queues a run. <C>tester</C>, <C>target</C>, <C>suite</C> and <C>sheet</C> each take an id or the exact name shown in VATS; if two items share a name, use the id.</P>
      <Table head={['Field', 'Type', '']} rows={[
        [<C key="1">tester</C>, 'string', 'Required'], [<C key="2">target</C>, 'string', 'Required'], [<C key="3">suite</C>, 'string', 'Required'], [<C key="4">sheet</C>, 'string', 'Required'],
        [<C key="5">wait</C>, 'boolean', 'Hold the request until the run is done, stopped or error, up to 30 minutes. Default false.'],
      ]} />
      <Pre title="request">{`curl -X POST https://vats.example.com/api/v1/runs \\
  -H "Authorization: Bearer $VATS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "tester": "Impatient caller", "target": "Booking agent",
        "suite": "Reservations", "sheet": "Default", "wait": true }'`}</Pre>
      <P>Answers <C>201</C> with the run (shape below). Without <C>wait</C>, its status is <C>queued</C>.</P>
      <Note>With <C>wait: true</C>, make sure every proxy in front of VATS allows long requests (for nginx, <C>proxy_read_timeout 1800s</C>). Otherwise poll <C>GET /api/v1/runs/:id</C>.</Note>

      <H2 id="list">GET /api/v1/runs</H2>
      <P>Newest first. Query: <C>limit</C> 1 to 100 (default 20), <C>status</C> to filter (<C>queued</C>, <C>live</C>, <C>done</C>, <C>stopped</C>, <C>error</C>, …). Returns <C>{'{ "runs": [ … ] }'}</C>.</P>

      <H2 id="get">GET /api/v1/runs/:id</H2>
      <Pre title="response">{runJson}</Pre>
      <P>Criterion and case scores are out of 100. Criteria that couldn’t be scored are left out.</P>

      <H2>Errors</H2>
      <Table head={['Status', 'When']} rows={[
        ['400', 'Body isn’t JSON, a field is missing, or a name matches more than one item'],
        ['401', 'Missing, unknown or revoked key'],
        ['403', <>A <C key="r">runs:read</C> key tried to start a run</>],
        ['404', 'No such run'],
      ]} />
      <P>Error bodies are always <C>{'{ "error": "…" }'}</C> with a sentence you can show as is.</P>

      <H2>Gate a CI job on the score</H2>
      <Pre title="ci.sh">{`SCORE=$(curl -sf -X POST "$VATS_URL/api/v1/runs" \\
  -H "Authorization: Bearer $VATS_KEY" -H "Content-Type: application/json" \\
  -d '{"tester":"Impatient caller","target":"Booking agent","suite":"Reservations","sheet":"Default","wait":true}' \\
  | jq -r .score)

[ "$SCORE" != "null" ] && [ "$SCORE" -ge 80 ] || { echo "Voice score: $SCORE"; exit 1; }`}</Pre>

      <H2>Other endpoints</H2>
      <Table head={['Path', 'Auth', 'Purpose']} rows={[
        [<C key="h">GET /api/health</C>, 'None', 'Liveness check'],
        [<C key="m">POST /api/markers</C>, 'Per-run token', 'Tester case markers. See Custom WebSocket agents.'],
      ]} />
    </>
  );
}
