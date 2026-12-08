import { pageMeta } from '@/lib/seo';
import { PageHead, Section } from '@/components/site/shell';
import { PLANNED_PLATFORMS, PLATFORMS, STATUS_LABEL, type PlatformStatus } from '@/lib/mock';

const ORDER: PlatformStatus[] = ['available', 'beta', 'in-development', 'coming-soon'];
const TAG: Record<string, string> = { Available: 'bg-ok/15 text-ok', Beta: 'bg-primary/10 text-primary', 'In development': 'bg-warn/15 text-warn', 'Coming soon': 'bg-muted text-muted-foreground' };

export const metadata = pageMeta('/integrations');

type Row = [string, string, string?];
const groups: { title: string; intro: string; rows: Row[] }[] = [
  // From the platform list itself (lib/mock.ts), so the status here always matches the app and the docs.
  { title: 'Voice agent platforms', intro: 'Where your tester and target agents live. VATS fetches the agents and opens a session on each one for every run. Available means tested end to end on a real account; the rest are marked as they are.', rows: [
    ...PLATFORMS.filter((p) => p.status !== 'coming-soon').sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)).map((p): Row => [p.label, p.statusNote, STATUS_LABEL[p.status]]),
    ...PLATFORMS.filter((p) => p.status === 'coming-soon').map((p): Row => [p.label, p.statusNote, STATUS_LABEL[p.status]]),
    ...PLANNED_PLATFORMS.map((p): Row => [p.label, p.note, STATUS_LABEL['coming-soon']]),
  ] },
  { title: 'Judge models', intro: 'The LLM that scores calls and splits transcripts into cases. Bring your own key, or run Ollama or vLLM to keep the judge on your own network.', rows: [
    ['Anthropic', 'Claude models.'], ['OpenAI', 'GPT models.'], ['Azure OpenAI', 'Your Azure deployments.'],
    ['OpenAI-compatible', 'Any server that speaks the OpenAI API with a base URL: Groq, OpenRouter, Ollama, vLLM and others.'],
  ] },
  { title: 'Speech to text', intro: 'Optional. Use it when you’d rather score from your own transcript than the platform’s.', rows: [
    ['Deepgram', 'nova-3 by default.'], ['AssemblyAI', ''], ['OpenAI', 'Or any OpenAI-compatible server, like faster-whisper.'], ['Azure OpenAI', ''], ['ElevenLabs', ''], ['Gladia', ''], ['Rev.ai', ''], ['Groq', ''], ['fal', ''],
  ] },
  { title: 'Notifications', intro: 'Run results and regression alerts.', rows: [
    ['Webhooks', 'JSON POST, signed with HMAC-SHA256.'], ['Slack', 'Incoming webhook.'], ['Email', 'Any SMTP server.'],
  ] },
  { title: 'Storage', intro: 'Where per-track recordings live, with a retention period you choose.', rows: [
    ['Local disk', 'The default.'], ['S3-compatible', 'AWS S3 or any S3-compatible store.'],
  ] },
];

export default function Integrations() {
  return (
    <>
      <PageHead eyebrow="Integrations" title="Swap any part.">
        Voice platforms sit behind one connector interface: adding one is a single file plus a registry line. Speech-to-text providers are one line each, and any OpenAI-compatible LLM works without code. See the docs on writing an adapter.
      </PageHead>
      {groups.map((g) => (
        <Section key={g.title} title={g.title} intro={g.intro}>
          <ul className="grid gap-px border bg-border sm:grid-cols-2 lg:grid-cols-3 rounded-[10px] overflow-hidden">
            {g.rows.map(([name, note, tag]) => (
              <li key={name} className="bg-background p-6">
                <div className="flex items-center justify-between gap-2"><h3 className="text-xl">{name}</h3>{tag && <span className={`shrink-0 px-2 py-0.5 text-xs ${TAG[tag] ?? 'bg-muted'}`}>{tag}</span>}</div>
                {note && <p className="mt-3 text-sm text-muted-foreground">{note}</p>}
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </>
  );
}
