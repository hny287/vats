import { FRAME, RATE } from './audio';

const FRAME_MS = (FRAME / RATE) * 1000; // 20 ms
const SILENCE = new Int16Array(FRAME);

/**
 * Plays one side's audio to the other at real-time speed, like a phone line: one 20 ms frame per 20 ms, silence when
 * nothing is queued (speech-to-text expects a continuous stream). Platforms often send speech faster than real time; the
 * queue absorbs that, up to `maxMs` (older audio beyond that is dropped). `flush()` drops what is still queued, for
 * when the listener starts talking over stale audio. Drive it with `tick(now)`; `start()` does that on a timer.
 *
 * Each talk spurt starts only once `cushionMs` is queued, so audio arriving a little late doesn't break a word with a
 * frame of silence (what a jitter buffer does, at a fraction of its delay). `send` gets each frame's scheduled time on an
 * even 20 ms grid, for recording without timer jitter.
 */
export function pacer(o: { send: (frame: Int16Array, at: number) => void; maxMs?: number; cushionMs?: number }) {
  const queue: Int16Array[] = [];
  const max = Math.round((o.maxMs ?? 2000) / FRAME_MS);
  const cushion = Math.max(1, Math.round((o.cushionMs ?? 40) / FRAME_MS));
  let next: number | null = null, timer: ReturnType<typeof setInterval> | null = null, playing = false, waitingSince: number | null = null;
  const self = {
    push(frame: Int16Array) { queue.push(frame); if (queue.length > max) queue.splice(0, queue.length - max); },
    flush() { queue.length = 0; },
    get backlogMs() { return queue.length * FRAME_MS; },
    /** Sends every frame that is due by `now` (ms). Far behind (the process was busy): resync instead of bursting. */
    tick(now: number) {
      if (next === null || now - next > 200) next = now;
      while (now >= next) {
        // Silent: start playing when the cushion is full, or when the first frame has waited as long as the cushion.
        if (!playing && queue.length) { waitingSince ??= next; if (queue.length >= cushion || next - waitingSince >= cushion * FRAME_MS) { playing = true; waitingSince = null; } }
        const f = playing ? queue.shift() : undefined;
        if (!f) playing = false;
        o.send(f ?? SILENCE, next);
        next += FRAME_MS;
      }
    },
    start() { timer ??= setInterval(() => self.tick(performance.now()), 5); },
    stop() { if (timer) clearInterval(timer); timer = null; },
  };
  return self;
}
