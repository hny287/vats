'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, ReferenceLine, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { cn } from '@/lib/utils';

type Row = Record<string, string | number | null>;

export function TrendChart({ data, x, series, className, unit, domain, refs }: {
  data: Row[]; x: string; series: { key: string; label: string; color: string }[]; className?: string; unit?: string; domain?: [number, number]; refs?: { x: string; label: string }[];
}) {
  const config = Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }])) satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={cn('aspect-auto h-[220px] w-full', className)}>
      <LineChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={x} tickLine={false} axisLine={false} minTickGap={28} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} width={40} fontSize={11} domain={domain} tickFormatter={(v) => (unit ? `${v}${unit}` : `${v}`)} />
        {refs?.map((r) => <ReferenceLine key={r.x} x={r.x} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: r.label, position: 'insideTopLeft', fontSize: 11, fill: 'var(--muted-foreground)' }} />)}
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
        {series.map((s) => <Line key={s.key} dataKey={s.key} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} dot={data.filter((d) => d[s.key] != null).length <= 3 ? { r: 4, fill: `var(--color-${s.key})`, strokeWidth: 0 } : false} connectNulls isAnimationActive={false} />)}
      </LineChart>
    </ChartContainer>
  );
}

export function AreaTrend({ data, x, y, label, color = 'var(--chart-1)', className, unit }: { data: Row[]; x: string; y: string; label: string; color?: string; className?: string; unit?: string }) {
  return (
    <ChartContainer config={{ [y]: { label, color } }} className={cn('aspect-auto h-[220px] w-full', className)}>
      <AreaChart data={data} margin={{ left: 0, right: 12, top: 12 }}>
        <defs><linearGradient id={`g-${y}`} x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={`var(--color-${y})`} stopOpacity={0.35} /><stop offset="95%" stopColor={`var(--color-${y})`} stopOpacity={0.02} /></linearGradient></defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={x} tickLine={false} axisLine={false} minTickGap={28} fontSize={11} />
        <YAxis tickLine={false} axisLine={false} width={40} fontSize={11} tickFormatter={(v) => (unit ? `${v}${unit}` : `${v}`)} />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <Area dataKey={y} type="monotone" stroke={`var(--color-${y})`} fill={`url(#g-${y})`} strokeWidth={2} connectNulls isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}

export function BarsChart({ data, x, series, className, stacked, layout = 'horizontal' }: { data: Row[]; x: string; series: { key: string; label: string; color: string }[]; className?: string; stacked?: boolean; layout?: 'horizontal' | 'vertical' }) {
  const config = Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }])) satisfies ChartConfig;
  const vertical = layout === 'vertical';
  return (
    <ChartContainer config={config} className={cn('aspect-auto h-[220px] w-full', className)}>
      <BarChart data={data} layout={layout} margin={{ left: vertical ? 8 : 0, right: 12, top: 12 }}>
        <CartesianGrid vertical={vertical} horizontal={!vertical} />
        {vertical ? <><XAxis type="number" tickLine={false} axisLine={false} fontSize={11} /><YAxis type="category" dataKey={x} tickLine={false} axisLine={false} width={150} fontSize={11} /></>
          : <><XAxis dataKey={x} tickLine={false} axisLine={false} minTickGap={16} fontSize={11} /><YAxis tickLine={false} axisLine={false} width={32} fontSize={11} /></>}
        <ChartTooltip content={<ChartTooltipContent />} />
        {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
        {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} radius={0} stackId={stacked ? 'a' : undefined} isAnimationActive={false} />)}
      </BarChart>
    </ChartContainer>
  );
}

export function CriteriaRadar({ data, series, className }: { data: Row[]; series: { key: string; label: string; color: string }[]; className?: string }) {
  const config = Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }])) satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={cn('mx-auto aspect-square max-h-[280px]', className)}>
      <RadarChart data={data} outerRadius="70%">
        <ChartTooltip content={<ChartTooltipContent />} />
        <PolarGrid />
        <PolarAngleAxis dataKey="criterion" fontSize={10} />
        {series.map((s) => <Radar key={s.key} dataKey={s.key} stroke={`var(--color-${s.key})`} fill={`var(--color-${s.key})`} fillOpacity={0.18} strokeWidth={2} isAnimationActive={false} />)}
        {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
      </RadarChart>
    </ChartContainer>
  );
}
