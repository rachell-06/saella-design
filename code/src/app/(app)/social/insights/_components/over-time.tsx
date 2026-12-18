"use client";

// "<Metric> over time" (design "L1"): one line per network (one network picked: per page), a running total; Followers
// are new followers added up from the first day. Chips show one line alone (the axis fits it). Compare on: this range
// and the compare range side by side, same y-scale, read at the same post age. On the page the card has the KPI tabs on
// top (designer sketch "A", 2026-12-17): the picked tab is the metric; the sheets keep a metric menu in their header.
// The sheets use the same block (without Compare) for a collection or a page.

import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { LockedTip } from "@/components/saella/locked-tip";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import type { InsightTarget } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { type KpiMetric, type Page, type Span, bucketsOf, fr, inBoth, metricLabel, scaleOf, seriesOf } from "./insights-model";
import { METRIC_ICON } from "./insights-parts";
import { TimeChart, type ChartSeries } from "./time-chart";

export type LineGroup = { key: string; label: string; color: string; pages: Page[]; why?: string };

/** The metric menu: the chart's own, in the card header. */
export function MetricMenu({ value, options, onChange }: { value: KpiMetric; options: { key: KpiMetric; label: string }[]; onChange: (k: KpiMetric) => void }) {
  const Icon = METRIC_ICON[value];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Chart: ${options.find((o) => o.key === value)?.label}`}>
          <Icon data-icon="inline-start" className="text-muted-foreground" />
          {options.find((o) => o.key === value)?.label}
          <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {options.map((o) => {
          const I = METRIC_ICON[o.key];
          return (
            <DropdownMenuItem key={o.key} onSelect={() => onChange(o.key)} aria-current={o.key === value || undefined}>
              <I />
              {o.label}
              {o.key === value && <CheckIcon className="ml-auto text-primary-soft-foreground" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Chips, then one chart (or two with Compare), then one footnote line. */
export function LinesBlock({
  groups,
  metric,
  span: S,
  compare = false,
  focus,
  onFocus,
  only,
  chartClass = "h-64",
  empty,
  legend = true,
}: {
  groups: LineGroup[];
  metric: KpiMetric;
  span: Span;
  compare?: boolean;
  focus: string | null;
  onFocus: (k: string | null) => void;
  only?: (t: InsightTarget) => boolean;
  chartClass?: string;
  /** Said in place of the chart when no line has numbers ("TikTok isn't sharing stats"). */
  empty?: string;
  /** false: the card shows the legend itself, in its header (OverTime). */
  legend?: boolean;
}) {
  const two = compare && S.on;
  const cur: ChartSeries[] = groups.map((g) => ({ key: g.key, label: g.label, color: g.color, vals: seriesOf(g.pages, metric, S.s, S.e, S.gran, { only }) }));
  // The compare range: only pages that were there for both ranges (B1), each post at the same age.
  const old: ChartSeries[] = groups.map((g, i) => {
    const act = g.pages.filter((p) => inBoth(p, S));
    return { ...cur[i], vals: two && cur[i].vals && act.length ? seriesOf(act, metric, S.cs, S.ce, S.gran, { match: S.s, L: S.L, only }) : null };
  });
  const bk = bucketsOf(S.s, S.e, S.gran);
  const cbk = two ? bucketsOf(S.cs, S.ce, S.gran) : [];
  const n = Math.max(bk.length, cbk.length);
  const fg = focus && cur.find((g) => g.key === focus && g.vals) ? focus : null;
  const pool = [...cur, ...(two ? old : [])].filter((g) => !fg || g.key === fg).flatMap((g) => g.vals ?? []);
  const scale = scaleOf(pool);
  const any = cur.some((g) => g.vals);
  const label = metricLabel(metric);
  const days = two && S.L !== S.CL;

  return (
    <div className="flex flex-col gap-3">
      {legend && <LineLegend groups={groups} off={cur.map((c) => !c.vals)} focus={fg} onFocus={onFocus} />}
      {!any ? (
        <div className={cn("flex items-center justify-center text-sm text-muted-foreground", chartClass)}>{empty ?? "No data for these dates"}</div>
      ) : two ? (
        <div className="grid grid-cols-2 gap-7">
          {[
            { key: "cur", title: fr(S.s, S.e), len: S.L, series: cur, buckets: bk },
            { key: "old", title: fr(S.cs, S.ce), len: S.CL, series: old, buckets: cbk },
          ].map((c) => (
            <div key={c.key} className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-muted-foreground tabular-nums">
                {c.title}
                {days && ` · ${c.len} days`}
              </span>
              <TimeChart series={c.series} buckets={c.buckets} n={n} gran={S.gran} scale={scale} focus={fg} label={`${label}, ${c.title}`} ticksWanted={6} className={chartClass} />
            </div>
          ))}
        </div>
      ) : (
        <TimeChart series={cur} buckets={bk} n={n} gran={S.gran} scale={scale} focus={fg} label={`${label}, ${fr(S.s, S.e)}`} className={chartClass} />
      )}
    </div>
  );
}

/** The lines' legend, one pill per line: a click shows that line alone and the scale refits ("Show one line"). */
function LineLegend({ groups, off, focus: fg, onFocus, className }: { groups: LineGroup[]; off: boolean[]; focus: string | null; onFocus: (k: string | null) => void; className?: string }) {
  if (groups.length < 2) return null;
  return (
    <div className={cn("flex flex-wrap gap-x-0.5 gap-y-1", className)} role="group" aria-label="Show one line">
      {groups.map((g, i) => (
        <LockedTip key={g.key} reason={off[i] ? (g.why ?? "Not provided") : undefined}>
          {/* Plain chart legend, no pill (designer 2026-12-18): dot + name, the picked one stays dark, the rest fade. */}
          <Toggle
            size="sm"
            disabled={off[i]}
            pressed={fg === g.key}
            onPressedChange={(p) => onFocus(p ? g.key : null)}
            className={cn(
              "h-8 gap-1.5 px-2.5 font-normal text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-transparent aria-pressed:text-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground",
              fg && fg !== g.key && "text-subtle-foreground",
            )}
          >
            <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full bg-(--dot)", fg && fg !== g.key && "opacity-40")} style={{ "--dot": g.color } as React.CSSProperties} />
            {g.label}
          </Toggle>
        </LockedTip>
      ))}
    </div>
  );
}

/** One card: the KPI tabs on top, the picked metric's title and dates, then the lines. */
export function OverTime({
  groups,
  span,
  metric,
  onMetric,
  tabs,
  period,
  note,
  focus,
  onFocus,
  empty,
}: {
  groups: LineGroup[];
  span: Span;
  metric: KpiMetric;
  onMetric: (k: KpiMetric) => void;
  /** The KPI tab row (kpi-cards.tsx). */
  tabs: React.ReactNode;
  /** "% vs Sep 1 – 27" when Compare is on; no dates otherwise (the month picker and the axis show them, designer 2026-12-18). */
  period?: string;
  /** A line under the dates ("TikTok not included"). */
  note?: React.ReactNode;
  focus: string | null;
  onFocus: (k: string | null) => void;
  empty?: string;
}) {
  // The legend sits right of the title (designer 2026-12-18), so it needs each line's numbers here too.
  const off = groups.map((g) => !seriesOf(g.pages, metric, span.s, span.e, span.gran));
  const fg = focus && groups.some((g, i) => g.key === focus && !off[i]) ? focus : null;
  return (
    <Card className="gap-0 pt-0">
      <Tabs value={metric} onValueChange={(v) => onMetric(v as KpiMetric)} className="gap-0">
        {tabs}
        <CardHeader className="pt-4 pb-3">
          {/* A heading under the page's h1, so the card title shows in the outline. */}
          <CardTitle className="font-heading text-base font-medium">
            <h2>{`${metricLabel(metric)} over time`}</h2>
          </CardTitle>
          {period && <CardDescription className="tabular-nums">{period}</CardDescription>}
          {note}
          <CardAction>
            <LineLegend groups={groups} off={off} focus={fg} onFocus={onFocus} className="flex-nowrap justify-end" />
          </CardAction>
        </CardHeader>
        <TabsContent value={metric} className="animate-none">
          <CardContent>
            <LinesBlock groups={groups} metric={metric} span={span} compare focus={focus} onFocus={onFocus} empty={empty} legend={false} />
          </CardContent>
        </TabsContent>
      </Tabs>
    </Card>
  );
}
