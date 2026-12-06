import { C, DocTitle, H2, H3, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = { title: 'Scoring and judging · Docs · VATS' };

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
        ['Metric', 'A metric name', <>Measured criteria only, e.g. <C key="p">latency_p50</C>. See <a href="/docs/measurement" className="text-primary hover:underline">Measurement</a>.</>],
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
      ]} />
      <Note>A criterion that couldn’t be scored is left out of both sums instead of counting as zero, and the report says why: no judge model configured, no transcript for that stretch, the metric wasn’t measured, or the judge couldn’t decide.</Note>

      <H2>The judge</H2>
      <P>The judge is a Mastra agent on the LLM chosen in the scoring sheet, or the highest-priority enabled LLM if the sheet doesn’t pick one. It runs at temperature 0, once per criterion per case (or once for call-scoped criteria), and must return:</P>
      <Pre>{`{
  "level": 3,                          // one of the rubric's level numbers
  "evidence": ["…", "…"],              // up to 4 verbatim quotes
  "reasoning": "One or two sentences.",
  "confidence": 0.8                    // 0 to 1
}`}</Pre>
      <P>It sees the criterion and its category, the rubric levels, the case (key, title, intent, expected outcome) and the transcript of that segment with timestamps and speaker labels. For turn-scoped criteria it rates every target turn and reports the average, or the worst, as the level. If the transcript doesn’t contain enough to judge, it is told to pick the lowest level with low confidence. Every judge call is logged on the run (Traces page).</P>

      <H2>Reviews and rescoring</H2>
      <UL items={[
        'Judged scores for a case with confidence under 0.6 are added to the review queue.',
        'A reviewer can accept them, or override them with a note. The note is required.',
        'An override queues a rescore: the stored run is scored again and the note goes to the judge as a reviewer note. The rubric and the transcript evidence still decide the level.',
      ]} />

      <H2>Transcript source</H2>
      <P>Each sheet chooses where the judge’s transcript comes from: the platforms’ own transcripts (default), or your STT provider run on each recorded track. Use STT when a platform gives no transcript (LiveKit Agents) or when you want the same recogniser for every platform you compare.</P>
    </>
  );
}
