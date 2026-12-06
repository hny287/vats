import { wsSession } from './ws-session';
import type { PlatformAdapter } from './types';

/**
 * Our own contract (v1), for in-house agents and the local test agents:
 *   → {"type":"start","run_id","role","briefing","sample_rate":16000,"markers":{"url","token"}}
 *   ⇄ binary PCM16 mono 16 kHz
 *   ← {"type":"transcript","speaker":"agent","text","at_ms"}   (optional)
 *   ⇄ {"type":"end","reason"}
 * The agent's remote id is its WebSocket URL; an optional bearer token is the connection's `token`.
 */
export const custom: PlatformAdapter = {
  id: 'custom',
  label: 'Custom WebSocket',
  canHostTester: true,
  async test(creds) {
    if (!creds.url) return { ok: true, detail: 'Custom agents are tested when a run opens their WebSocket.' };
    try {
      const s = await wsSession({ url: creds.url, headers: creds.token ? { authorization: `Bearer ${creds.token}` } : undefined });
      await s.close();
      return { ok: true, detail: 'WebSocket opened and closed.' };
    } catch (e) { return { ok: false, detail: (e as Error).message }; }
  },
  async listAgents() { return []; },
  async getAgent(_c, remoteId) { return { remoteId, name: remoteId, config: { url: remoteId } }; },
  async openSession(creds, i) {
    return wsSession({
      url: i.agent.remoteId,
      headers: creds.token ? { authorization: `Bearer ${creds.token}` } : undefined,
      hello: { type: 'start', run_id: i.runId, role: i.role, briefing: i.briefing ?? null, sample_rate: 16000, markers: i.markers ?? null },
    });
  },
};
