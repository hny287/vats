import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs/measurement');

export default function Measurement() {
  return (
    <>
      <DocTitle title="Measurement">Every measured number in VATS comes from the audio, through the same pipeline: voice activity per track, then speech segments, then turns, then metrics.</DocTitle>

      <H2>Voice activity</H2>
      <P>One detector per side, on 16 kHz PCM16 audio, with timestamps on the call clock. Each side is measured exactly as it is passed to the other agent, on an even 20 ms grid.</P>
      <Table head={['Detector', 'How it decides', 'Default threshold']} rows={[
        ['Silero (default)', <>The Silero VAD model (<C>models/silero_vad.onnx</C>) on 512-sample windows</>, 'speech probability above 0.5'],
        ['Energy', 'Loudness (RMS) of each 20 ms frame; no model', 'RMS above 500'],
      ]} />
      <P>Both share the same gate: speech must last at least <strong>120 ms</strong> to start a segment, and silence must last at least <strong>350 ms</strong> to end one. That stops breaths and clicks from becoming turns.</P>

      <H2>Turns</H2>
      <P>A turn is a run of one side’s speech that the other side doesn’t break into. Pauses of up to <strong>900 ms</strong> inside one side’s speech are merged into the same turn, unless the other side spoke in between.</P>
      <P>A turn’s <strong>latency</strong> is the gap between the end of the other side’s turn and the start of this one, and only for a turn that answers the other side. When a speaker pauses and goes on, the next part of its answer is not a new response: it has no latency, and the pause counts as a mid-turn silence instead. If the gap is negative, the turn started while the other side was still talking: it’s marked as an interruption.</P>
      <P>Checked against the local test agents, which log their own true reply times, VATS’s measured latency is within about 30–80 ms.</P>

      <H2>Metrics</H2>
      <P>Metrics are computed for the whole call and for each case segment. Use these names as the <em>metric</em> of a measured criterion.</P>
      <Table head={['Metric', 'Unit', 'Definition']} rows={[
        [<C key="1">latency_p50</C>, 'ms', 'Median latency of the target’s turns.'],
        [<C key="2">latency_p90</C>, 'ms', '90th percentile of the same.'],
        [<C key="3">latency_max</C>, 'ms', 'Slowest target turn.'],
        [<C key="4">talk_over_count</C>, 'count', 'Target speech that starts while the tester is speaking and overlaps it by more than 200 ms.'],
        [<C key="5">barge_in_yield</C>, 'ms', 'When the tester cuts in while the target is talking, how long the target keeps talking, averaged. Lower means it yields faster.'],
        [<C key="6">silences_over_3s</C>, 'count', 'The target’s long silences: quiet gaps longer than the silence threshold (Settings → Run defaults, default 3 s) that end with the target speaking. The tester’s thinking time doesn’t count.'],
        [<C key="6a">silences_slow_answer</C>, 'count', 'Those silences where the target was slow to answer the tester.'],
        [<C key="6b">silences_mid_turn</C>, 'count', 'Those silences where the target paused in the middle of its own turn.'],
        [<C key="7">longest_silence</C>, 'ms', 'Longest such silence.'],
        [<C key="8">time_to_first_word</C>, 'ms', 'From the start of the segment to the target’s first speech.'],
        [<C key="9">talk_ratio</C>, '%', 'Share of speaking time that is the target’s.'],
        [<C key="10">turns</C>, 'count', 'Turns by both sides.'],
        [<C key="11">target_turns</C>, 'count', 'Turns by the target.'],
        [<C key="12">duration_ms</C>, 'ms', 'Length of the call or the case segment.'],
      ]} />
      <Note>Latency here is what the caller hears: from the end of their speech to the agent’s first audible speech. It includes the platform’s speech recognition, end-of-turn detection, LLM and speech synthesis, and the network between the platform and VATS.</Note>

      <H2>The platform’s own timing</H2>
      <P>For agents on Vapi, VATS also reads Vapi’s own timing for every call and shows it in the report beside its own measurement: the average time per reply, split into hearing the caller, deciding the caller has finished, the model and the voice, plus the network delay between Vapi and VATS. The two numbers should be close; when they are not, something in between deserves a look. The split shows where an agent’s time goes, for example a slow voice model.</P>

      <H2>Turn-taking</H2>
      <P>The report’s Turn-taking panel lists, for each side: how often it paused for 0.8 s or more in the middle of its own answer, how often it cut in on the other side (talking over it, or dropping a short line into a pause in its answer), and how often it restarted a sentence it had already begun, usually after being cut off. Each moment is listed with its time and words. The tester is part of the test, so its cut-ins are not counted against the agent; the run summary uses these facts to explain what went wrong and which side caused it.</P>

      <H2>Per-side audio figures</H2>
      <P>The report also shows audio quality and speech figures for each side, computed from its recording and speech segments. They describe the run; they’re not criteria.</P>
    </>
  );
}
