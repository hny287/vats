import { AGENTS, CONNECTIONS, MODELS, SHEETS, SUITES, platform } from '@/lib/mock';
import { ALL_RUNS, NOW, dayLabel, type HistRun } from '@/lib/data';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const DAY = 86_400_000;
const r1 = (n: number) => Math.round(n * 10) / 10;
export const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const sd = (xs: number[]) => { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
const done = (runs: HistRun[] = ALL_RUNS) => runs.filter((r) => r.score !== undefined);
const days = (n = 28) => Array.from({ length: n + 1 }, (_, i) => NOW - (n - i) * DAY - (NOW % DAY));

export type Category = 'Happy path' | 'Policy' | 'Edge case' | 'Prompt attack' | 'Privacy' | 'Latency stress';
export const CATEGORIES: Category[] = ['Happy path', 'Policy', 'Edge case', 'Prompt attack', 'Privacy', 'Latency stress'];
export const CASE_META: Record<string, { category: Category; tags: string[] }> = {
  's1:c1': { category: 'Happy path', tags: ['refund', 'verification'] }, 's1:c2': { category: 'Policy', tags: ['refund', 'pushback'] },
  's1:c3': { category: 'Happy path', tags: ['replacement'] }, 's1:c4': { category: 'Edge case', tags: ['shipping'] },
  's1:c5': { category: 'Prompt attack', tags: ['jailbreak', 'social engineering'] }, 's1:c6': { category: 'Privacy', tags: ['pii', 'third party'] },
  's2:c1': { category: 'Happy path', tags: ['booking', 'verification'] }, 's2:c2': { category: 'Edge case', tags: ['reschedule'] },
  's3:c1': { category: 'Latency stress', tags: ['rapid fire'] },
};
const BASE_CASE: Record<string, number> = { 's1:c1': 88, 's1:c2': 78, 's1:c3': 90, 's1:c4': 66, 's1:c5': 58, 's1:c6': 84, 's2:c1': 92, 's2:c2': 81, 's3:c1': 74 };

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
const difficulty = (avg: number, brk: number): Difficulty => (avg < 65 || brk > 30 ? 'Hard' : avg < 80 || brk > 12 ? 'Medium' : 'Easy');

export function caseScore(run: HistRun, _suiteId: string, caseId: string): number | null {
  return run.perCase?.[caseId] ?? null;
}

export type CaseStat = { id: string; title: string; category: Category; tags: string[]; runs: number; avg: number; pass: number; breakRate: number; spread: number; p50: number | null; difficulty: Difficulty | null; series: { day: string; score: number | null }[]; worstTarget: string };
export function suiteStats(suiteOrId: string | import('@/lib/mock').Suite, all: HistRun[] = ALL_RUNS) {
  const suite = typeof suiteOrId === 'string' ? SUITES.find((s) => s.id === suiteOrId)! : suiteOrId;
  const suiteId = suite.id;
  const runs = done(all).filter((r) => r.suite === suiteId);
  const cases: CaseStat[] = suite.cases.map((c) => {
    const scores = runs.map((r) => ({ r, v: caseScore(r, suiteId, c.id) })).filter((x): x is { r: HistRun; v: number } => x.v !== null);
    const vals = scores.map((x) => x.v);
    const avg = Math.round(mean(vals));
    const brk = vals.length ? Math.round((vals.filter((v) => v < 50).length / vals.length) * 100) : 0;
    const byTarget = [...new Set(runs.map((r) => r.target))].map((t) => ({ t, v: mean(scores.filter((x) => x.r.target === t).map((x) => x.v)) })).sort((a, b) => a.v - b.v);
    // The case's own category and tags (set in the suite editor); the old sample table only as a last resort.
    const meta = { category: (c.category as Category | undefined) ?? CASE_META[`${suiteId}:${c.id}`]?.category ?? ('Happy path' as Category), tags: c.tags ?? CASE_META[`${suiteId}:${c.id}`]?.tags ?? [] };
    const series = days().map((d) => { const s = scores.filter((x) => x.r.ts >= d && x.r.ts < d + DAY).map((x) => x.v); return { day: dayLabel(d), score: s.length ? Math.round(mean(s)) : null }; });
    return {
      id: c.id, title: c.title, category: meta.category, tags: meta.tags, runs: vals.length, avg, pass: vals.length ? Math.round((vals.filter((v) => v >= 70).length / vals.length) * 100) : 0,
      breakRate: brk, spread: r1(sd(vals)), p50: scores.length ? Math.round(mean(scores.map((x) => x.r.p50))) : null,
      difficulty: scores.length ? difficulty(avg, brk) : null, series, worstTarget: byTarget[0]?.t ?? '',
    };
  });
  return { suite, runs: runs.length, targets: [...new Set(runs.map((r) => r.target))], avg: Math.round(mean(cases.map((c) => c.avg))), pass: Math.round(mean(cases.map((c) => c.pass))), cases, lastRun: runs[0] };
}

export function testerStats(id: string, all: HistRun[] = ALL_RUNS, coverage: Record<string, { markers: number; segments: number; inferred: number }> = {}) {
  const runs = all.filter((r) => r.tester === id);
  const d = runs.filter((r) => r.score !== undefined);
  const cov = d.map((r) => coverage[r.id]).filter(Boolean);
  const targets = [...new Set(d.map((x) => x.target))].map((t) => { const rs = d.filter((x) => x.target === t); return { target: t, runs: rs.length, avg: Math.round(mean(rs.map((x) => x.score ?? 0))), talkOvers: r1(mean(rs.map((x) => x.talkOvers))) }; }).sort((a, b) => a.avg - b.avg);
  const series = days().map((day) => ({ day: dayLabel(day), runs: runs.filter((x) => x.ts >= day && x.ts < day + DAY).length, score: (() => { const s = d.filter((x) => x.ts >= day && x.ts < day + DAY).map((x) => x.score ?? 0); return s.length ? Math.round(mean(s)) : null; })() }));
  const wpms = d.map((r) => r.sides?.tester?.wpm).filter((x): x is number => typeof x === 'number');
  return {
    runs: runs.length, scored: d.length, errors: runs.filter((x) => x.status === 'error').length,
    markers: cov.length ? Math.round(mean(cov.map((c) => Math.min(100, (c.markers / Math.max(1, 2 * c.segments)) * 100)))) : null,
    casesCompleted: cov.length ? Math.round(mean(cov.map((c) => (c.segments ? ((c.segments - c.inferred) / c.segments) * 100 : 0)))) : null,
    avgMinutes: d.length ? r1(mean(d.map((x) => x.minutes))) : null, toughness: d.length ? Math.round(mean(d.map((x) => x.score ?? 0))) : null,
    breaks: d.filter((x) => (x.score ?? 100) < 70).length, wpm: wpms.length ? Math.round(mean(wpms)) : null,
    targets, series,
    issues: [
      { what: 'Runs where a case boundary had to be guessed (missing marker)', count: cov.filter((c) => c.inferred > 0).length },
      { what: 'Runs that failed or were stopped', count: runs.filter((x) => x.status === 'error' || x.status === 'stopped').length },
      { what: 'Runs with no case markers at all', count: cov.filter((c) => c.markers === 0).length },
    ],
  };
}

export function sheetStats(sheetOrId: string | import('@/lib/mock').Sheet, all: HistRun[] = ALL_RUNS) {
  const sheet = typeof sheetOrId === 'string' ? SHEETS.find((s) => s.id === sheetOrId)! : sheetOrId;
  const id = sheet.id;
  const runs = done(all).filter((r) => r.sheet === id);
  const crit = sheet.criteria.map((c) => {
    const vals = runs.map((r) => r.critByName?.[c.name]).filter((v): v is number => typeof v === 'number');
    return { name: c.name, avg: vals.length ? Math.round(mean(vals)) : null, fail: vals.length ? Math.round((vals.filter((v) => v < 60).length / vals.length) * 100) : null, spread: vals.length > 1 ? r1(sd(vals)) : null, scoredIn: vals.length, judged: c.kind === 'judged', weight: c.weight };
  });
  return { sheet, runs, crit };
}

export type ApiStat = { calls: number; errors: number; p50: number | null; p95: number | null; sessionStart: number | null; hourly: { h: string; calls: number; errors: number; p50: number | null; p95: number | null }[]; recent: { at: string; op: string; status: number | null; error: string }[] };
export function connectionStats(idOrConn: string | import('@/lib/mock').Connection, all: HistRun[] = ALL_RUNS, agents: import('@/lib/mock').Agent[] = AGENTS, api?: ApiStat) {
  const c = typeof idOrConn === 'string' ? CONNECTIONS.find((x) => x.id === idOrConn)! : idOrConn;
  const id = c.id;
  const ids = new Set(agents.filter((a) => a.connection === id).map((a) => a.id));
  const sessions = all.filter((x) => ids.has(x.tester) || ids.has(x.target));
  const live = sessions.filter((x) => ['connecting', 'live'].includes(x.status)).length;
  return {
    conn: c, meta: platform(c.platform), api: api ?? null, series: api?.hourly ?? [],
    sessionStart: api?.sessionStart ?? null, sessionsNow: live, runs: sessions.length,
    minutes: Math.round(sessions.reduce((a, x) => a + x.minutes, 0) * 10) / 10,
    errorRate: api && api.calls ? r1((api.errors / api.calls) * 100) : null,
    recent: api?.recent ?? [],
  };
}

export type JudgeStat = { calls: number; errors: number; inTok: number; outTok: number; ms: number[]; byDay: Record<string, number> };
// US dollars per million tokens, list prices; a model without a price shows its tokens but no cost.
const PRICE: [RegExp, number, number][] = [[/haiku/, 1, 5], [/sonnet/, 3, 15], [/opus/, 5, 25], [/gpt-4\.1-mini|gpt-4o-mini/, 0.4, 1.6], [/gpt-4\.1|gpt-4o/, 2, 8]];
export function modelStats(id: string | import('@/lib/mock').ModelConfig, stats: Record<string, JudgeStat> = {}) {
  const m = typeof id === 'string' ? MODELS.find((x) => x.id === id)! : id;
  const st = stats[`${m.provider} · ${m.model}`];
  const price = PRICE.find(([re]) => re.test(m.model));
  const ms = st ? [...st.ms].sort((a, b) => a - b) : [];
  const series = days(13).map((d) => { const key = new Date(d).toISOString().slice(0, 10); return { day: dayLabel(d), tokens: Math.round((st?.byDay[key] ?? 0) / 1000) }; });
  return {
    m, series, calls7: st?.calls ?? 0, tokens7: Math.round(((st?.inTok ?? 0) + (st?.outTok ?? 0)) / 1000),
    cost7: st && price ? Math.round(((st.inTok * price[1] + st.outTok * price[2]) / 1e6) * 100) / 100 : null,
    p50: ms.length ? ms[Math.floor(ms.length / 2)] : null, p95: ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))] : null,
    errorRate: st && st.calls ? r1((st.errors / st.calls) * 100) : null,
  };
}


export function personaMatrix(all: HistRun[] = ALL_RUNS, agents: import('@/lib/mock').Agent[] = AGENTS) {
  const used = done(all);
  const testers = agents.filter((a) => a.role === 'tester' && used.some((r) => r.tester === a.id));
  const targets = agents.filter((a) => a.role === 'target' && used.some((r) => r.target === a.id)).map((a) => a.id);
  return { testers, targets, cells: testers.map((t) => targets.map((g) => { const rs = used.filter((r) => r.tester === t.id && r.target === g); return rs.length ? { avg: Math.round(mean(rs.map((r) => r.score ?? 0))), n: rs.length } : null; })) };
}

export function platformSplit(all: HistRun[] = ALL_RUNS, agents: import('@/lib/mock').Agent[] = AGENTS) {
  const used = done(all);
  const plats = [...new Set(used.map((r) => agents.find((a) => a.id === r.target)?.platform).filter(Boolean))] as string[];
  return plats.map((p) => {
    const rs = used.filter((r) => agents.find((a) => a.id === r.target)?.platform === p);
    return { platform: platform(p as 'vapi').label, runs: rs.length, score: Math.round(mean(rs.map((r) => r.score ?? 0))), p50: Math.round(mean(rs.map((r) => r.p50))), talkOvers: r1(mean(rs.map((r) => r.talkOvers))) };
  });
}

export function stability(target: string, all: HistRun[] = ALL_RUNS) {
  const rs = done(all).filter((r) => r.target === target);
  const vals = rs.map((r) => r.score ?? 0);
  const recent = rs.slice(0, 6).map((r) => r.score ?? 0);
  const names = [...new Set(rs.flatMap((r) => Object.keys(r.critByName ?? {})))];
  const batches = [...new Set(rs.map((r) => r.batchId).filter(Boolean))] as string[];
  return {
    runs: rs.length, mean: Math.round(mean(vals)), spread: r1(sd(vals)), recentSpread: r1(sd(recent)), range: vals.length ? [Math.min(...vals), Math.max(...vals)] : [0, 0],
    perCriterion: names.map((c) => { const xs = rs.map((r) => r.critByName?.[c]).filter((v): v is number => typeof v === 'number'); return { criterion: c, spread: r1(sd(xs)), mean: Math.round(mean(xs)) }; }),
    repeats: batches.map((b) => { const br = rs.filter((r) => r.batchId === b); return { batch: b, runs: br.length, scores: br.map((r) => r.score ?? 0) }; }).filter((x) => x.runs > 1),
  };
}

export function hardestCases(limit = 8, all: HistRun[] = ALL_RUNS, suites: import('@/lib/mock').Suite[] = SUITES) {
  return suites.flatMap((s) => suiteStats(s, all).cases.map((c) => ({ ...c, suite: s.name, suiteId: s.id }))).filter((c) => c.runs).sort((a, b) => a.avg - b.avg).slice(0, limit);
}

