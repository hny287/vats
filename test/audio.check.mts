// Self-check: streamed WAV stays aligned, is readable mid-recording, and the stereo mix interleaves both sides.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { WavWriter, readWav, stereo } from '../lib/engine/audio';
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
console.log('audio check ok');
