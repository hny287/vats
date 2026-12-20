'use client';

import { createContext, useContext, useMemo } from 'react';
import type { Agent, Connection, ModelConfig, Sheet, Suite } from '@/lib/mock';
import type { Alert, HistRun } from '@/lib/data';

export type AppData = { agents: Agent[]; connections: Connection[]; suites: Suite[]; sheets: Sheet[]; models: ModelConfig[]; runs: HistRun[]; alerts: Alert[];
  versions: { target: string; v: string; ts: number; note: string; diff: string[] }[];
  notifications: { id: string; title: string; detail: string; href: string; at: number }[];
  coverage: Record<string, { markers: number; segments: number; inferred: number }>;
  /** Workspace time zone (Settings → General); every date on screen is shown in it. */
  timeZone: string;
  /** What holds calls back (Settings → Run defaults, Room server), for the Run page. */
  limits: { concurrency: number; maxRooms: number; maxMinutes: number };
};
const Ctx = createContext<AppData | null>(null);

export function DataProvider({ value, children }: { value: AppData; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const missingAgent = (id: string): Agent => ({ id, name: 'Deleted agent', role: 'target', platform: 'custom', connection: '', remoteId: '', fetched: 'never', reachable: false });
const missingSuite = (id: string): Suite => ({ id, name: 'Deleted suite', description: '', minutes: 0, updated: '', cases: [] });
const missingSheet = (id: string): Sheet => ({ id, name: 'Deleted sheet', updated: '', transcript: 'platform', judge: '', criteria: [] });

export function useData() {
  const d = useContext(Ctx);
  if (!d) throw new Error('useData must be used inside DataProvider.');
  return useMemo(() => ({
    ...d,
    when: (at: string | number | Date) => new Date(at).toLocaleString('en-US', { timeZone: d.timeZone, dateStyle: 'medium', timeStyle: 'short' }),
    agent: (id: string) => d.agents.find((a) => a.id === id) ?? missingAgent(id),
    suite: (id: string) => d.suites.find((s) => s.id === id) ?? missingSuite(id),
    sheet: (id: string) => d.sheets.find((s) => s.id === id) ?? missingSheet(id),
    model: (id?: string) => d.models.find((m) => m.id === id),
    run: (id: string) => d.runs.find((r) => r.id === id),
  }), [d]);
}
