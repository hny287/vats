import { RATE } from '@/lib/engine/audio';
import type { Seg, Side, Turn } from './measure';

const db = (x: number) => (x > 0 ? Math.round(20 * Math.log10(x / 32768) * 10) / 10 : -96);
const FILLERS = /\b(um+|uh+|erm|you know|i mean|sort of|kind of)\b/gi;

/** Audio quality and speech figures for one side, from its recording and its speech segments. */
export function sideReport(side: Side, samples: Int16Array, segs: Seg[], ts: Turn[]) {
  const mine = segs.filter((s) => s.side === side);
  const inSpeech = (ms: number) => mine.some((s) => ms >= s.start && ms < s.end);
  const frame = RATE / 50; // 20 ms
  let peak = 0, clipped = 0, speechSq = 0, speechN = 0;
  const quiet: number[] = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let sq = 0;
    for (let j = i; j < i + frame; j++) { const v = Math.abs(samples[j]); if (v > peak) peak = v; if (v >= 32700) clipped++; sq += samples[j] * samples[j]; }
    const r = Math.sqrt(sq / frame);
    if (inSpeech((i / RATE) * 1000)) { speechSq += sq; speechN += frame; } else quiet.push(r);
  }
  quiet.sort((a, b) => a - b);
  const noise = quiet.length ? quiet[Math.floor(quiet.length * 0.1)] : 0;
  const speechRms = speechN ? Math.sqrt(speechSq / speechN) : 0;
  const turns = ts.filter((t) => t.side === side);
  const words = turns.reduce((a, t) => a + (t.text ? t.text.split(/\s+/).filter(Boolean).length : 0), 0);
  const speakingMs = mine.reduce((a, s) => a + (s.end - s.start), 0);
  return {
    peakDb: db(peak), speechDb: db(speechRms), noiseDb: db(noise || 1), snrDb: noise ? Math.round((db(speechRms) - db(noise)) * 10) / 10 : null,
    clippingPct: speechN ? Math.round((clipped / speechN) * 10000) / 100 : 0,
    speakingSec: Math.round(speakingMs / 100) / 10, turns: turns.length, words,
    wpm: speakingMs > 0 && words ? Math.round(words / (speakingMs / 60000)) : null,
    avgTurnSec: turns.length ? Math.round((turns.reduce((a, t) => a + (t.end - t.start), 0) / turns.length / 1000) * 10) / 10 : null,
    longestTurnSec: turns.length ? Math.round((Math.max(...turns.map((t) => t.end - t.start)) / 1000) * 10) / 10 : null,
    fillers: turns.reduce((a, t) => a + (t.text.match(FILLERS)?.length ?? 0), 0),
    talkOvers: turns.filter((t) => t.interrupted).length,
  };
}
export type SideReport = ReturnType<typeof sideReport>;
