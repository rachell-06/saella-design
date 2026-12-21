"use client";

// A running-total line chart: one line per network (or per page), never added together (AC-SOC-M-03). A picked line is
// drawn alone, so the axis fits it. With Compare on, two of these sit side by side on one y-scale; each reads its own
// range's dates and both use the longer range's x-scale, so the same day lines up (A4). The y labels start at the
// card's content edge. Built on the app's ChartContainer (recharts).

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { type Bucket, type Gran, compact, dayOfMonth, fd, fr, int, monthName, monthOf, yearOf } from "./insights-model";

export type ChartSeries = { key: string; label: string; color: string; vals: (number | null)[] | null };

/** "Oct 1 2 3 …" by day, "Oct 6" by week, "Oct" by month (the year on January and the first point). */
export function tickLabel(b: Bucket, i: number, gran: Gran) {
  if (gran === "day") return i === 0 || dayOfMonth(b.a) === 1 ? fd(b.a) : String(dayOfMonth(b.a));
  if (gran === "week") return fd(b.a);
  return i === 0 || monthOf(b.a) === 1 ? `${monthName(monthOf(b.a))} ${yearOf(b.a)}` : monthName(monthOf(b.a));
}

export function TimeChart({
  series,
  buckets,
  n,
  gran,
  scale,
  focus,
  label,
  ticksWanted = 14,
  className,
}: {
  series: ChartSeries[];
  /** This chart's own points (its range); `n` = points on the x-scale, the longer range's count. */
  buckets: Bucket[];
  n: number;
  gran: Gran;
  scale: { mx: number; ticks: number[] };
  focus: string | null;
  label: string;
  ticksWanted?: number;
  className?: string;
}) {
  const shown = series.filter((g) => g.vals);
  const fg = focus ? shown.find((g) => g.key === focus) : undefined;
  const drawn = fg ? [fg] : shown;
  const every = Math.max(1, Math.ceil(n / ticksWanted));
  const data = Array.from({ length: n }, (_, i) => ({ i, ...Object.fromEntries(shown.map((g) => [g.key, g.vals![i] ?? null])) }));
  const config: ChartConfig = Object.fromEntries(shown.map((g) => [g.key, { label: g.label, color: g.color }]));

  if (!shown.length)
    return <div className={cn("flex items-center justify-center text-sm text-muted-foreground", className)}>No data for these dates</div>;

  return (
    <ChartContainer config={config} aria-label={label} role="img" className={cn("aspect-auto w-full", className)}>
      <LineChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="i"
          type="category"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval={0}
          tickFormatter={(i: number) => (i % every || !buckets[i] ? "" : tickLabel(buckets[i], i, gran))}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={44}
          domain={[0, scale.mx]}
          ticks={scale.ticks}
          allowDataOverflow
          // Left-aligned to the card's content edge, not right-aligned against the plot.
          tick={(p: { y?: number | string; payload: { value: number } }) => (
            <text x={0} y={p.y} dy={4} textAnchor="start" className="fill-muted-foreground text-xs tabular-nums">
              {compact(p.payload.value)}
            </text>
          )}
        />
        <ChartTooltip
          cursor={{ strokeDasharray: "2 3" }}
          content={({ active, payload }) => {
            const i = (payload?.[0]?.payload as { i?: number } | undefined)?.i;
            if (!active || i === undefined || !buckets[i]) return null;
            const b = buckets[i];
            return (
              <div className="grid min-w-40 gap-1 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
                <span className="font-medium tabular-nums">{b.a === b.b ? fd(b.a) : fr(b.a, b.b)}</span>
                {(fg ? [fg] : series).map((g) => (
                  <span key={g.key} className="flex items-center gap-1.5 tabular-nums">
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-(--dot)" style={{ "--dot": g.color } as React.CSSProperties} />
                    <span className="text-muted-foreground">{g.label}</span>
                    <span className="ml-auto pl-3 font-medium">{!g.vals ? "Not provided" : g.vals[i] == null ? "–" : int(g.vals[i]!)}</span>
                  </span>
                ))}
              </div>
            );
          }}
        />
        {drawn.map((g) => (
          <Line key={g.key} dataKey={g.key} stroke={g.color} strokeWidth={fg ? 2.4 : 1.8} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} connectNulls={false} />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
