import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs/measurement');

export default function Measurement() {
  return (
    <>
      <DocTitle title="Measurement">Every measured number in VATS comes from the audio, through the same pipeline: voice activity per track, then speech segments, then turns, then metrics.</DocTitle>

      <H2>Voice activity</H2>
      <P>The observer runs one detector per track, on 16 kHz PCM16 audio, with timestamps on the room clock.</P>
      <Table head={['Detector', 'How it decides', 'Default threshold']} rows={[
        ['Silero (default)', <>The Silero VAD model (<C>models/silero_vad.onnx</C>) on 512-sample windows</>, 'speech probability above 0.5'],
        ['Energy', 'Loudness (RMS) of each 20 ms frame; no model', 'RMS above 500'],
      ]} />
      <P>Both share the same gate: speech must last at least <strong>120 ms</strong> to start a segment, and silence must last at least <strong>350 ms</strong> to end one. That stops breaths and clicks from becoming turns.</P>

      <H2>Turns</H2>
      <P>A turn is a run of one side’s speech that the other side doesn’t break into. Pauses of up to <strong>900 ms</strong> inside one side’s speech are merged into the same turn, unless the other side spoke in between.</P>
      <P>Each turn’s <strong>latency</strong> is the gap between the end of the other side’s previous turn and the start of this one. If that gap is negative, the turn started while the other side was still talking: it’s marked as an interruption and has no latency.</P>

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
      <Note>Latency here is what a caller hears: from the end of their speech, as it arrives in the room, to the agent’s first audible speech. It includes the platform’s speech recognition, LLM, speech synthesis and the network between the platform and VATS.</Note>

      <H2>Per-side audio figures</H2>
      <P>The report also shows audio quality and speech figures for each side, computed from its recording and speech segments. They describe the run; they’re not criteria.</P>
    </>
  );
}
