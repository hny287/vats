import { siAnthropic, siBackblaze, siCaddy, siClaude, siCloudflare, siDeepgram, siDocker, siElevenlabs, siGithub, siGithubactions, siLivekit, siMinio, siNextdotjs, siOllama, siOpenrouter, siPipecat, siPostgresql, siVllm, type SimpleIcon } from 'simple-icons';
import { cn } from '@/lib/utils';

/**
 * Logos of the services VATS works with. Marks come from simple-icons (CC0); a service it doesn't carry is shown as
 * its name only, never a made-up mark. Monochrome by default, brand colour on hover.
 */
export type Brand = { name: string; icon?: SimpleIcon; note?: string };

export const BRANDS = {
  voice: [
    // Same status as the connector list (lib/mock.ts): available, beta, in development, coming soon.
    { name: 'Vapi' }, { name: 'Your own WebSocket' }, { name: 'Bolna', note: 'beta' }, { name: 'ElevenLabs Agents', icon: siElevenlabs, note: 'in development' }, { name: 'Retell', note: 'in development' },
    { name: 'Telnyx', note: 'in development' }, { name: 'LiveKit Agents', icon: siLivekit, note: 'in development' }, { name: 'Pipecat', icon: siPipecat, note: 'coming soon' }, { name: 'Twilio', note: 'coming soon' },
  ],
  models: [
    { name: 'Anthropic', icon: siAnthropic }, { name: 'Claude', icon: siClaude }, { name: 'OpenAI' }, { name: 'Azure OpenAI' }, { name: 'OpenRouter', icon: siOpenrouter },
    { name: 'Groq' }, { name: 'Ollama', icon: siOllama }, { name: 'vLLM', icon: siVllm },
  ],
  speech: [
    { name: 'Deepgram', icon: siDeepgram }, { name: 'ElevenLabs', icon: siElevenlabs }, { name: 'AssemblyAI' }, { name: 'Gladia' }, { name: 'Rev.ai' }, { name: 'OpenAI Whisper' }, { name: 'Groq' }, { name: 'fal' },
  ],
  stack: [
    { name: 'Docker', icon: siDocker }, { name: 'PostgreSQL', icon: siPostgresql }, { name: 'LiveKit', icon: siLivekit }, { name: 'Caddy', icon: siCaddy }, { name: 'Next.js', icon: siNextdotjs },
    { name: 'Cloudflare R2', icon: siCloudflare }, { name: 'MinIO', icon: siMinio }, { name: 'Backblaze B2', icon: siBackblaze }, { name: 'Slack' }, { name: 'GitHub Actions', icon: siGithubactions },
  ],
} satisfies Record<string, Brand[]>;

export function Mark({ icon, className }: { icon: SimpleIcon; className?: string }) {
  return <svg role="img" viewBox="0 0 24 24" className={cn('size-6 shrink-0 fill-current', className)} aria-hidden><path d={icon.path} /></svg>;
}

export function LogoTile({ b }: { b: Brand }) {
  return (
    <span className="group/logo inline-flex h-14 shrink-0 items-center gap-3 rounded-[10px] border bg-background px-5 text-muted-foreground transition-colors hover:text-foreground"
      style={b.icon ? ({ ['--brand' as string]: `#${b.icon.hex}` } as React.CSSProperties) : undefined}>
      {b.icon && <Mark icon={b.icon} className="transition-colors group-hover/logo:text-[var(--brand)] dark:group-hover/logo:text-foreground" />}
      <span className="whitespace-nowrap text-base font-medium">{b.name}</span>
      {b.note && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{b.note}</span>}
    </span>
  );
}

export { siGithub };
