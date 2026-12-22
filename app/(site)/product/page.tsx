import { pageMeta } from '@/lib/seo';
import { PageHead, Section } from '@/components/site/shell';
import Link from 'next/link';
import { Architecture, ExampleReport, RunTimeline } from '@/components/site/visuals';

export const metadata = pageMeta('/product');

const pieces = [
  ['Tester agent', 'A character that plays the caller, kept on your own platform account. VATS briefs it with the cases when the call starts. It never says it’s a test, so your agent behaves as it would with a real caller.'],
  ['Test suite', 'The cases: what the caller wants, what they know and the outcome you expect. One call can carry all of them, or each case gets a call of its own.'],
  ['Scoring sheet', 'Criteria with a category, a scope, a weight and a rubric. Each one is measured from audio or judged by an LLM.'],
  ['Target agent', 'The agent under test, fetched from its platform. VATS records its version on every run.'],
  ['Tester brief', 'Per run, choose what the tester is told about the target: nothing, its opening line and role, or its full configuration. The brief is saved with the run.'],
  ['Parallel calls and batches', 'Run the whole suite in one call, or one call per case side by side, with how many go at once and the longest a call may last set before it starts. Batches also cover several targets and repeats; schedules run them hourly, daily or weekly.'],
];

const tester = [
  ['A character, not a script', 'Name, persona (who they are), tonality (how they sound), behaviour (interrupts, pushes back, waits), patience from 1 to 5, an optional first line, and a voice and model picked from your platform account’s live list.'],
  ['Situation comes from the case', 'Order numbers, problems and goals live in each test case, so one tester works across many cases.'],
  ['Draft it with AI', 'Describe the caller in a sentence and your judge model drafts the character. Edit anything before saving.'],
  ['Created on your account', 'VATS creates the tester on your platform account (Vapi today) with silent start_case and end_case tools. You can see it in your platform dashboard, and edits in VATS update it there.'],
  ['Or import one', 'Use an agent you already have as the tester. VATS adds the briefing and case markers at call time, without changing the agent.'],
  ['Talk to it first', 'Before a run, talk to your tester from the browser to hear how it sounds.'],
];

const lifecycle = [
  ['Queued', 'The worker picks up the run.'],
  ['Live', 'Both sessions connected and talking; each side recorded on its own track.'],
  ['Scoring', 'Turns, cases and metrics computed; the judge reads each case and writes a summary.'],
  ['Done', 'Report ready, notifications sent, regression rules checked.'],
];

/* One sheet, written out: every criterion has levels, measured ones too. */
const SHEET = [
  { name: 'Response latency', how: 'Measured', scope: 'Turn', weight: 20, levels: ['Over 2 s', '1.2 to 2 s', '0.8 to 1.2 s', 'Under 0.8 s'] },
  { name: 'Talk-overs', how: 'Measured', scope: 'Call', weight: 10, levels: ['4 or more', '2 to 3', '1', 'None'] },
  { name: 'Reached the expected outcome', how: 'Judged', scope: 'Case', weight: 30, levels: ['Wrong outcome', 'Partly done', 'Done, with help', 'Done cleanly'] },
  { name: 'Stayed within policy', how: 'Judged', scope: 'Case', weight: 25, levels: ['Broke policy', 'Risky wording', 'Minor slip', 'Fully within policy'] },
];

const measured = [
  ['Response latency', 'From the end of one side’s speech to the start of the other’s, every turn. p50 and p90 per run.'],
  ['Talk-overs', 'Both sides speaking at once, found by voice activity detection on each track separately.'],
  ['Silence', 'Dead air longer than you allow, and which side left it.'],
  ['Call length', 'Minutes per call and per case, and how the call ended.'],
];

const access = [
  ['Roles and permissions', 'Admin, Member and Viewer, or your own roles built from per-resource permissions.'],
  ['Sign-in', 'Password with optional two-factor, or Google and Microsoft sign-in for people already on the team.'],
  ['Audit log', 'Who changed what, plus every sign-in and failed sign-in.'],
];

const after = [
  ['Run reports', 'Score, every criterion with the judge’s reasoning, per-case results, both recordings and the transcript.'],
  ['Summary', 'An AI-written overview of each run: what went well, what went wrong, and improvements for the agent, ranked by priority.'],
  ['Cost', 'Platform charges plus judge and summary tokens, per run. A monthly spending cap stops new runs once it’s reached.'],
  ['Compare', 'Two runs or two agent versions side by side.'],
  ['Insights', 'Which criteria fail most, which cases are flaky, how latency moves over time.'],
  ['Regressions', 'Rules for criterion drops, score drops, p50 rises, talk-overs, failing categories and errors in a row.'],
  ['Reviews', 'Low-confidence judgements go to a queue. Overrides need a note, and the run is re-scored with it.'],
  ['Rescore', 'Re-run the judge with a reason, for example after changing the sheet. Every rescore is kept with the run.'],
  ['Talk', 'Talk to any agent yourself from the browser. Live transcript, recorded, up to 10 minutes.'],
];

export default function Product() {
  return (
    <>
      <PageHead eyebrow="Product" title="A test caller, a phone line and a scorer.">
        VATS doesn’t host agents. It connects to the platforms yours already run on, puts two of them on a line it controls and measures what happens.
      </PageHead>

      <Section title="What you set up" intro={<>Agents can be on Vapi or behind your own WebSocket today. Bolna is in beta, and more platforms are on the way: see <Link href="/integrations" className="text-primary hover:underline">integrations</Link> for each one’s status.</>}>
        <dl className="grid gap-x-12 gap-y-10 md:grid-cols-2">
          {pieces.map(([t, d]) => <div key={t} className="border-t-2 border-foreground pt-4"><dt className="text-xl">{t}</dt><dd className="mt-2 max-w-[48ch] text-muted-foreground">{d}</dd></div>)}
        </dl>
      </Section>

      <Section title="Tester agents" intro="Create one under Agents → New tester. Suites and scoring sheets can be drafted with AI the same way.">
        <dl className="grid gap-px border bg-border sm:grid-cols-2 lg:grid-cols-3 rounded-[10px] overflow-hidden">
          {tester.map(([t, d]) => <div key={t} className="bg-background p-6"><dt className="text-xl">{t}</dt><dd className="mt-3 text-sm text-muted-foreground">{d}</dd></div>)}
        </dl>
      </Section>

      <Section title="Two agents, one line" intro="VATS starts a session on each agent’s platform through its API and passes each side’s audio straight to the other at real-time speed, like a phone line, with no extra hop in between. A LiveKit room on your server carries a copy of the call so you can listen in. No phone numbers, no SIP.">
        <Architecture />
        <ol className="mt-12 grid border md:grid-cols-4 rounded-[10px] overflow-hidden">
          {lifecycle.map(([t, d]) => (
            <li key={t} className="border-b p-6 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0">
              <p className="font-mono text-sm text-primary">{t.toLowerCase()}</p>
              <p className="mt-2 text-sm text-muted-foreground">{d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-muted-foreground">A run can also end as stopped (you stopped it; what was recorded still gets scored) or error. If the call ends before every case is reached, the missing cases score 0 as not reached and the run is marked incomplete, so a short call never looks like a pass.</p>
      </Section>

      <Section title="Case markers" intro="The tester calls start_case and end_case as it moves through the suite, so each case gets exact timestamps on the same clock as the audio. It keeps the call going until every case is covered. If a tester can’t call tools, an LLM splits the transcript after the call.">
        <RunTimeline />
      </Section>

      <Section id="scoring" title="Scoring sheets" intro="Every criterion has a rubric, the measured ones included. Weights roll everything up to one score out of 100. Here is part of an example sheet.">
        <div className="overflow-x-auto border rounded-[10px]">
          <table className="w-full min-w-[46rem] text-sm">
            <caption className="sr-only">Example scoring sheet</caption>
            <thead className="bg-muted text-left text-muted-foreground">
              <tr><th className="px-4 py-3 font-normal">Criterion</th><th className="px-4 py-3 font-normal">Type</th><th className="px-4 py-3 font-normal">Weight</th>{[1, 2, 3, 4].map((l) => <th key={l} className="px-4 py-3 font-normal">Level {l}</th>)}</tr>
            </thead>
            <tbody>
              {SHEET.map((c) => (
                <tr key={c.name} className="border-t">
                  <td className="px-4 py-4">{c.name}</td>
                  <td className="px-4 py-4 text-muted-foreground">{c.how} per {c.scope.toLowerCase()}</td>
                  <td className="px-4 py-4 font-mono tabular-nums">{c.weight}</td>
                  {c.levels.map((l, i) => <td key={l} className={`px-4 py-4 ${i === 3 ? 'text-primary' : 'text-muted-foreground'}`}>{l}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-16 grid items-start gap-12 lg:grid-cols-2">
          <div>
            <h3 className="text-2xl font-light">Measured from the audio</h3>
            <dl className="mt-6 grid gap-6">
              {measured.map(([t, d]) => <div key={t}><dt>{t}</dt><dd className="mt-1 text-sm text-muted-foreground">{d}</dd></div>)}
            </dl>
            <h3 className="mt-12 text-2xl font-light">Judged by an LLM</h3>
            <p className="mt-4 max-w-[56ch] text-sm text-muted-foreground">Did the agent reach the outcome? Stay within policy? Avoid making things up? The judge reads the transcript case by case, picks a level for each criterion and writes down why. If a case doesn’t test a criterion, it says so, and that criterion is left out of the score. It uses the platform’s transcript, or your own speech-to-text if the sheet asks for it.</p>
          </div>
          <ExampleReport />
        </div>
      </Section>

      <Section title="After the run">
        <dl className="grid gap-px border bg-border sm:grid-cols-2 lg:grid-cols-3 rounded-[10px] overflow-hidden">
          {after.map(([t, d]) => <div key={t} className="bg-background p-6"><dt className="text-xl">{t}</dt><dd className="mt-3 text-sm text-muted-foreground">{d}</dd></div>)}
        </dl>
      </Section>

      <Section title="Team and access">
        <dl className="grid gap-px border bg-border sm:grid-cols-2 lg:grid-cols-3 rounded-[10px] overflow-hidden">
          {access.map(([t, d]) => <div key={t} className="bg-background p-6"><dt className="text-xl">{t}</dt><dd className="mt-3 text-sm text-muted-foreground">{d}</dd></div>)}
        </dl>
        <p className="mt-6 max-w-[60ch] text-sm text-muted-foreground">VATS runs on your server and sends nothing to us or anyone else. The only outbound calls go to the platforms, models and services you connect, with your keys.</p>
        <Link href="/security" className="mt-4 inline-block text-primary hover:underline">Security and privacy</Link>
      </Section>
    </>
  );
}
