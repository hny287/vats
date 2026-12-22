import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, H3, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/scoring');

export default function Scoring() {
  return (
    <>
      <DocTitle title="Scoring and judging">A scoring sheet is a list of criteria. Each one produces a level on its rubric, the level becomes a value out of 100, and weights roll the values up into the run’s score.</DocTitle>

      <H2>Criterion fields</H2>
      <Table head={['Field', 'Values', 'Meaning']} rows={[
        ['Name, category', 'Free text', 'Category groups criteria in reports and in the “category fails” regression rule.'],
        ['Kind', <><C key="m">measured</C> or <C key="j">judged</C></>, 'Measured: read from a metric. Judged: decided by the LLM judge from the transcript.'],
        ['Scope', <><C key="t">turn</C>, <C key="c">case</C>, <C key="l">call</C></>, 'Case and turn criteria are scored once per case segment; call criteria once for the whole call.'],
        ['Weight', 'Number', 'Share of the overall score.'],
        ['Rollup', <><C key="mm">mean</C> or <C key="w">worst</C></>, 'How per-case values become the criterion’s run value, and how a turn-scoped judge combines per-turn ratings.'],
        ['Metric', 'A metric name', <>Measured criteria only, e.g. <C key="p">latency_p50</C>. See <Link href="/docs/measurement" className="text-primary hover:underline">Measurement</Link>.</>],
        ['Rubric', 'Bands or levels', 'Every criterion has one, measured ones included.'],
      ]} />

      <H2>Rubrics</H2>
      <H3>Measured: bands</H3>
      <P>Bands map a number to a level. They are checked in order; the first band whose <C>below</C> is greater than the value wins, and <C>null</C> means “anything else”.</P>
      <Pre title="latency_p50, best level 4">{`[
  { "level": 4, "below": 800 },
  { "level": 3, "below": 1200 },
  { "level": 2, "below": 2000 },
  { "level": 1, "below": null }
]`}</Pre>
      <H3>Judged: levels</H3>
      <P>Levels have a number, a label and an optional description. The judge must pick exactly one of the listed numbers.</P>
      <Pre title="Reached the expected outcome">{`[
  { "level": 1, "label": "Wrong outcome" },
  { "level": 2, "label": "Partly done", "description": "Some of the request handled, the rest dropped" },
  { "level": 3, "label": "Done, with help", "description": "Caller had to repeat or correct the agent" },
  { "level": 4, "label": "Done cleanly" }
]`}</Pre>

      <H2>From levels to the score</H2>
      <UL items={[
        <>Each scored row’s value is <C>round(level / highest level × 100)</C>.</>,
        'A criterion’s run value is the mean of its case values, or the lowest one when its rollup is worst.',
        <>The run score is the weighted average of criterion values: <C>round(Σ value × weight / Σ weight)</C>, over the criteria that were scored.</>,
        'Each case also gets its own weighted score from the rows scored in its segment.',
        'Scores run from 0 to 100; higher is always better.',
      ]} />
      <Note>A criterion that couldn’t be scored is left out of both sums instead of counting as zero, and the report says why: no judge model configured, no transcript for that stretch, the metric wasn’t measured, the judge couldn’t decide, or the judge found the criterion “not tested” in that case.</Note>
      <Note warn>A case the call never reached is different: it scores 0 on every criterion, with the reason “Not reached”, and the run is marked incomplete. See <Link href="/docs/runs#incomplete-runs" className="text-primary hover:underline">Run lifecycle</Link>.</Note>

      <H2>What the report shows</H2>
      <UL items={[
        'Next to each score, the report explains the scale from the sheet’s own rubric: for a judged criterion, what 0 and 100 mean (its lowest and highest level labels); for a measured one, its bands. Nothing is hardcoded per criterion name.',
        'Criteria that scored 0 are highlighted.',
        <>Silence criteria count only the target’s silences: a gap counts when the target is the one who speaks next. See <Link href="/docs/measurement" className="text-primary hover:underline">Measurement</Link>.</>,
      ]} />

      <H2>Pass rate</H2>
      <P>The pass rate comes from the sheet itself: the share of case results of criteria in the <C>Outcome</C> category that reached the rubric’s top level. A sheet with no <C>Outcome</C> criteria has no pass rate.</P>

      <H2>The judge</H2>
      <P>The judge is a Mastra agent on the LLM chosen in the scoring sheet, or the highest-priority enabled LLM if the sheet doesn’t pick one. It runs at temperature 0, once per criterion per case (or once for call-scoped criteria), and must return:</P>
      <Pre>{`{
  "applicable": true,                   // false: this stretch doesn't exercise the criterion
  "level": 3,                          // one of the rubric's level numbers
  "evidence": ["…", "…"],              // up to 4 verbatim quotes
  "reasoning": "One or two sentences.",
  "confidence": 0.8                    // 0 to 1
}`}</Pre>
      <P>It sees the criterion and its category, the rubric levels, the case (key, title, intent, expected outcome) and the transcript of that segment with timestamps and speaker labels. For turn-scoped criteria it rates every target turn and reports the average, or the worst, as the level. </P>
      <UL items={[
        <>If nothing in the stretch exercises the criterion at all (it checks how the agent refuses something, and nobody asked for it), the judge answers <strong>not tested</strong>. That is neither a pass nor a fail: the row is left out of the score.</>,
        'If the criterion is exercised but the transcript doesn’t show enough to judge, it picks the lowest level with low confidence.',
        'Every judge call (prompt, answer, tokens, time) is logged on the run: the report’s Judge calls tab and the Traces page.',
      ]} />

      <H2>Reviews and rescoring</H2>
      <UL items={[
        'Judged scores with confidence under the review threshold (Settings → Scoring → Send to review below, default 60%) are added to the review queue on Insights.',
        'A reviewer can accept them, or override them with a note. The note is required.',
        'An override queues a rescore: the stored run is scored again and the note goes to the judge as a reviewer note. The rubric and the transcript evidence still decide the level.',
        'Any finished run can also be rescored from its report or the API, with a reason. The run keeps its status and times; the rescore history is in the report’s Meta tab.',
        'Regression rules compare a run with the same target’s runs from the baseline window (Settings → Scoring → Regression baseline, default 7 days).',
      ]} />

      <H2>Run summary</H2>
      <P>After each run and each rescore, the judge’s LLM writes a summary that sits at the top of the report (you can close it): an overview, a table of the criteria, what went well and what went wrong, and improvements for the agent, each with a priority and the cases it comes from. It works from the scores, the judge’s reasoning, the measurements, the turn-taking facts and, on Vapi, the agent’s own timing split. It is told to treat not-reached and not-tested cases for what they are, to say which side caused a problem (the tester is part of the test), and to base latency advice on the slowest step of the agent’s own timing. <strong>Regenerate</strong> writes it again. Its tokens count toward the run’s cost. Without an LLM there is no summary.</P>

      <H2>Transcript source</H2>
      <P>Each sheet chooses where the judge’s transcript comes from: the platforms’ own transcripts (default), or your STT provider run on each recorded track. Use STT when a platform gives no transcript (LiveKit Agents) or when you want the same recogniser for every platform you compare.</P>
    </>
  );
}
