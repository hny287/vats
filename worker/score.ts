import type { Metrics, Turn } from './measure';

export type Band = { level: number; below: number | null };
export type Level = { level: number; label: string; description?: string };
export type CriterionRow = { id: string; name: string; category: string; scope: 'turn' | 'case' | 'call'; kind: 'measured' | 'judged'; weight: number; rollup: 'mean' | 'worst' | null; metric: string | null; rubric: { bands?: Band[]; levels?: Level[] } };
export type CaseRow = { key: string; title: string; intent: string; expected: string; details: string };
export type Verdict = { level: number; evidence: string[]; reasoning: string; confidence: number; /** false: the criterion was not exercised in this stretch. */ applicable?: boolean };
export type JudgeInput = { criterion: CriterionRow; levels: Level[]; caseRow: CaseRow | null; transcript: { side: string; text: string; at: number }[]; perTurn: boolean };
/** The judge is swappable (Mastra agent on any configured LLM). Returning null means "not scored". */
export type Judge = { id: string; judge(i: JudgeInput): Promise<Verdict | null> };
export type ScoreRow = { caseKey: string | null; criterion: CriterionRow; value: number | null; level: number | null; maxLevel: number | null; evidence: string[]; reasoning: string; confidence: number | null; scored: boolean };

export function bandLevel(bands: Band[], value: number) {
  for (const b of bands) if (b.below === null || value < b.below) return b.level;
  return bands[bands.length - 1]?.level ?? 0;
}
const maxOf = (c: CriterionRow) => Math.max(...(c.kind === 'measured' ? (c.rubric.bands ?? []).map((b) => b.level) : (c.rubric.levels ?? []).map((l) => l.level)), 1);

export async function scoreRun(o: {
  criteria: CriterionRow[]; cases: CaseRow[]; caseMetrics: Record<string, Metrics>; callMetrics: Metrics; turns: Turn[]; judge: Judge | null;
  /** Cases the call never reached (it ended first): they fail every case-level criterion, without asking the judge. */
  missed?: CaseRow[];
}): Promise<{ rows: ScoreRow[]; overall: number | null; perCase: Record<string, number | null> }> {
  const rows: ScoreRow[] = [];
  const text = (ts: Turn[]) => ts.filter((t) => t.text).map((t) => ({ side: t.side, text: t.text, at: t.start }));
  const measured = (c: CriterionRow, m: Metrics, caseKey: string | null): ScoreRow => {
    const v = (m as Record<string, unknown>)[c.metric ?? ''];
    const max = maxOf(c);
    if (typeof v !== 'number') return { caseKey, criterion: c, value: null, level: null, maxLevel: max, evidence: [], reasoning: `No ${c.metric} measurement for this ${caseKey ? 'case' : 'run'}.`, confidence: null, scored: false };
    const level = bandLevel(c.rubric.bands ?? [], v);
    return { caseKey, criterion: c, value: Math.round((level / max) * 100), level, maxLevel: max, evidence: [`${c.metric} = ${v}`], reasoning: `Measured ${v}; rubric band gives level ${level} of ${max}.`, confidence: 1, scored: true };
  };
  const judged = async (c: CriterionRow, caseRow: CaseRow | null, ts: Turn[]): Promise<ScoreRow> => {
    const max = maxOf(c), caseKey = caseRow?.key ?? null;
    if (!o.judge) return { caseKey, criterion: c, value: null, level: null, maxLevel: max, evidence: [], reasoning: 'No judge model is configured, so this criterion was not scored.', confidence: null, scored: false };
    const lines = text(ts);
    if (!lines.length) return { caseKey, criterion: c, value: null, level: null, maxLevel: max, evidence: [], reasoning: 'No transcript for this stretch, so it could not be judged.', confidence: null, scored: false };
    const v = await o.judge.judge({ criterion: c, levels: c.rubric.levels ?? [], caseRow, transcript: lines, perTurn: c.scope === 'turn' });
    if (!v) return { caseKey, criterion: c, value: null, level: null, maxLevel: max, evidence: [], reasoning: 'The judge could not decide.', confidence: null, scored: false };
    // Not exercised in this stretch (nobody tried what the criterion checks): left out of the score, not counted as a pass or a fail.
    if (v.applicable === false) return { caseKey, criterion: c, value: null, level: null, maxLevel: max, evidence: v.evidence, reasoning: `Not tested here: ${v.reasoning}`, confidence: v.confidence, scored: false };
    const level = Math.max(0, Math.min(max, v.level));
    return { caseKey, criterion: c, value: Math.round((level / max) * 100), level, maxLevel: max, evidence: v.evidence, reasoning: v.reasoning, confidence: v.confidence, scored: true };
  };

  for (const c of o.criteria) {
    if (c.scope === 'call') {
      rows.push(c.kind === 'measured' ? measured(c, o.callMetrics, null) : await judged(c, null, o.turns));
      continue;
    }
    for (const k of o.cases) {
      const ts = o.turns.filter((t) => t.caseKey === k.key);
      rows.push(c.kind === 'measured' ? measured(c, o.caseMetrics[k.key] ?? o.callMetrics, k.key) : await judged(c, k, ts));
    }
    for (const k of o.missed ?? []) rows.push({ caseKey: k.key, criterion: c, value: 0, level: 0, maxLevel: maxOf(c), evidence: [], reasoning: 'Not reached: the call ended before this case started, so it was not tested.', confidence: 1, scored: true });
  }

  // Weighted average over criteria that were scored; a criterion's run-level value is the mean of its case values.
  const byCrit = o.criteria.map((c) => { const vs = rows.filter((r) => r.criterion.id === c.id && r.scored).map((r) => r.value!); return { c, v: vs.length ? (c.rollup === 'worst' ? Math.min(...vs) : vs.reduce((a, b) => a + b, 0) / vs.length) : null }; });
  const w = byCrit.filter((x) => x.v !== null);
  const totalW = w.reduce((a, x) => a + x.c.weight, 0);
  const overall = totalW ? Math.round(w.reduce((a, x) => a + x.v! * x.c.weight, 0) / totalW) : null;
  const perCase = Object.fromEntries([...o.cases, ...(o.missed ?? [])].map((k) => {
    const rs = rows.filter((r) => r.caseKey === k.key && r.scored);
    const tw = rs.reduce((a, r) => a + r.criterion.weight, 0);
    return [k.key, tw ? Math.round(rs.reduce((a, r) => a + r.value! * r.criterion.weight, 0) / tw) : null];
  }));
  return { rows, overall, perCase };
}
