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
    // Pad only real gaps. Under 40 ms is timing jitter: padding it inserts a few ms of silence mid-word, heard as crackle.
    if (atSample !== undefined && atSample - this.length > RATE * 0.04) { writeSync(this.fd, Buffer.alloc((atSample - this.length) * 2)); this.length = atSample; }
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


/* Phone line: G.711 mu-law at 8 kHz, the telephone format. The rest of the engine stays at 16 kHz. */

/** G.711 mu-law byte to a 16-bit sample. */
export const MULAW = Int16Array.from({ length: 256 }, (_, b) => {
  const u = ~b & 0xff, t = (((u & 0x0f) << 3) + 0x84) << ((u & 0x70) >> 4);
  return u & 0x80 ? 0x84 - t : t - 0x84;
});
/** A 16-bit sample to a G.711 mu-law byte. */
export function toMulaw(sample: number) {
  const sign = sample < 0 ? 0x80 : 0;
  const s = Math.min(32635, Math.abs(sample)) + 0x84;
  let e = 7;
  while (e > 0 && !(s & (0x4000 >> (7 - e)))) e--;
  return ~(sign | (e << 4) | ((s >> (e + 3)) & 0x0f)) & 0xff;
}

/**
 * One direction-pair of a phone line, with its filter state kept across frames (create one per session).
 * toPhone: 16 kHz PCM → low-pass at 3.4 kHz → 8 kHz → mu-law bytes. fromPhone: mu-law bytes → PCM → 16 kHz.
 */
export function phoneLine() {
  // Two cascaded biquad low-passes (Butterworth, 3.4 kHz at 16 kHz): nothing above the phone band folds back on downsampling.
  const w = (2 * Math.PI * 3400) / RATE, al = Math.sin(w) / (2 * Math.SQRT1_2), c = Math.cos(w), a0 = 1 + al;
  const [b0, b1, b2, a1, a2] = [(1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0];
  const st = [[0, 0, 0, 0], [0, 0, 0, 0]];
  const lp = (x: number) => { for (const s of st) { const y = b0 * x + b1 * s[0] + b2 * s[1] - a1 * s[2] - a2 * s[3]; s[1] = s[0]; s[0] = x; s[3] = s[2]; s[2] = y; x = y; } return x; };
  let last = 0; // previous 8 kHz sample, so upsampling stays continuous across messages
  return {
    toPhone(frame: Int16Array): Buffer {
      const out = Buffer.alloc(frame.length >> 1);
      for (let i = 0; i < frame.length; i++) { const y = lp(frame[i]); if (i & 1) out[i >> 1] = toMulaw(Math.round(y)); }
      return out;
    },
    fromPhone(bytes: Uint8Array): Int16Array {
      const out = new Int16Array(bytes.length * 2);
      for (let i = 0; i < bytes.length; i++) { const v = MULAW[bytes[i]]; out[2 * i] = (last + v) >> 1; out[2 * i + 1] = v; last = v; }
      return out;
    },
  };
}
