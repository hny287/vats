import { bolna } from './bolna';
import { elevenlabs } from './elevenlabs';
import { livekit } from './livekit';
import { retell } from './retell';
import { telnyx } from './telnyx';
import { custom } from './custom';
import { vapi } from './vapi';
import type { PlatformAdapter } from './types';

/** The platform registry. Adding a platform = one adapter file + one line here. */
export const PLATFORM_ADAPTERS: Record<string, PlatformAdapter> = { vapi, bolna, elevenlabs, telnyx, retell, livekit, custom };

export function platformAdapter(id: string): PlatformAdapter {
  const a = PLATFORM_ADAPTERS[id];
  if (!a) throw new Error(`No connector for platform "${id}" yet.`);
  return a;
}
export type { PlatformAdapter, Session } from './types';
