import { VERSION } from '@/lib/version';

/**
 * The GitHub bug form (.github/ISSUE_TEMPLATE/bug_report.yml), with what we know filled in. Query keys are the form's
 * field ids. Nothing is sent from here: GitHub opens the form (after sign-in) and the person submits it.
 */
export function bugReportUrl(o: { runId?: string } = {}) {
  const q = new URLSearchParams({ template: 'bug_report.yml', version: VERSION, ...(o.runId ? { run: o.runId } : {}) });
  return `https://github.com/hny287/vats/issues/new?${q}`;
}
