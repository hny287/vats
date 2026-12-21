import path from 'node:path';
import { RATE, rms } from './audio';

export type SpeechEvent = { kind: 'speech_start' | 'speech_stop'; atMs: number };
/** One detector per track. Feed 16 kHz PCM16 with the room-clock time of its first sample. */
export interface Vad { push(frame: Int16Array, atMs: number): Promise<SpeechEvent[]>; flush(atMs: number): SpeechEvent[] }
export type VadOptions = { minSpeechMs?: number; minSilenceMs?: number; threshold?: number };
export interface VadAdapter { id: string; create(o?: VadOptions): Promise<Vad> }

/** Turns per-window speech probabilities into start/stop events with hangover. */
class Gate {
  private speaking = false;
  private run = 0;
  private startAt = 0;
  constructor(private minSpeech: number, private minSilence: number) {}
  step(isSpeech: boolean, atMs: number, windowMs: number): SpeechEvent[] {
    if (isSpeech === this.speaking) { this.run = 0; return []; }
    if (this.run === 0) this.startAt = atMs;
    this.run += windowMs;
    if (this.run < (this.speaking ? this.minSilence : this.minSpeech)) return [];
    this.speaking = isSpeech;
    this.run = 0;
    return [{ kind: isSpeech ? 'speech_start' : 'speech_stop', atMs: this.startAt }];
  }
  flush(atMs: number): SpeechEvent[] {
    if (!this.speaking) return [];
    this.speaking = false;
    return [{ kind: 'speech_stop', atMs }];
  }
}

export const energyVad: VadAdapter = {
  id: 'energy',
  async create(o = {}) {
    const g = new Gate(o.minSpeechMs ?? 120, o.minSilenceMs ?? 350);
    const threshold = o.threshold ?? 500;
    return {
      push: async (frame, atMs) => g.step(rms(frame) > threshold, atMs, (frame.length / RATE) * 1000),
      flush: (atMs) => g.flush(atMs),
    };
  },
};

const MODEL = path.join(process.cwd(), 'models', 'silero_vad.onnx');
const WINDOW = 512; // Silero v5 at 16 kHz takes 512-sample windows (32 ms)…
const CONTEXT = 64; // …each preceded by the last 64 samples of the previous one

/**
 * One session for every track (each passes its own state in), on one thread without spinning. The default is a pool of
 * busy-waiting threads per session: nearly 3 cores for one call, which starved the worker when calls ran side by side.
 */
let shared: Promise<import('onnxruntime-node').InferenceSession> | undefined;
const sileroSession = () => (shared ??= import('onnxruntime-node')
  .then((ort) => ort.InferenceSession.create(MODEL, { intraOpNumThreads: 1, interOpNumThreads: 1, executionMode: 'sequential', extra: { session: { intra_op: { allow_spinning: '0' } } } }))
  .catch((e) => { shared = undefined; throw e; }));

export const sileroVad: VadAdapter = {
  id: 'silero',
  async create(o = {}) {
    const ort = await import('onnxruntime-node');
    const session = await sileroSession();
    const g = new Gate(o.minSpeechMs ?? 120, o.minSilenceMs ?? 350);
    const threshold = o.threshold ?? 0.5;
    let state = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
    const sr = new ort.Tensor('int64', BigInt64Array.from([BigInt(RATE)]), []);
    let pending = new Int16Array(0), pendingAt = 0;
    let context = new Float32Array(CONTEXT);
    // ponytail: inference runs serially per track; fine for two tracks per run, batch windows if CPU becomes the limit.
    let queue = Promise.resolve<SpeechEvent[]>([]);
    const run = async (frame: Int16Array, atMs: number) => {
      if (!pending.length) pendingAt = atMs;
      const joined = new Int16Array(pending.length + frame.length);
      joined.set(pending); joined.set(frame, pending.length);
      const out: SpeechEvent[] = [];
      let i = 0;
      for (; i + WINDOW <= joined.length; i += WINDOW) {
        const input = new Float32Array(CONTEXT + WINDOW);
        input.set(context);
        for (let j = 0; j < WINDOW; j++) input[CONTEXT + j] = joined[i + j] / 32768;
        context = input.slice(WINDOW);
        const r = await session.run({ input: new ort.Tensor('float32', input, [1, CONTEXT + WINDOW]), state, sr });
        state = r.stateN as typeof state;
        const p = (r.output.data as Float32Array)[0];
        out.push(...g.step(p > threshold, pendingAt + (i / RATE) * 1000, (WINDOW / RATE) * 1000));
      }
      pendingAt += (i / RATE) * 1000;
      pending = joined.slice(i);
      return out;
    };
    return {
      push: (frame, atMs) => (queue = queue.then(() => run(frame, atMs))),
      flush: (atMs) => g.flush(atMs),
    };
  },
};

export const VADS: Record<string, VadAdapter> = { silero: sileroVad, energy: energyVad };
export const vadFor = (id?: string) => VADS[id ?? 'silero'] ?? sileroVad;
