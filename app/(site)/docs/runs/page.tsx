import { C, DocTitle, H2, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = { title: 'Run lifecycle · Docs · VATS' };

export default function Runs() {
  return (
    <>
      <DocTitle title="Run lifecycle">What happens between pressing Run (or calling the API) and the report.</DocTitle>

      <H2>Statuses</H2>
      <Table head={['Status', 'Meaning']} rows={[
        [<C key="q">queued</C>, 'Inserted by the UI or API with its inputs frozen: the cases and criteria are copied into the run, so later edits to the suite or sheet don’t change it.'],
        [<C key="p">preparing</C>, 'Claimed by the worker; room being created.'],
        [<C key="c">connecting</C>, 'Opening the platform sessions. The target goes first, so it is listening when the tester arrives.'],
        [<C key="l">live</C>, 'Both sides are in the room and talking. Recording and speech detection are running.'],
        [<C key="o">collecting</C>, 'The call ended; recordings, speech events and transcripts are being gathered.'],
        [<C key="s">scoring</C>, 'Turns, case segments and metrics are computed and the judge scores each criterion.'],
        [<C key="d">done</C>, 'Report ready.'],
        [<C key="t">stopped</C>, 'Someone pressed Stop. What was recorded is still scored.'],
        [<C key="e">error</C>, 'A side never connected, the worker restarted mid-run, or something failed. The run’s error field says what.'],
      ]} />

      <H2>The briefing</H2>
      <P>The tester gets every case of the suite in one call. The briefing is plain text, which the connector passes to the platform as a variable, a prompt addition or a first message, depending on the platform:</P>
      <Pre>{`Stay in persona. Work through these cases in order.
Call start_case(case_id) before each case and end_case(case_id) after it.
After the last case, say goodbye and end the session.

[c1] Book a table for four
  intent: book a table for four on Friday at 7 pm
  expected outcome: booking confirmed and read back
  details: name Ana Ribeiro, phone 0612 448 190
[c2] …`}</Pre>
      <P>Where the platform supports tools, the tester also gets two tools, <C>start_case</C> and <C>end_case</C>, each taking a <C>case_id</C> such as <C>c1</C>. They post to <C>PUBLIC_URL/api/markers</C> with a token signed for that run only.</P>

      <H2>When a call ends</H2>
      <UL items={[
        'Grace after the last case: once the tester has ended the final case, the call is ended after the grace period (default 10 s).',
        'Either side hangs up or its session closes.',
        'The maximum session length is reached (default 20 minutes).',
        'Someone presses Stop in the UI.',
      ]} />

      <H2>Case segments</H2>
      <P>Each case’s stretch of the call comes from, in order of preference:</P>
      <UL items={[
        <><strong>Markers:</strong> <C>start_case</C> / <C>end_case</C> times on the room clock. A case the tester never started gets no segment (the call ended first).</>,
        <><strong>The AI splitter:</strong> if no markers arrived at all and an LLM is configured, it reads the turns and returns each case’s first and last turn.</>,
        <><strong>Even split:</strong> with no markers and no LLM, tester turns are divided evenly across the cases.</>,
      ]} />

      <H2>The transcript</H2>
      <UL items={[
        <>If the sheet’s transcript source is <strong>our STT</strong>, each side’s recording is transcribed separately.</>,
        'Otherwise VATS keeps the live transcript lines each platform sends, only the agent’s own words from each side (each platform also transcribes what its agent heard, which would duplicate the other side).',
        'If no live lines arrived, VATS fetches the transcript from the platform after the call, where the connector supports it.',
      ]} />

      <H2>After scoring</H2>
      <UL items={[
        'Regression rules are checked against the target’s recent runs, opening, bumping or resolving alerts.',
        'Low-confidence judgements are queued for review.',
        <>Notifications go out: <C>run.finished</C> or <C>run.failed</C>, plus <C>regression.opened</C> for each new alert.</>,
        'Recordings are copied to S3 when that is the default store.',
      ]} />
      <Note>A reviewer can override a judged score with a note. That queues a rescore: VATS scores the stored run again, passing the note to the judge, and rechecks alerts if it’s the target’s latest run.</Note>
    </>
  );
}
