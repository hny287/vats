import { closeSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';

/** The engine's one audio format: PCM16 mono at 16 kHz, moved in 20 ms frames (320 samples). */
export const RATE = 16000;
export const FRAME = 320;

export function resample(input: Int16Array, from: number, to = RATE): Int16Array {
  if (from === to) return input;
  const out = new Int16Array(Math.floor((input.length * to) / from));
  const step = from / to;
  for (let i = 0; i < out.length; i++) {
    const x = i * step, i0 = Math.floor(x), f = x - i0;
    const a = input[i0] ?? 0, b = input[i0 + 1] ?? a;
    out[i] = Math.round(a + (b - a) * f);
  }
  return out;
}

export function readWav(path: string): { rate: number; samples: Int16Array } {
  const buf = readFileSync(path);
  let off = 12, rate = RATE, channels = 1, data: Buffer | null = null;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') { channels = buf.readUInt16LE(off + 10); rate = buf.readUInt32LE(off + 12); }
    if (id === 'data') data = buf.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size % 2);
  }
  if (!data) throw new Error(`${path}: no data chunk`);
  const all = new Int16Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length));
  if (channels === 1) return { rate, samples: all };
  const mono = new Int16Array(all.length / channels);
  for (let i = 0; i < mono.length; i++) mono[i] = all[i * channels];
  return { rate, samples: mono };
}

function wavHeader(dataBytes: number, rate = RATE, channels = 1): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + dataBytes, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2 * channels, 28); h.writeUInt16LE(2 * channels, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(dataBytes, 40);
  return h;
}
export function wavBytes(samples: Int16Array, rate = RATE, channels = 1): Buffer {
  return Buffer.concat([wavHeader(samples.byteLength, rate, channels), Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)]);
}

/** Two aligned mono tracks as one stereo file: left = a, right = b. The shorter one is padded with silence. */
export function stereo(a: Int16Array, b: Int16Array): Int16Array {
  const n = Math.max(a.length, b.length), out = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) { out[2 * i] = a[i] ?? 0; out[2 * i + 1] = b[i] ?? 0; }
  return out;
}

/**
 * A mono WAV written to disk as frames arrive, so a crash or restart keeps everything up to that moment.
 * Pads with silence up to `atSample` to stay aligned with the room clock. The header is refreshed every
 * few seconds so even an unfinished file plays.
 */
export class WavWriter {
  private fd: number | null;
  private length = 0;
  private lastHeader = 0;
  constructor(private path: string) { this.fd = openSync(path, 'w'); writeSync(this.fd, wavHeader(0)); }
  push(frame: Int16Array, atSample?: number) {
    if (this.fd === null) return;
    if (atSample !== undefined && atSample > this.length) { writeSync(this.fd, Buffer.alloc((atSample - this.length) * 2)); this.length = atSample; }
    writeSync(this.fd, Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength)); this.length += frame.length;
    if (this.length - this.lastHeader >= RATE * 5) this.header();
  }
  private header() { if (this.fd !== null) { writeSync(this.fd, wavHeader(this.length * 2), 0, 44, 0); this.lastHeader = this.length; } }
  close() { if (this.fd === null) return; this.header(); closeSync(this.fd); this.fd = null; }
}
export const writeWav = (path: string, samples: Int16Array, rate = RATE, channels = 1) => writeFileSync(path, wavBytes(samples, rate, channels));

export function rms(frame: Int16Array) {
  let s = 0;
  for (const v of frame) s += v * v;
  return Math.sqrt(s / Math.max(1, frame.length));
}

export function* frames(samples: Int16Array, size = FRAME) {
  for (let i = 0; i < samples.length; i += size) {
    const f = new Int16Array(size);
    f.set(samples.subarray(i, i + size));
    yield f;
  }
}

