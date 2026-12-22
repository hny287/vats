import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { PageHead, Section } from '@/components/site/shell';
import { PLANNED_PLATFORMS, PLATFORMS, STATUS_LABEL, type PlatformStatus } from '@/lib/mock';

const labels = (s: PlatformStatus) => [...PLATFORMS.filter((p) => p.status === s), ...(s === 'coming-soon' ? PLANNED_PLATFORMS : [])].map((p) => p.label).join(', ');
const platformAnswer = (['available', 'beta', 'in-development', 'coming-soon'] as const).map((s) => `${STATUS_LABEL[s]}: ${labels(s)}.`).join(' ') + ' The integrations page explains each status.';

export const metadata = pageMeta('/faq');

const faq: [string, string][] = [
  ['What does “simulator” mean here?', 'VATS simulates your callers. A tester agent plays the caller with a persona and works through your test cases, so your agent faces real spoken conversations instead of text replays.'],
  ['Do I need to move my agents into VATS?', 'No. Agents stay on whichever platform hosts them. VATS fetches them and opens a session on that platform for each run.'],
  ['Does it make phone calls?', 'No. There are no phone numbers or SIP. VATS opens each agent’s web, WebSocket or WebRTC session on its platform and connects the two itself. To test how an agent copes with phone audio, choose Phone line under Call setup.'],
  ['Which platforms work today?', platformAnswer],
  ['Where does the tester agent come from?', 'It’s an agent on your own platform account too. VATS creates it there for you, or you import one you already have, and VATS briefs it with the test cases when the call starts.'],
  ['How do I create a tester agent?', 'Go to Agents → New tester. Give it a name, persona, tonality, behaviour, patience (1 to 5), a voice and model from your platform account, and an optional first line. Or describe the caller in a sentence and let AI draft it, then edit. VATS creates it on your platform account (Vapi today) with silent case-marker tools, so you can also see it in your platform dashboard. The situation, like order numbers and goals, comes from each test case, so one tester covers many cases.'],
  ['Does VATS send any data to you?', 'No. VATS runs on your server and sends nothing to its authors or anyone else: no telemetry, no analytics, no account, no licence check. The only outbound connections go to the platforms, models and services you connect, with your keys. See the security page for the full list.'],
  ['Does the tester tell the agent it’s a test?', 'No, on purpose. An agent that knows it’s being tested can behave differently, and cases that try prompt injection or probe policy wouldn’t mean anything. The tester plays a real caller throughout.'],
  ['What if the agent hangs up early?', 'One run is one call. If the call ends before every case is reached, the remaining cases score 0 as not reached and the run shows as incomplete, with how many cases were covered. If your agent ends calls after one request, run the suite with one call per case instead.'],
  ['Can I talk to my agent myself?', 'Yes. Every agent page has Talk to this agent: your browser joins as the caller, with a live transcript. Sessions are recorded and last up to 10 minutes.'],
  ['How is latency measured?', 'From the audio each agent actually heard. Each side is recorded on its own track as it is passed to the other, voice activity detection marks when speech starts and stops, and the gap before each reply is the latency. On Vapi, the report shows Vapi’s own timing beside it (hearing, deciding you finished, model, voice), so you can check the number and see where the time goes.'],
  ['Which LLM does the judge use?', 'The one you configure: Anthropic, OpenAI, Azure OpenAI, or any OpenAI-compatible server such as Groq or Ollama. Run Ollama or vLLM yourself and the judge stays on your network. Until you add one, measured criteria still score.'],
  ['Do I need my own speech-to-text?', 'No. By default the judge reads the platform’s transcript. A scoring sheet can switch to your own STT provider.'],
  ['Can I run tests from CI?', 'Yes. POST to /api/v1/runs with wait: true and the request returns when the run finishes, with the score.'],
  ['Can I run several tests at once?', 'Yes. Each run has its own room and its own sessions, so runs don’t interfere with each other. You set how many rooms can be open at once; extra runs wait for a free one.'],
  ['Can each test case get its own call?', 'Yes. On Run test, choose One call per case: every case gets its own call and room, several at the same time, and the results come together on one page with the average score. You set how many calls go at once, the longest a call may last and how often each case repeats. With the tester and your agent on the same platform, each call uses two of that platform’s concurrent calls, so keep within your plan’s limit.'],
  ['Is Twilio supported?', 'Not yet. A Twilio voice agent can only be reached by a phone call or from a browser today, and VATS doesn’t do phone calls.'],
];

export default function Faq() {
  return (
    <>
      <PageHead eyebrow="FAQ" title="Questions people ask." />
      <Section title="Answers">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
        <p className="max-w-sm text-muted-foreground">Can’t find what you need? The <Link href="/docs" className="text-primary hover:underline">documentation</Link> covers setup, architecture and every integration in detail.</p>
        <div className="border-t">
          {faq.map(([q, a]) => (
            <details key={q} className="group border-b">
              <summary className="cursor-pointer list-none py-5 text-lg marker:hidden after:float-right after:text-primary after:content-['+'] group-open:after:content-['−']">{q}</summary>
              <p className="pb-6 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
        </div>
      </Section>
    </>
  );
}
