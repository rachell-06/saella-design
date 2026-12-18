"use client";

// Funnel (Campaign view; next to the KPIs): how the email narrows from Sent to Replied.
// Shape from Studio Admin's "Sales Pipeline" card (crm-v1 operational-cards.tsx: recharts FunnelChart in a card,
// stage on one side, value on the other, card-coloured stroke between stages). Saella changes: stage names left and
// "count · rate" right in the margins so thin stages stay readable; a brand-orange ramp, light at the top to full
// brand at Replied (no grey); rates on the KPI cards' denominators (PATTERNS 9.7): Delivered over sent, Opened,
// Clicked and Replied over delivered, so "40.8%" here is the Open rate card's 40.8%. Same data and filters as the
// KPIs. No footer line.
// The labels show counts only: each stage's rate is the KPI card beside it, so the rate lives in the tooltip. The
// thinnest stage keeps a minimum width (MIN_SHARE of Sent) so Replied stays visible; widths are drawn from `plot`,
// every number shown comes from `value`.

import { useSyncExternalStore } from "react";
import { Funnel, FunnelChart, LabelList } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { ChartCard } from "@/components/saella/chart-card";
import type { Totals } from "./metrics";

const n = (x: number) => x.toLocaleString("en-US");
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "");

// Brand ramp: chart-1 mixed into the card colour, so it follows light and dark mode.
const shade = (p: number) => `color-mix(in oklch, var(--chart-1) ${p}%, var(--card))`;
const SHADES = [shade(28), shade(42), shade(58), shade(78), "var(--chart-1)"];

// Room for the labels at the default 16px font; a larger browser font size widens it with them.
const MARGIN = { left: 76, right: 64 };
const noop = () => () => {};
const fontScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
const MIN_SHARE = 0.04;
const config = { value: { label: "Emails", color: "var(--chart-1)" } } satisfies ChartConfig;

type Stage = { stage: string; value: number; plot: number; rate: string; detail: string; fill: string };

export function funnelStages(t: Totals): Stage[] {
  const rows: [string, number, number | null, string][] = [
    ["Sent", t.sends, null, ""],
    ["Delivered", t.delivered, t.sends, "sent"],
    ["Opened", t.opens, t.delivered, "delivered"],
    ["Clicked", t.clicks, t.delivered, "delivered"],
    ["Replied", t.replies, t.delivered, "delivered"],
  ];
  const floor = t.sends * MIN_SHARE;
  return rows.map(([stage, value, whole, unit], i) => ({
    stage,
    value,
    plot: Math.max(value, floor),
    rate: whole === null ? "" : pct(value, whole),
    detail: whole === null ? `${n(value)} sent` : `${n(value)} of ${n(whole)} ${unit}`,
    fill: SHADES[i],
  }));
}

const STAGE_NAMES = ["Sent", "Delivered", "Opened", "Clicked", "Replied"];

/**
 * The Funnel while its numbers load (PATTERNS.md §9.17): the real card and stage names in the chart's margins, an
 * empty track per stage and "—" for each count, at the chart's height. The tracks and dashes pulse.
 */
export function FunnelFrame() {
  return (
    <ChartCard title="Funnel">
      {/* Same margins as the chart: 76px for the names, 64px for the counts (rem, so they grow with the font). */}
      <div className="flex h-48 flex-col gap-0.5 py-1">
        {STAGE_NAMES.map((s) => (
          <div key={s} className="grid min-h-0 flex-1 grid-cols-[4.75rem_minmax(0,1fr)_4rem] items-center">
            <span className="pr-2.5 text-right text-xs text-muted-foreground">{s}</span>
            <span className="h-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
            <span className="animate-pulse pl-2.5 text-xs font-medium text-subtle-foreground/70 motion-reduce:animate-none">
              —
            </span>
          </div>
        ))}
      </div>
    </ChartCard>
  );
}

type LabelProps ={ x?: number | string; y?: number | string; width?: number | string; height?: number | string; index?: number };

export function FunnelCard({ totals }: { totals: Totals }) {
  const data = funnelStages(totals);
  const scale = useSyncExternalStore(noop, fontScale, () => 1);
  const margin = { left: MARGIN.left * scale, right: MARGIN.right * scale, top: 4, bottom: 4 };
  const label = (side: "left" | "right") =>
    function StageLabel(p: LabelProps) {
      const [x, y, w, h] = [p.x, p.y, p.width, p.height].map(Number);
      const s = data[p.index ?? 0];
      if (!s) return null;
      const cx = x + w / 2;
      const cy = y + h / 2;
      if (side === "left")
        return (
          <text x={margin.left - 10} y={cy} textAnchor="end" dominantBaseline="central" className="fill-muted-foreground text-xs">
            {s.stage}
          </text>
        );
      return (
        <text x={2 * cx - margin.left + 10} y={cy} dominantBaseline="central" className="fill-foreground text-xs font-medium tabular-nums">
          {n(s.value)}
        </text>
      );
    };

  return (
    <ChartCard title="Funnel">
      {totals.sends === 0 ? (
        <p className="flex h-48 items-center justify-center text-sm text-muted-foreground">No sends in this period</p>
      ) : (
        <ChartContainer config={config} className="aspect-auto h-48 w-full">
          <FunnelChart margin={margin}>
            <ChartTooltip
              cursor={false}
              content={({ active, payload }) => {
                const s = active ? (payload?.[0]?.payload as Stage | undefined) : undefined;
                if (!s) return null;
                return (
                  <div className="rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
                    <span className="font-medium">{s.stage}</span>{" "}
                    <span className="text-muted-foreground tabular-nums">
                      {s.detail}
                      {s.rate && ` (${s.rate})`}
                    </span>
                  </div>
                );
              }}
            />
            {/* Last stage a bar, not a point: Replied keeps its real width (critique 2026-12-15). */}
            <Funnel className="stroke-card stroke-2" dataKey="plot" data={data} lastShapeType="rectangle" isAnimationActive={false}>
              <LabelList dataKey="stage" content={label("left")} />
              <LabelList dataKey="value" content={label("right")} />
            </Funnel>
          </FunnelChart>
        </ChartContainer>
      )}
    </ChartCard>
  );
}
