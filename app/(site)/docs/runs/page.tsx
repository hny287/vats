import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/runs');

export default function Runs() {
  return (
    <>
      <DocTitle title="Run lifecycle">What happens between pressing Run (or calling the API) and the report.</DocTitle>

      <H2>Starting runs</H2>
      <UL items={[
        <><strong>Run test</strong>: pick a tester, a target, a suite and a sheet, then set up the calls (below). Or start it from the <Link href="/docs/api" className="text-primary hover:underline">REST API</Link>.</>,
        <><strong>Batches</strong>: one tester, suite and sheet against up to 20 targets, each pair repeated up to 5 times, with the batch’s own limit on how many run at once (up to 32).</>,
        <><strong>Schedules</strong>: a batch that starts hourly, daily or weekly, at a time in the workspace time zone (Settings → General).</>,
      ]} />
      <H2 id="call-setup">Call setup: one call or one per case</H2>
      <P>On <strong>Run test</strong>, the Call setup card decides how the suite becomes calls before anything starts:</P>
      <Table head={['Option', 'What it does']} rows={[
        ['One call for all cases (default)', 'The tester works through the whole suite in one conversation. One run, one report.'],
        ['One call per case', 'Every case gets its own call and room, briefed with that case only. The calls are grouped in a batch: one row per case with its status, score and call, the average of the scored calls on top, and Stop all calls while it runs.'],
        ['Calls at once', 'How many of the run’s calls go at the same time (up to 32). Shown with one call per case, or when a call is repeated.'],
        ['Max minutes per call', 'The longest one call may last (1 to 120). Defaults to 5 with one call per case, and to Longest session (Settings → Run defaults) with one call.'],
        ['Repeat', 'Run each case (or the whole call) up to 5 times, to see how stable a score is.'],
        ['Audio', 'Normal (16 kHz), or Phone line: 8 kHz telephone audio (G.711 μ-law) between VATS and the agent’s platform, so the agent hears and speaks as on a phone call. Vapi only for now; agents on other platforms stay at 16 kHz. Recordings carry the phone sound, because that is what the agents heard.'],
      ]} />
      <P>Before you start, the page says how many calls there will be, how many can run at a time and which limit holds the rest back: the workspace’s runs at the same time or the room server’s rooms at the same time. Calls start one after another, a second or two apart, then run side by side.</P>
      <P>Each call opens a session on the tester’s platform and one on the target’s, so with both agents on the same platform a call uses two of its concurrent calls. If the platform says it is at its limit, the call goes back in the queue and tries again every 20 seconds, for up to 10 minutes, and the batch page says it is waiting. Keeping Calls at once within your plan’s limit avoids the wait.</P>
      <P>Calls made one per case are scored like any run, but they stay out of regression alerts and their baselines, which compare full-suite runs. The batch sends one notification when all its calls have ended.</P>

      <P>Two limits apply before a run starts:</P>
      <UL items={[
        <><strong>Monthly spending cap</strong> (Settings → Cost): once this month’s runs have cost that much, new runs, batches and scheduled runs are refused until next month or until the cap is raised. 0 means no cap.</>,
        <><strong>Rooms at the same time</strong> (Settings → Room server, default 10): every run and every Talk session holds one LiveKit room. When the limit is reached, queued runs wait for a free room. VATS counts the rooms LiveKit really has open, so rooms left behind count too. The worker’s own limit (Settings → Run defaults → Runs at the same time) applies as well.</>,
      ]} />

      <H2>Statuses</H2>
      <Table head={['Status', 'Meaning']} rows={[
        [<C key="q">queued</C>, 'Inserted by the UI or API with its inputs frozen: the cases, the criteria and the tester brief are copied into the run, so later edits to the suite, sheet or target don’t change it. Waits for a free worker slot and a free room.'],
        [<C key="p">preparing</C>, 'Claimed by the worker; room being created.'],
        [<C key="c">connecting</C>, 'Opening the platform sessions. The target goes first, so it is listening when the tester arrives. A session that fails to start is retried once after 3 seconds (Settings → Run defaults → Retry a failed start).'],
        [<C key="l">live</C>, 'Both sides are in the room and talking. Recording and speech detection are running.'],
        [<C key="o">collecting</C>, 'The call ended; recordings, speech events and transcripts are being gathered.'],
        [<C key="s">scoring</C>, 'Turns, case segments and metrics are computed and the judge scores each criterion.'],
        [<C key="d">done</C>, 'Report ready.'],
        [<C key="t">stopped</C>, 'Someone pressed Stop. What was recorded is still scored. A run stopped while still queued ends without a call.'],
        [<C key="e">error</C>, 'A side never connected, the worker restarted mid-run, or something failed. The run’s error field says what.'],
      ]} />

      <H2>The briefing</H2>
      <P>By default the tester gets every case of the suite in one call. With <strong>Run test</strong> → <em>Call setup</em> → <strong>One call per case</strong>, every case gets its own call and room, several at once, and the briefing covers only that case. Those calls are grouped in a batch with their average score, and they are left out of regression alerts, which compare full-suite runs. The briefing is plain text, which the connector passes to the platform as a variable, a prompt addition or a first message, depending on the platform:</P>
      <Pre>{`Stay in persona. Cover every case below in this one call.
Keep the call open until all cases are done: many agents wrap up and hang up
as soon as you agree, confirm or say goodbye.
So raise the open-ended cases first (questions, objections, requests), and leave
anything that lets the agent finish (agreeing, confirming, accepting) for your last case.
If the agent starts to close the call before you are done, do not say goodbye:
bring up your next case instead.
Call start_case(case_id) before each case and end_case(case_id) after it,
in the order you actually do them.
After the last case, say goodbye and end the session.

[c1] Book a table for four
  intent: book a table for four on Friday at 7 pm
  expected outcome: booking confirmed and read back
  details: name Ana Ribeiro, phone 0612 448 190
[c2] …`}</Pre>
      <P>Where the platform supports tools, the tester also gets two tools, <C>start_case</C> and <C>end_case</C>, each taking a <C>case_id</C> such as <C>c1</C>. They post to <C>PUBLIC_URL/api/markers</C> with a token signed for that run only. On Vapi the tool calls are silent, so the target hears nothing.</P>
      <P>The tester never says it is a test. That is on purpose: an agent that knows it is being tested behaves differently, and prompt-injection cases would test nothing.</P>

      <H2>Tell the tester about the target</H2>
      <P>Each run (and batch) chooses how much the tester is told about the target. The text is built when the run is queued, frozen with it and shown in the report’s Meta tab.</P>
      <Table head={['Option', 'The tester gets']} rows={[
        ['Nothing', 'Only the test cases.'],
        ['Opening line and role (default)', 'The target’s name and its opening line, so it waits for the greeting and plays the person the target expects to talk to. The target’s script stays hidden.'],
        ['Full configuration', 'Also the target’s own instructions. The tester then knows what is coming, which weakens policy and prompt-leak cases. Use it for walkthroughs.'],
      ]} />
      <P>If the target greets first (it has an opening line, or is set to speak first), the tester is told to let the greeting finish and answer it, instead of talking over it.</P>

      <H2>When a call ends</H2>
      <UL items={[
        'Grace after the last case: once the tester has ended every case, in whatever order, the call is ended after the grace period (default 10 s). If the last listed case has ended and no other case starts for a minute, the call is ended too.',
        'Either side hangs up or its session closes. Many targets close the call as soon as the caller agrees or says goodbye; that is why the tester leaves agreeing for last.',
        'The maximum session length is reached (default 20 minutes).',
        'Someone presses Stop in the UI.',
      ]} />

      <H2>Case segments</H2>
      <P>Each case’s stretch of the call comes from, in order of preference:</P>
      <UL items={[
        <><strong>Markers:</strong> <C>start_case</C> / <C>end_case</C> times on the room clock.</>,
        <><strong>The AI splitter:</strong> if no markers arrived at all and an LLM is configured, it reads the turns and returns each case’s first and last turn.</>,
        <><strong>Even split:</strong> with no markers and no LLM, tester turns are divided evenly across the cases.</>,
      ]} />

      <H2>Incomplete runs</H2>
      <P>One run is one call. If the call ends before every case was reached (the target hung up early, or the time limit hit), each missing case scores 0 on every criterion with the reason “Not reached”, and the run shows <strong>Incomplete · N of M cases</strong>. A case counts as reached when it has a segment. If your agent ends calls after one request, run the suite with <Link href="#call-setup" className="text-primary hover:underline">one call per case</Link>.</P>

      <H2>The transcript</H2>
      <UL items={[
        <>If the sheet’s transcript source is <strong>our STT</strong>, each side’s recording is transcribed separately.</>,
        'Otherwise VATS keeps the live transcript lines each platform sends, only the agent’s own words from each side (each platform also transcribes what its agent heard, which would duplicate the other side).',
        'For each side that sent no live lines, VATS fetches that side’s transcript from the platform after the call, where the connector supports it. Bolna sends audio only, so its transcript always comes this way.',
      ]} />

      <H2>After scoring</H2>
      <UL items={[
        'Regression rules are checked against the target’s recent runs (Settings → Scoring → Regression baseline, default 7 days), opening, bumping or resolving alerts.',
        'Judgments below the review threshold (Settings → Scoring, default 60% confidence) are queued for review.',
        <>Notifications go out: <C>run.finished</C> or <C>run.failed</C>, plus <C>regression.opened</C> for each new alert.</>,
        'The run summary is written: an overview, what went well and what went wrong, and improvements for the agent. See Scoring and judging.',
        'The cost is recorded: platform charges where the platform reports them, plus the judge’s and the summary’s tokens.',
        'Recordings are copied to S3 when that is the default store.',
      ]} />

      <H2>Rescoring</H2>
      <P>A finished run can be scored again from what it stored: from the report, by a reviewer overriding a judgment (the note is required), or through the API. Each rescore has a reason, which the judge reads. A rescore replaces the scores, judge calls and undecided review items, and writes a new summary; the run keeps its status and its start and end times. Every rescore is listed in the report’s Meta tab.</P>

      <H2>Talk to an agent</H2>
      <P>Every agent page has <strong>Talk to this agent</strong>, to hear an agent yourself before testing it. The worker puts the agent in its own LiveKit room (<C>talk-&lt;id&gt;</C>) and your browser joins as the caller: your microphone in, the agent’s voice out, with a live transcript where the platform sends one.</P>
      <UL items={[
        'Ends when you press Stop, when the agent hangs up, or after 10 minutes.',
        'Both sides are recorded, and the cost is read from the platform where it reports one.',
        'Needs the run:create permission, and counts toward the rooms-at-the-same-time limit like a run.',
        <>The browser must be allowed to use the microphone. Behind nginx, send <C>Permissions-Policy: microphone=(self)</C>; see <Link href="/docs/deploy" className="text-primary hover:underline">Production deployment</Link>.</>,
        'Bolna sends no live transcript, so a Talk session with a Bolna agent shows none yet.',
      ]} />
    </>
  );
}
