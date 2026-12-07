import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { platform, type PlatformId, type Role, type RunStatus } from '@/lib/mock';

export function RoleBadge({ role }: { role: Role }) {
  return (
    <Badge variant="outline" className={cn('capitalize', role === 'tester' ? 'border-tester/40 text-tester' : 'border-target/40 text-target')}>
      {role}
    </Badge>
  );
}

export function PlatformBadge({ id }: { id: PlatformId }) {
  const p = platform(id);
  return (
    <Badge variant="secondary" className="gap-1">
      {p.label}
      {p.primary && <span className="text-primary">●</span>}
    </Badge>
  );
}

const STATUS: Record<RunStatus, string> = {
  queued: 'bg-muted text-muted-foreground', preparing: 'bg-muted text-muted-foreground', connecting: 'bg-muted text-primary',
  live: 'bg-destructive/10 text-destructive', collecting: 'bg-muted text-primary', scoring: 'bg-muted text-primary',
  done: 'bg-ok/10 text-ok', stopped: 'bg-muted text-muted-foreground', error: 'bg-destructive/10 text-destructive',
};
/** A finished run that ended before every case was reached says so: "Incomplete · 1 of 6 cases". */
export function StatusBadge({ status, coverage }: { status: RunStatus; coverage?: { reached: number; total: number } }) {
  if (coverage && coverage.reached < coverage.total && (status === 'done' || status === 'stopped'))
    return <Badge variant="outline" className="border-transparent bg-warn/15 text-warn" title={`The call ended before ${coverage.total - coverage.reached} of the ${coverage.total} cases; those score 0.`}>Incomplete · {coverage.reached} of {coverage.total} cases</Badge>;
  return (
    <Badge variant="outline" className={cn('border-transparent capitalize', STATUS[status])}>
      {status === 'live' && <span className="size-1.5 animate-pulse rounded-full bg-destructive motion-reduce:animate-none" />}
      {status}
    </Badge>
  );
}

export function ConnStatus({ status, label }: { status: 'ok' | 'error' | 'untested'; label?: string }) {
  const c = status === 'ok' ? 'bg-ok' : status === 'error' ? 'bg-destructive' : 'bg-muted-foreground/50';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn('size-2 rounded-full', c)} />
      {label ?? (status === 'ok' ? 'Connected' : status === 'error' ? 'Failing' : 'Not tested')}
    </span>
  );
}

export function ScoreNumber({ value, className }: { value?: number; className?: string }) {
  if (value === undefined) return <span className="text-muted-foreground">—</span>;
  const c = value >= 85 ? 'text-ok' : value >= 65 ? 'text-foreground' : 'text-destructive';
  return <span className={cn('font-heading font-semibold tabular-nums', c, className)}>{value}</span>;
}

export function Bar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div className={cn('h-full rounded-full', value >= 85 ? 'bg-ok' : value >= 65 ? 'bg-primary' : 'bg-destructive')} style={{ width: `${value}%` }} />
    </div>
  );
}
