import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/models');

export default function Models() {
  return (
    <>
      <DocTitle title="LLM and STT providers">VATS uses an LLM to judge, to split transcripts into cases and to write run summaries, and optionally a speech-to-text provider to transcribe recordings. Add them on the Scorer models page; keys are encrypted at rest.</DocTitle>

      <H2>LLMs (judge, splitter and summary)</H2>
      <Table head={['Provider', 'Model field', 'Other fields']} rows={[
        ['Anthropic', 'Model id, e.g. a Claude model', 'API key; base URL optional'],
        ['OpenAI', 'Model id', 'API key; base URL optional'],
        ['Azure OpenAI', <strong key="a">Your deployment name</strong>, <>API key and endpoint. VATS appends <C>/openai</C> and uses API version <C>2024-10-21</C>.</>],
        ['Anything OpenAI-compatible', 'Model id as the server expects it', <>Base URL (required) and key. Use this for Groq, Ollama, vLLM, LM Studio, OpenRouter and similar.</>],
      ]} />
      <Note>Other provider names in the list only work when you give them an OpenAI-compatible base URL; otherwise VATS reports “needs a base URL”.</Note>
      <H2 id="which-llm">Which LLM is used</H2>
      <UL items={[
        'The model chosen on the scoring sheet, if it is enabled and has credentials.',
        'Otherwise the enabled LLM with the highest priority.',
        'With none configured, judged criteria, the AI splitter and the run summary are skipped; measured criteria still score.',
        'Judge and summary tokens are priced at your rates (Settings → Cost) or the built-in list prices, and added to the run’s cost.',
      ]} />

      <H2>Speech to text</H2>
      <P>Used only when a scoring sheet’s transcript source is “our STT”. Each side’s recording is transcribed on its own, so no diarisation is needed.</P>
      <Table head={['Provider', 'Default model']} rows={[
        ['Deepgram', <C key="1">nova-3</C>], ['AssemblyAI', <C key="2">best</C>], ['ElevenLabs', <C key="3">scribe_v1</C>], ['Groq', <C key="4">whisper-large-v3-turbo</C>],
        ['Gladia', <C key="5">default</C>], ['Rev.ai', <C key="6">machine</C>], ['fal', <C key="7">whisper</C>], ['Azure OpenAI', <><C key="8">whisper</C> deployment</>],
        ['OpenAI, or any OpenAI-compatible server', <C key="9">gpt-4o-transcribe</C>],
      ]} />
      <P>Self-hosted Whisper servers (faster-whisper, whisper.cpp) work through the OpenAI-compatible entry with their base URL; the API key may be empty.</P>
      <Note>The Docker image field and “Start container” button on the models page don’t start anything yet. Run the container yourself and point the base URL at it.</Note>
    </>
  );
}
