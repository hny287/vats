import { PageHead, Section } from '@/components/site/shell';

export const metadata = { title: 'FAQ · VATS' };

const faq: [string, string][] = [
  ['What does “simulator” mean here?', 'VATS simulates your callers. A tester agent plays the caller with a persona and works through your test cases, so your agent faces real spoken conversations instead of text replays.'],
  ['Do I need to move my agents into VATS?', 'No. Agents stay on Vapi, Bolna or whichever platform hosts them. VATS fetches them and opens a session on that platform for each run.'],
  ['Does it make phone calls?', 'No. There are no phone numbers or SIP. Both agents join a LiveKit room through their platform’s web, WebSocket or WebRTC session.'],
  ['Where does the tester agent come from?', 'It’s an agent on one of your platforms too. You pick it, give it a persona, and VATS briefs it with the test cases when the call starts.'],
  ['How is latency measured?', 'From the audio. Each side is recorded on its own track, voice activity detection marks when speech starts and stops, and the gap between turns is the latency.'],
  ['Which LLM does the judge use?', 'The one you configure: Anthropic, OpenAI, Azure OpenAI, or any OpenAI-compatible server such as Groq or Ollama. Until you add one, measured criteria still score.'],
  ['Do I need my own speech-to-text?', 'No. By default the judge reads the platform’s transcript. A scoring sheet can switch to your own STT provider.'],
  ['Can I run tests from CI?', 'Yes. POST to /api/v1/runs with wait: true and the request returns when the run finishes, with the score.'],
  ['Can I run several tests at once?', 'Yes. Each run has its own room and its own sessions, so runs don’t interfere with each other.'],
  ['Is Twilio supported?', 'Not yet. A Twilio voice agent can only be reached by a phone call or from a browser today, and VATS doesn’t do phone calls.'],
];

export default function Faq() {
  return (
    <>
      <PageHead eyebrow="FAQ" title="Questions people ask." />
      <Section title="Answers">
        <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
        <p className="max-w-sm text-muted-foreground">Can’t find what you need? The <a href="/docs" className="text-primary hover:underline">documentation</a> covers setup, architecture and every integration in detail.</p>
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
