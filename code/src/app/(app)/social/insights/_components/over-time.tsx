"use client";

// "<Metric> over time" (design "L1"): one line per network (one network picked: per page), a running total; Followers
// are new followers added up from the first day. A metric menu in the header; chips show one line alone (the axis fits
// it). Compare on: this range and the compare range side by side, same y-scale, read at the same post age.
// The sheets use the same block (without Compare) for a collection or a page.

import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { ChartCard } from "@/components/saella/chart-card";
import { LockedTip } from "@/components/saella/locked-tip";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
      {groups.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show one line">
          {groups.map((g, i) => {
            const off = !cur[i].vals;
            return (
              <LockedTip key={g.key} reason={off ? (g.why ?? "Not provided") : undefined}>
                <Toggle
                  variant="outline"
                  size="sm"
                  disabled={off}
                  pressed={fg === g.key}
                  onPressedChange={(p) => onFocus(p ? g.key : null)}
                  className={cn("rounded-full px-3 font-normal", fg && fg !== g.key && "text-muted-foreground")}
                >
                  <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full bg-(--dot)", fg && fg !== g.key && "opacity-40")} style={{ "--dot": g.color } as React.CSSProperties} />
                  {g.label}
                </Toggle>
              </LockedTip>
            );
          })}
        </div>
      )}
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

export function OverTime({
  groups,
  span,
  metric,
  onMetric,
  focus,
  onFocus,
  empty,
}: {
  groups: LineGroup[];
  span: Span;
  metric: KpiMetric;
  onMetric: (k: KpiMetric) => void;
  focus: string | null;
  onFocus: (k: string | null) => void;
  empty?: string;
}) {
  const options = (["views", "likes", "comments", "shares", "followers"] as KpiMetric[]).map((k) => ({ key: k, label: metricLabel(k) }));
  return (
    <ChartCard title={`${metricLabel(metric)} over time`} action={<MetricMenu value={metric} options={options} onChange={onMetric} />}>
      <LinesBlock groups={groups} metric={metric} span={span} compare focus={focus} onFocus={onFocus} empty={empty} />
    </ChartCard>
  );
}
