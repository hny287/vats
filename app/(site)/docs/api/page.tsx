import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Pre, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs/api');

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
    "passRate": 83, "endReason": "grace after last case"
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
      <P>Create a key in Settings → API keys and send it on every request, as a bearer token or in <C>x-api-key</C>:</P>
      <Pre>{`Authorization: Bearer vats_live_…
x-api-key: vats_live_…`}</Pre>
      <P>Each key gets exactly the permissions you tick when you create it, per resource and action:</P>
      <Table head={['Resource', 'Actions']} rows={[
        [<C key="r">run</C>, <><C key="1">read</C>, <C key="2">create</C>, <C key="3">stop</C>, <C key="4">rescore</C></>],
        [<C key="b">batch</C>, <><C key="1">read</C>, <C key="2">create</C></>],
        [<C key="s">schedule</C>, <C key="1">read</C>],
        [<C key="a">agent</C>, <C key="1">read</C>],
        [<C key="u">suite</C>, <C key="1">read</C>],
        [<C key="h">sheet</C>, <C key="1">read</C>],
      ]} />
      <P>A key can also have an expiry (in days) and an hourly request limit. Keys are shown once and stored hashed. A key stops working when it is revoked, when it expires, or when the person who created it is removed or disabled.</P>

      <H2 id="start">POST /api/v1/runs</H2>
      <P>Queues a run. <C>tester</C>, <C>target</C>, <C>suite</C> and <C>sheet</C> each take an id or the exact name shown in VATS; if two items share a name, use the id.</P>
      <Table head={['Field', 'Type', '']} rows={[
        [<C key="1">tester</C>, 'string', 'Required'], [<C key="2">target</C>, 'string', 'Required'], [<C key="3">suite</C>, 'string', 'Required'], [<C key="4">sheet</C>, 'string', 'Required'],
        [<C key="5">wait</C>, 'boolean', 'Hold the request until the run is done, stopped or error, up to 30 minutes. Default false.'],
        [<C key="6">brief</C>, <><C key="o">off</C>, <C key="r">role</C> or <C key="f">full</C></>, <>What the tester is told about the target: nothing, its opening line and role (default), or also its instructions. See <Link key="l" href="/docs/runs#tell-the-tester-about-the-target" className="text-primary hover:underline">Run lifecycle</Link>.</>],
      ]} />
      <Pre title="request">{`curl -X POST https://vats.example.com/api/v1/runs \\
  -H "Authorization: Bearer $VATS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "tester": "Impatient caller", "target": "Booking agent",
        "suite": "Reservations", "sheet": "Default", "wait": true }'`}</Pre>
      <P>Needs <C>run:create</C>. Answers <C>201</C> with the run (shape below). Without <C>wait</C>, its status is <C>queued</C>. When the monthly spending cap (Settings → Cost) is reached, the run is refused with <C>400</C> and a message saying so.</P>
      <Note>With <C>wait: true</C>, make sure every proxy in front of VATS allows long requests (for nginx, <C>proxy_read_timeout 1800s</C>). Otherwise poll <C>GET /api/v1/runs/:id</C>.</Note>

      <H2 id="list">GET /api/v1/runs</H2>
      <P>Needs <C>run:read</C>. Newest first. Query: <C>limit</C> 1 to 100 (default 20), <C>status</C> to filter (<C>queued</C>, <C>live</C>, <C>done</C>, <C>stopped</C>, <C>error</C>, …). Returns <C>{'{ "runs": [ … ] }'}</C>.</P>

      <H2 id="get">GET /api/v1/runs/:id</H2>
      <P>Needs <C>run:read</C>.</P>
      <Pre title="response">{runJson}</Pre>
      <P>Scores are out of 100. <C>passRate</C> is a percentage (see <Link href="/docs/scoring#pass-rate" className="text-primary hover:underline">Pass rate</Link>), or null when the sheet has no Outcome criteria. Criteria that couldn’t be scored are left out; a case the call never reached scores 0.</P>

      <H2 id="stop">POST /api/v1/runs/:id/stop</H2>
      <P>Needs <C>run:stop</C>. A queued run is stopped at once; a run in progress is asked to stop and what was recorded is still scored. Answers <C>202</C> with the run, or <C>409</C> if it has already finished.</P>

      <H2 id="rescore">POST /api/v1/runs/:id/rescore</H2>
      <P>Needs <C>run:rescore</C>. Body: <C>{'{ "reason": "…" }'}</C>, at least 10 characters; the judge reads it. Only finished runs that started can be rescored, one rescore at a time. Answers <C>202</C> with <C>{'{ "rescore": "<id>", "run": "<run id>", "status": "queued" }'}</C>. The run keeps its status and times.</P>

      <H2 id="batches">Batches</H2>
      <Table head={['Endpoint', 'Needs', '']} rows={[
        [<C key="1">GET /api/v1/batches</C>, <C key="p">batch:read</C>, <>Newest first, <C key="l">limit</C> 1 to 100 (default 20). Returns <C key="r">{'{ "batches": [ … ] }'}</C>.</>],
        [<C key="2">GET /api/v1/batches/:id</C>, <C key="p">batch:read</C>, 'One batch with the id, status, score and target of each of its runs.'],
        [<C key="3">POST /api/v1/batches</C>, <C key="p">batch:create</C>, <>Body: <C key="b">{'{ "name", "tester", "suite", "sheet", "targets": [ids], "repeat"?, "concurrency"?, "brief"? }'}</C>. Ids only. Up to 20 targets, repeat 1 to 5 (default 1), concurrency 1 to 8 (default 2). Answers <C key="c">201</C> with the batch.</>],
      ]} />

      <H2 id="lists">Lists</H2>
      <P>To find the ids to start runs with:</P>
      <Table head={['Endpoint', 'Needs', 'Returns']} rows={[
        [<C key="1">GET /api/v1/agents</C>, <C key="p">agent:read</C>, 'id, name, role, platform, version, reachable'],
        [<C key="2">GET /api/v1/suites</C>, <C key="p">suite:read</C>, 'id, name, description, updated_at'],
        [<C key="3">GET /api/v1/sheets</C>, <C key="p">sheet:read</C>, 'id, name, transcript, updated_at'],
        [<C key="4">GET /api/v1/schedules</C>, <C key="p">schedule:read</C>, 'Schedules and when they next run'],
      ]} />

      <H2>Errors</H2>
      <Table head={['Status', 'When']} rows={[
        ['400', 'Body isn’t JSON, a field is missing or wrong, a name matches more than one item, or the spending cap is reached'],
        ['401', 'Missing, unknown, revoked or expired key, or its owner was removed or disabled'],
        ['403', 'The key lacks the permission the endpoint needs; the message names it'],
        ['404', 'No such run or batch'],
        ['409', 'Stop or rescore of a run in the wrong state'],
        ['429', 'The key’s hourly limit is reached'],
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
        [<C key="e">GET /api/export/runs?format=csv|json&days=N</C>, <>Signed-in session with <C key="p">run:read</C></>, 'Every run (or the last N days) with its run-level criterion scores and cost, as a CSV or JSON download. Also on Settings → Recordings and data.'],
      ]} />
    </>
  );
}
