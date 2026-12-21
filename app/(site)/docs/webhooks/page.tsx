import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Pre, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs/webhooks');

export default function Webhooks() {
  return (
    <>
      <DocTitle title="Webhooks and notifications">VATS tells you when runs finish, fail or raise a regression, through signed webhooks, Slack or email. Configure them in Settings → Notifications.</DocTitle>

      <H2>Events</H2>
      <Table head={['Event', 'Sent when']} rows={[
        [<C key="1">run.finished</C>, 'A run ends as done or stopped'],
        [<C key="2">run.failed</C>, 'A run ends as error'],
        [<C key="3">regression.opened</C>, 'A run opens a new regression alert (one event per alert)'],
      ]} />
      <P>Each webhook endpoint subscribes to the events you tick. Slack and email receive all three unless you narrow them. A rescore of a target’s latest run sends the run’s event again, plus any new regression.</P>

      <H2>Webhook requests</H2>
      <Pre title="request">{`POST <your endpoint>
Content-Type: application/json
User-Agent: VATS-Webhooks/1
X-VATS-Event: run.finished
X-VATS-Signature: sha256=<hex>      (only when the endpoint has a secret)

{
  "event": "run.finished",
  "at": "2026-12-06T18:20:11.512Z",
  "title": "Run finished: Booking agent scored 84",
  "text": "Status done. Score 84 out of 100.",
  "url": "https://vats.example.com/runs/<run id>",
  "runId": "<run id>",
  "target": "Booking agent",
  "status": "done",
  "score": 84
}`}</Pre>
      <P><C>regression.opened</C> adds <C>severity</C>. Each endpoint shows its last delivery (status code and time, or the error) in Settings.</P>
      <P>With <strong>One call per case</strong>, the calls don’t send events of their own. The batch sends one when all its calls have ended: <C>run.finished</C>, or <C>run.failed</C> if every call failed. It links to the batch and has <C>batchId</C>, <C>runIds</C>, <C>calls</C> and <C>failed</C> in place of <C>runId</C>; <C>score</C> is the average of the scored calls.</P>

      <H2>Verify the signature</H2>
      <P>The signature is an HMAC-SHA256 of the raw request body with the endpoint’s secret. Compute it over the bytes you received, before parsing.</P>
      <Pre title="Node.js">{`import { createHmac, timingSafeEqual } from 'node:crypto';

export function verify(rawBody, header, secret) {
  const want = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
  return typeof header === 'string' && header.length === want.length
    && timingSafeEqual(Buffer.from(header), Buffer.from(want));
}`}</Pre>
      <Pre title="Python">{`import hmac, hashlib

def verify(raw_body: bytes, header: str, secret: str) -> bool:
    want = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(header or "", want)`}</Pre>

      <H2>Slack and email</H2>
      <Table head={['Channel', 'Settings']} rows={[
        ['Slack', 'An incoming webhook URL'],
        ['Email', 'SMTP host, port, user, password, from and to'],
      ]} />
      <P>The same SMTP server sends password reset emails.</P>
      <Note>Delivery failures are recorded and logged, never retried, and never fail the run. Use <strong>Send test</strong> in Settings to check a channel.</Note>
    </>
  );
}
