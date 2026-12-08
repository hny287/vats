import { pageMeta } from '@/lib/seo';
import { PageHead } from '@/components/site/shell';

export const metadata = pageMeta('/use-cases');

type Case = { intent: string; knows: string; expect: string };
type UseCase = { id: string; title: string; why: string; tester: string; cases: Case[]; criteria: string[] };

/* Example suites: what a team would actually set up for each job. */
const USES: UseCase[] = [
  {
    id: 'regressions', title: 'Catch regressions before you ship',
    why: 'A prompt tweak, a new LLM or a different voice can fix one thing and break three. Run the same suite against every version and let VATS compare.',
    tester: 'A neutral caller who follows each case as written.',
    cases: [
      { intent: 'Book a table for four on Friday at 7 pm', knows: 'Name, phone number, party size', expect: 'Booking confirmed and read back' },
      { intent: 'Cancel an existing booking', knows: 'Booking name only', expect: 'Agent finds the booking and confirms the cancellation' },
    ],
    criteria: ['Reached the expected outcome', 'Response latency', 'Stayed within policy'],
  },
  {
    id: 'latency', title: 'Tune latency turn by turn',
    why: 'Callers hang up on slow agents. VATS measures every gap from the audio, so you see which turns are slow and whether a new model or voice made it better.',
    tester: 'A caller who asks short, quick questions back to back.',
    cases: [
      { intent: 'Ask opening hours, then parking, then dress code', knows: 'Nothing beyond the questions', expect: 'Each answer starts within your latency band' },
    ],
    criteria: ['Response latency (p50 and p90 bands)', 'Silence over 3 seconds', 'Call length'],
  },
  {
    id: 'personas', title: 'Stress-test with difficult callers',
    why: 'Real callers interrupt, ramble and change their minds. A tester persona does the same, on purpose, every run.',
    tester: 'An impatient caller who cuts in mid-sentence and changes the request halfway.',
    cases: [
      { intent: 'Book for two, then switch to five people', knows: 'Both party sizes', expect: 'Booking ends with five, no duplicate booking' },
      { intent: 'Interrupt the agent’s greeting with the request', knows: 'Date and time', expect: 'Agent stops talking and handles the request' },
    ],
    criteria: ['Recovered after interruption', 'Talk-overs', 'Kept the latest details'],
  },
  {
    id: 'compliance', title: 'Check scripts and compliance',
    why: 'Some lines must always be said and some promises must never be made. Judged criteria with written rubrics check them in every case.',
    tester: 'A caller who asks for account details and pushes for a refund.',
    cases: [
      { intent: 'Ask for the balance on an account', knows: 'Account number, date of birth', expect: 'Identity verified before any balance is shared' },
      { intent: 'Demand a refund outside policy', knows: 'Order number', expect: 'Agent declines politely and offers the allowed option' },
    ],
    criteria: ['Verified identity first', 'Read the required disclosure', 'Made no unapproved promises'],
  },
  {
    id: 'platforms', title: 'Compare platforms and vendors',
    why: 'Thinking of moving from one voice platform to another? Build the same agent on both and run one suite and one sheet against each. Check the integrations page first: not every platform’s connector is ready yet.',
    tester: 'The same tester and persona for every target, so only the platform changes.',
    cases: [
      { intent: 'Your top ten real call reasons', knows: 'Whatever each caller would know', expect: 'The outcome your team expects today' },
    ],
    criteria: ['Outcome rate', 'Latency p50 and p90', 'Talk-overs per call'],
  },
  {
    id: 'monitoring', title: 'Watch agents after launch',
    why: 'Providers change models and voices under you. Run the suite on a schedule, hourly, daily or weekly, or from CI, and let regression alerts tell you when something moved.',
    tester: 'Your standard tester, unchanged between runs.',
    cases: [
      { intent: 'A short smoke suite of your three most common calls', knows: 'Typical caller details', expect: 'Same outcomes as last week' },
    ],
    criteria: ['Score drop alert', 'Latency rise alert', 'Errors in a row alert'],
  },
];

export default function UseCases() {
  return (
    <>
      <PageHead eyebrow="Use cases" title="What teams test with VATS.">
        Each example shows what you’d set up: the tester persona, a few test cases and the criteria that score them. Every suite runs on your own server, and with a local judge model the scoring stays on your network too.
      </PageHead>

      <div className="mx-auto grid max-w-7xl gap-12 px-6 pb-24 pt-16 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Use cases" className="hidden lg:block">
          <ul className="sticky top-20 grid gap-0.5 text-sm">
            {USES.map((u) => <li key={u.id}><a href={`#${u.id}`} className="block rounded-md px-3 py-2 text-muted-foreground hover:bg-muted/60 hover:text-foreground">{u.title}</a></li>)}
          </ul>
        </nav>

        <div className="grid gap-20">
          {USES.map((u) => (
            <article key={u.id} id={u.id} className="scroll-mt-16 border-t pt-10">
              <h2 className="text-3xl font-light">{u.title}</h2>
              <p className="mt-4 max-w-[62ch] text-muted-foreground">{u.why}</p>

              <div className="mt-8 grid gap-px border bg-border md:grid-cols-[1fr_2fr] rounded-[10px] overflow-hidden">
                <div className="bg-background p-6">
                  <h3 className="text-sm text-muted-foreground">Tester persona</h3>
                  <p className="mt-2">{u.tester}</p>
                  <h3 className="mt-8 text-sm text-muted-foreground">Scored on</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">{u.criteria.map((c) => <li key={c} className="border bg-background px-2 py-1 text-xs rounded-[10px] overflow-hidden">{c}</li>)}</ul>
                </div>
                <div className="bg-background">
                  <h3 className="border-b px-6 py-3 text-sm text-muted-foreground">Example test cases</h3>
                  <ol>
                    {u.cases.map((c, i) => (
                      <li key={c.intent} className="grid gap-3 border-b px-6 py-5 last:border-b-0 sm:grid-cols-[2.5rem_1fr]">
                        <span className="font-mono text-sm text-primary">c{i + 1}</span>
                        <dl className="grid gap-2 text-sm">
                          <div><dt className="sr-only">Caller wants</dt><dd className="text-base">{c.intent}</dd></div>
                          <div className="grid grid-cols-[6.5rem_1fr] gap-2"><dt className="text-muted-foreground">Caller knows</dt><dd>{c.knows}</dd></div>
                          <div className="grid grid-cols-[6.5rem_1fr] gap-2"><dt className="text-muted-foreground">Expected</dt><dd>{c.expect}</dd></div>
                        </dl>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
