/** Turns, case segments and measured metrics, all from per-track speech events on the room clock. */
export type Side = 'tester' | 'target';
export type Seg = { side: Side; start: number; end: number };
export type Turn = Seg & { n: number; latency: number | null; text: string; caseKey: string | null; interrupted: boolean };
export type CaseSeg = { key: string; start: number; end: number; boundary: 'marker' | 'inferred' };

/** Speech segments from start/stop events. */
export function segments(events: { side: Side; kind: string; at: number }[], endAt: number): Seg[] {
  const open: Partial<Record<Side, number>> = {};
  const out: Seg[] = [];
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    if (e.kind === 'speech_start') open[e.side] ??= e.at;
    if (e.kind === 'speech_stop' && open[e.side] !== undefined) { out.push({ side: e.side, start: open[e.side]!, end: e.at }); delete open[e.side]; }
  }
  for (const side of Object.keys(open) as Side[]) out.push({ side, start: open[side]!, end: endAt });
  return out.sort((a, b) => a.start - b.start);
}

/** A turn is a run of one side's speech that the other side does not break into; short pauses inside it are merged. */
export function turns(segs: Seg[], mergeGapMs = 900): Turn[] {
  const out: Turn[] = [];
  for (const s of segs) {
    const last = out[out.length - 1];
    const otherSince = last && segs.some((o) => o.side !== s.side && o.start > last.end && o.start < s.start);
    if (last && last.side === s.side && s.start - last.end <= mergeGapMs && !otherSince) { last.end = Math.max(last.end, s.end); continue; }
    out.push({ ...s, n: out.length + 1, latency: null, text: '', caseKey: null, interrupted: false });
  }
  for (let i = 1; i < out.length; i++) {
    // Only a turn that follows the other side is a response. A second turn of the same side is the speaker going on
    // after a pause: no latency (the pause counts as a mid-turn silence instead).
    const prev = out[i - 1];
    if (prev.side === out[i].side) continue;
    const gap = out[i].start - prev.end;
    if (gap >= 0) out[i].latency = Math.round(gap);
    else out[i].interrupted = true;
  }
  return out;
}

export function attachText(ts: Turn[], lines: { side: Side; text: string; at: number }[]) {
  for (const l of lines) {
    const own = ts.filter((t) => t.side === l.side);
    const hit = own.find((t) => l.at >= t.start - 1500 && l.at <= t.end) ?? own.reduce<Turn | undefined>((best, t) => (!best || Math.abs(t.start - l.at) < Math.abs(best.start - l.at) ? t : best), undefined);
    if (hit) hit.text = hit.text ? `${hit.text} ${l.text}` : l.text;
  }
}

/**
 * Case boundaries from start_case / end_case markers.
 * A tester that sends markers and skips a case never reached it (the call ended first): that case gets no segment.
 * Only when there are no markers at all are cases guessed, by splitting the tester turns evenly (fallback D6).
 */
export function caseSegments(caseKeys: string[], markers: { kind: string; key: string; at: number }[], ts: Turn[], endAt: number, guessed?: { key: string; start: number; end: number }[] | null): CaseSeg[] {
  const out: CaseSeg[] = [];
  for (const key of caseKeys) {
    const s = markers.find((m) => m.kind === 'case_start' && m.key === key);
    if (!s) continue;
    const e = markers.find((m) => m.kind === 'case_end' && m.key === key && m.at >= s.at);
    const nextStart = markers.filter((m) => m.kind === 'case_start' && m.at > s.at).sort((a, b) => a.at - b.at)[0];
    out.push({ key, start: s.at, end: Math.max(s.at, e?.at ?? nextStart?.at ?? endAt), boundary: e ? 'marker' : 'inferred' });
  }
  const missing = caseKeys.filter((k) => !out.some((c) => c.key === k));
  if (missing.length && !markers.some((m) => m.kind === 'case_start') && guessed?.length) {
    // No markers at all: the AI splitter's boundaries (worker/splitter.ts).
    for (const g of guessed) if (caseKeys.includes(g.key)) out.push({ key: g.key, start: g.start, end: g.end, boundary: 'inferred' });
  } else if (missing.length && !markers.some((m) => m.kind === 'case_start')) {
    // Last resort (no markers, no usable AI split): split the tester's turns evenly.
    const covered = (t: Turn) => out.some((c) => t.start >= c.start && t.start < c.end);
    const free = ts.filter((t) => t.side === 'tester' && !covered(t));
    const per = Math.max(1, Math.ceil(free.length / missing.length));
    missing.forEach((key, i) => {
      const chunk = free.slice(i * per, (i + 1) * per);
      if (chunk.length) out.push({ key, start: chunk[0].start, end: free[(i + 1) * per]?.start ?? endAt, boundary: 'inferred' });
    });
  }
  out.sort((a, b) => a.start - b.start);
  for (const t of ts) t.caseKey = out.find((c) => t.start >= c.start - 200 && t.start < c.end)?.key ?? null;
  return out;
}

const pct = (xs: number[], p: number) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };

export function metrics(ts: Turn[], segs: Seg[], from: number, to: number, silenceMs = 3000) {
  const inT = ts.filter((t) => t.start >= from && t.start < to);
  const inS = segs.filter((s) => s.start >= from && s.start < to);
  const lat = inT.filter((t) => t.side === 'target' && t.latency !== null).map((t) => t.latency!);
  // Long silences are the target's: a quiet gap counts only when the target is the one who speaks next (it was slow to
  // answer, or paused mid-turn). Gaps before the tester speaks are our test caller thinking, not the agent under test.
  let silences = 0, longest = 0, slowAnswers = 0, pauses = 0, cursor: number | null = null, lastSide: Side | null = null;
  for (const s of inS) {
    if (cursor !== null && s.start - cursor > silenceMs && s.side === 'target') {
      silences++; longest = Math.max(longest, s.start - cursor);
      if (lastSide === 'target') pauses++; else slowAnswers++;
    }
    if (s.end >= (cursor ?? 0)) lastSide = s.side;
    cursor = Math.max(cursor ?? 0, s.end);
  }
  const overlaps = (a: Seg, b: Seg) => Math.min(a.end, b.end) - Math.max(a.start, b.start);
  const talkOver = inS.filter((s) => s.side === 'target' && inS.some((o) => o.side === 'tester' && o.start < s.start && overlaps(s, o) > 200));
  const bargeIns = inS.filter((s) => s.side === 'tester').map((s) => { const g = inS.find((o) => o.side === 'target' && o.start < s.start && o.end > s.start); return g ? g.end - s.start : null; }).filter((x): x is number => x !== null);
  const talk = (side: Side) => inS.filter((s) => s.side === side).reduce((a, s) => a + (s.end - s.start), 0);
  const tt = talk('tester'), tg = talk('target');
  const firstTarget = inS.find((s) => s.side === 'target');
  return {
    latency_p50: pct(lat, 50), latency_p90: pct(lat, 90), latency_max: lat.length ? Math.max(...lat) : null,
    silences_over_3s: silences, longest_silence: longest, silences_slow_answer: slowAnswers, silences_mid_turn: pauses, talk_over_count: talkOver.length,
    barge_in_yield: bargeIns.length ? Math.round(bargeIns.reduce((a, b) => a + b, 0) / bargeIns.length) : null,
    talk_ratio: tt + tg ? Math.round((tg / (tt + tg)) * 100) : null,
    turns: inT.length, target_turns: inT.filter((t) => t.side === 'target').length, duration_ms: Math.round(to - from),
    time_to_first_word: firstTarget ? Math.round(firstTarget.start - from) : null, latencies: lat,
  };
}
export type Metrics = ReturnType<typeof metrics>;

/**
 * How the two sides took turns, as facts the summary and the report can explain: pauses inside a side's own answer,
 * moments one side cut in on the other (talking over it, or dropping a short line into its mid-answer pause), and a
 * side restarting a sentence it had started before (usually after being cut off).
 */
export function turnTaking(ts: Turn[], pauseMs = 800) {
  const clip = (s: string) => s.slice(0, 60);
  const firstWords = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
  const pauses: { side: Side; at: number; ms: number }[] = [];
  const cutIns: { by: Side; over: Side; at: number; kind: 'over' | 'into-pause'; text: string }[] = [];
  const restarts: { side: Side; at: number; text: string }[] = [];
  for (let i = 1; i < ts.length; i++) {
    const t = ts[i], prev = ts[i - 1];
    if (prev.side === t.side && t.start - prev.end >= pauseMs) pauses.push({ side: t.side, at: prev.end, ms: Math.round(t.start - prev.end) });
    if (prev.side !== t.side && t.start < prev.end) cutIns.push({ by: t.side, over: prev.side, at: t.start, kind: 'over', text: clip(t.text) });
    // A short line dropped into the other side's pause, after which that side carries on: a cut-in, not an answer.
    const after = ts[i + 1];
    if (prev.side !== t.side && t.start >= prev.end && t.end - t.start <= 1500 && after?.side === prev.side && after.start >= t.end && after.start - prev.end <= 4000) {
      cutIns.push({ by: t.side, over: prev.side, at: t.start, kind: 'into-pause', text: clip(t.text) });
    }
    const said = (x: Turn) => !!x.text && x.text !== '(no transcript)';
    const before = said(t) ? [...ts.slice(0, i)].reverse().find((x) => x.side === t.side && said(x)) : undefined;
    const w = firstWords(t.text);
    if (before && w.split(' ').length >= 2 && w === firstWords(before.text) && t.start - before.end < 8000) restarts.push({ side: t.side, at: t.start, text: clip(t.text) });
  }
  const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[xs.length >> 1] : null);
  const per = (side: Side) => {
    const p = pauses.filter((x) => x.side === side);
    return { pauses: p.length, pauseMedianMs: med(p.map((x) => x.ms)), cutIns: cutIns.filter((c) => c.by === side).length, restarts: restarts.filter((r) => r.side === side).length };
  };
  return { tester: per('tester'), target: per('target'), pauses, cutIns, restarts };
}

/**
 * Dead air on the tester's turn, from the live speech events: when the target has finished speaking, the tester hasn't
 * started since and nobody is speaking now, the time (call clock) the target stopped. Otherwise null.
 */
export function testerTurnSilentSince(speech: { side: Side; kind: string; at: number }[]) {
  let speaking = { tester: false, target: false }, lastStop: { side: Side; at: number } | null = null;
  for (const e of [...speech].sort((a, b) => a.at - b.at)) {
    if (e.kind === 'speech_start') { speaking[e.side] = true; if (e.side === 'tester') lastStop = null; }
    if (e.kind === 'speech_stop') { speaking[e.side] = false; lastStop = { side: e.side, at: e.at }; }
  }
  return !speaking.tester && !speaking.target && lastStop?.side === 'target' ? lastStop.at : null;
}
