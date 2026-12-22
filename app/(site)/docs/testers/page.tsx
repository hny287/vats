import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Table, UL } from '@/components/site/docs';
import { PLATFORMS, STATUS_LABEL } from '@/lib/mock';

export const metadata = pageMeta('/docs/testers');

const a = 'text-primary hover:underline';

export default function Testers() {
  return (
    <>
      <DocTitle title="Tester agents">The tester is the agent that plays the caller. It calls your target, works through the test cases out loud and marks each one, so VATS can score the call case by case.</DocTitle>

      <H2>A character, not a situation</H2>
      <P>A tester is a character you reuse across many suites: who the caller is, how they sound and how they act. The situation (order numbers, the problem, what the caller wants) is not part of the tester. It comes from each test case, at call time.</P>
      <P>So one “impatient customer” can test refunds, bookings and complaints. Write the facts of each scenario in the <strong>suite</strong>, not in the tester.</P>

      <H2>Create a tester</H2>
      <P><strong>Agents</strong> → <strong>New tester</strong>. Pick the platform connection it should live on, then fill in the character.</P>
      <Table head={['Field', 'What goes in it']} rows={[
        ['Name', 'How you find it in lists, e.g. “Impatient customer”.'],
        ['Persona', 'Who they are: name, age, background, personality. No situation or order details.'],
        ['Tonality', 'How they sound: tone, emotion, pace, vocabulary, formality.'],
        ['Behaviour', 'How they act: when they interrupt, how hard they push back, how patient they are, what they never do.'],
        ['Patience', '1 (very low) to 5 (very high). Added to the system prompt as a behaviour hint.'],
        ['Voice', 'Picked from your platform account’s live list (with samples where the platform gives them). The tester’s voice pipeline runs on the platform, not in VATS.'],
        ['Model', 'The LLM the tester runs on, from the list the platform accepts.'],
        ['First line (optional)', <>A generic opener, e.g. “Hi, I need some help.” Leave it empty and the target greets first.</>],
      ]} />

      <H2>Let AI draft it</H2>
      <P>Describe the caller in a sentence or two, for example “A busy small-business owner in her 40s. Clipped and impatient, polite until stonewalled, asks for a manager after two loops.”, and press <strong>Draft tester</strong>. VATS fills in persona, tonality, behaviour, voice and model. Change anything before saving. On an existing tester the same box is <strong>Rewrite with AI</strong>.</P>
      <P>Drafting uses your judge model and your key (see <Link href="/docs/models" className={a}>LLM and STT providers</Link>). Suites and scoring sheets can be drafted the same way, from their editors (<strong>Draft cases</strong>, <strong>Draft sheet</strong>).</P>

      <H2>It lives on your platform account</H2>
      <P>When you save, VATS creates the tester on your platform account (for example on Vapi), with two tools wired up: <C>start_case(case_id)</C> and <C>end_case(case_id)</C>. They post to <C>PUBLIC_URL/api/markers</C> and are set to say nothing when called, so the target hears nothing. The agent stays yours: you can see it and use it in your platform’s dashboard. Edits you make in VATS update it there.</P>
      <Note>Vapi only accepts https tool URLs, so <C>PUBLIC_URL</C> must be https. See <Link href="/docs/install#platforms-that-need-a-public-url" className={a}>Installation</Link>.</Note>

      <H2>Import an existing agent as a tester</H2>
      <P>Already have a caller agent on your platform? <strong>Agents</strong> → <strong>Import agents</strong>, choose <strong>Tester</strong> under <em>Import as</em>, and pick it. Your agent stays as it is on the platform. For each run VATS adds the test cases (the briefing) to its prompt and the marker tools, for that call only.</P>

      <H2>What the tester is told at run time</H2>
      <UL items={[
        'Every case of the suite in one call, or, with one call per case, only the case for that call. One run is one call.',
        'Never to say it is a test. An agent that knows it is being tested behaves differently, and prompt-injection cases would test nothing.',
        'To wait for the target’s greeting when the target speaks first, and answer it instead of talking over it.',
        'To keep the call open until every case is covered, and to leave agreeing or confirming for last, because many agents hang up once the caller agrees.',
        <>To call <C>start_case</C> before each case and <C>end_case</C> after it.</>,
      ]} />
      <H2>How the tester takes turns</H2>
      <UL items={[
        'On Vapi, the tester uses smart endpointing: it judges whether the other side’s sentence sounds finished, as a person would, instead of taking any short pause as its turn. Without it, an impatient tester kept cutting into an agent’s pauses mid-answer.',
        <>On Vapi, the case markers are non-blocking: the tester sends <C>start_case</C> / <C>end_case</C> and keeps talking, instead of waiting for VATS’s reply (which added half a second or more of silence at every case change).</>,
        'These are set for each call only; the tester stored on your platform account is not changed.',
      ]} />
      <P>Each run also chooses how much the tester knows about the target:</P>
      <Table head={['Option', 'The tester gets']} rows={[
        ['Nothing', 'Only the test cases.'],
        ['Opening line and role (default)', 'The target’s name and its opening line, so it waits for the greeting and plays the person the target expects.'],
        ['Full configuration', 'Also the target’s own instructions. This weakens policy and prompt-leak cases.'],
      ]} />
      <P>The full briefing text and how cases are marked are in <Link href="/docs/runs#the-briefing" className={a}>Run lifecycle</Link>.</P>

      <H2>Talk to it first</H2>
      <P>Every agent page has <strong>Talk to this agent</strong>. Your browser joins as the caller, so you can hear the tester (or any target) before a run. See <Link href="/docs/runs#talk-to-an-agent" className={a}>Talk to an agent</Link>.</P>

      <H2>Platforms that can host testers</H2>
      <Table head={['Platform', 'Status', 'Note']} rows={PLATFORMS.filter((p) => p.tester).map((p) => [p.label, STATUS_LABEL[p.status], p.statusNote])} />
      <P>Custom WebSocket agents and LiveKit Agents can be targets only. Details per platform: <Link href="/docs/platforms" className={a}>Voice platforms</Link>.</P>
    </>
  );
}
