// Self-check: streamed WAV stays aligned, is readable mid-recording, and the stereo mix interleaves both sides.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MULAW, WavWriter, phoneLine, readWav, rms, stereo, toMulaw } from '../lib/engine/audio';
const dir = mkdtempSync(path.join(tmpdir(), 'vats-'));
const w = new WavWriter(path.join(dir, 'a.wav'));
w.push(new Int16Array(320).fill(7), 0);
w.push(new Int16Array(320).fill(9), 16000 * 6);          // 6 s gap padded with silence → header refreshed
const mid = readWav(path.join(dir, 'a.wav')).samples;     // readable before close
assert.ok(mid.length >= 16000 * 6);
w.close();
const a = readWav(path.join(dir, 'a.wav')).samples;
assert.equal(a.length, 16000 * 6 + 320);
assert.equal(a[0], 7); assert.equal(a[400], 0); assert.equal(a[16000 * 6], 9);
assert.deepEqual([...stereo(new Int16Array([1, 2]), new Int16Array([5]))], [1, 5, 2, 0]);

// G.711 mu-law: reference values, and a round trip within the codec's step size.
assert.equal(toMulaw(0), 0xff); assert.equal(MULAW[0xff], 0); assert.equal(MULAW[0x80], 32124); assert.equal(MULAW[0x00], -32124);
for (const v of [-32000, -9000, -1000, -100, -5, 5, 100, 1000, 9000, 32000]) assert.ok(Math.abs(MULAW[toMulaw(v)] - v) <= Math.abs(v) / 16 + 8, `mu-law round trip of ${v}`);

// Phone line: 20 ms in, 160 bytes out, 20 ms back; speech-band tones pass, tones above 4 kHz are cut.
const tone = (hz: number) => Int16Array.from({ length: 16000 }, (_, i) => Math.round(8000 * Math.sin((2 * Math.PI * hz * i) / 16000)));
const through = (x: Int16Array) => { const up = phoneLine(), down = phoneLine(), out: number[] = []; for (let i = 0; i < x.length; i += 320) { const b = up.toPhone(x.subarray(i, i + 320)); assert.equal(b.length, 160); out.push(...down.fromPhone(b)); } return Int16Array.from(out); };
const keep = (hz: number) => rms(through(tone(hz)).subarray(1600)) / rms(tone(hz).subarray(1600));
assert.ok(keep(1000) > 0.85 && keep(1000) < 1.1, `1 kHz passes (${keep(1000).toFixed(2)})`);
assert.ok(keep(6000) < 0.1, `6 kHz is cut (${keep(6000).toFixed(2)})`);
// Recording: jitter under 40 ms is not padded (it would be a click mid-word); a real gap is.
{
  const w2 = new WavWriter(path.join(dir, 'b.wav'));
  w2.push(new Int16Array(320).fill(3), 0); w2.push(new Int16Array(320).fill(4), 330); w2.push(new Int16Array(320).fill(5), 16000);
  w2.close();
  const b = readWav(path.join(dir, 'b.wav')).samples;
  assert.equal(b[320], 4, 'a frame 10 samples late is appended without a gap');
  assert.equal(b[700], 0, 'a 1 s gap is still padded'); assert.equal(b[16000], 5);
}
console.log('audio check ok');
