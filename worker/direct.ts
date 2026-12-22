import { pacer } from '@/lib/engine/pacer';
import { rms } from '@/lib/engine/audio';
import type { Session } from '@/lib/adapters/platform/types';
import { publishCopy } from './room';

type Side = 'tester' | 'target';
/**
 * The direct path between the two agents: each side's audio goes straight to the other through VATS, paced to real
 * time (no room hop: measured ~45–160 ms each way, plus Opus compression). `heard` gets every frame as it is handed to
 * the other agent, on the call clock, for recording and measurement. A copy of each side goes into the room for Listen
 * live. Sessions are attached as they open (target first); audio waits in the pacer until its listener is there.
 */
export function directLink(roomName: string, t0: number, heard: (side: Side, frame: Int16Array, atMs: number) => void) {
  const sessions: Partial<Record<Side, Session>> = {};
  const copies: Partial<Record<Side, { push(f: Int16Array): void; close(): Promise<void> }>> = {};
  const other = (s: Side): Side => (s === 'tester' ? 'target' : 'tester');
  const from: Record<Side, ReturnType<typeof pacer>> = {} as never;
  const perfAtT0 = performance.now() - (Date.now() - t0); // the call's start on the pacer's clock
  for (const side of ['tester', 'target'] as const) {
    // Recorded at the frame's scheduled time (an even 20 ms grid on the call clock), not when the timer fired.
    from[side] = pacer({ maxMs: 4000, send: (f, at) => { sessions[other(side)]?.send(f); copies[side]?.push(f); heard(side, f, at - perfAtT0); } });
  }
  // Someone starting to talk over audio that is still queued from the other side: that audio is stale, drop it.
  // ponytail: an energy threshold, not the VAD; good enough to catch a barge-in over a backlog.
  const loud: Record<Side, number> = { tester: 0, target: 0 };
  return {
    async attach(side: Side, s: Session) {
      sessions[side] = s;
      copies[side] = await publishCopy(roomName, side).catch(() => undefined); // listening is optional; the call isn't
      s.onAudio((f) => {
        from[side].push(f);
        loud[side] = rms(f) > 1000 ? loud[side] + 1 : 0;
        if (loud[side] >= 3 && from[other(side)].backlogMs > 200) from[other(side)].flush();
      });
      // A side's audio starts flowing once its listener has joined.
      if (sessions[other(side)]) { from.tester.start(); from.target.start(); }
    },
    async close() {
      from.tester.stop(); from.target.stop();
      for (const c of Object.values(copies)) await c?.close().catch(() => {});
    },
  };
}
