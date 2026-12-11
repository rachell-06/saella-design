"use client";

// One line per network (or per page with one network picked), never added together (AC-SOC-M-03). A focused line
// comes forward, the others fade, and its compare range shows as a dashed line read at the same post age.
// Built on the app's ChartContainer (recharts); colours come from NETWORK_COLOR / PAGE_COLORS.

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import { type ChartMetric, type Span, compact, dayOfMonth, fd, fr, int, niceStep } from "./insights-model";

export type ChartGroup = {
  key: string;
  label: string;
  color: string;
  /** null = the network gives no numbers for it. */
  vals: (number | null)[] | null;
  /** The compare range, same post age; null when there's nothing to compare. */
  cmp: (number | null)[] | null;
};

export function TimeChart({ groups, span, metric, focus, className }: { groups: ChartGroup[]; span: Span; metric: ChartMetric; focus: string | null; className?: string }) {
  const B = span.B;
  const n = Math.ceil(span.L / B);
  const starts = Array.from({ length: n }, (_, i) => span.s + i * B);
  const shown = groups.filter((g) => g.vals);
  const fg = focus ? shown.find((g) => g.key === focus) : undefined;

  // The axis fits the focused line (and its dashed one), or every line. Followers don't start at 0: the level matters.
  const pool = (fg ? [fg.vals!, fg.cmp ?? []] : shown.map((g) => g.vals!)).flat().filter((v): v is number => v !== null);
  let mx = Math.max(1, ...pool);
  let mn = 0;
  if (metric === "followers" && pool.length) {
    mn = Math.min(...pool);
    const pad = (mx - mn) * 0.15 || mx * 0.02;
    mn = Math.max(0, mn - pad);
    mx += pad;
  }
  const step = niceStep((mx - mn) / 4);
  mn = Math.floor(mn / step) * step;
  mx = Math.ceil(mx / step) * step;
  const ticks = Array.from({ length: Math.round((mx - mn) / step) + 1 }, (_, i) => mn + i * step);

  const every = Math.max(1, Math.ceil(n / 14));
  const tickLabel = (d: number, i: number) => (i % every ? "" : B === 1 ? (i === 0 || dayOfMonth(d) === 1 ? fd(d) : String(dayOfMonth(d))) : fd(d));
  const data = starts.map((d, i) => ({
    x: tickLabel(d, i),
    i,
    ...Object.fromEntries(shown.flatMap((g) => [[`v_${g.key}`, g.vals![i]], [`c_${g.key}`, g.cmp?.[i] ?? null]])),
  }));
  const config: ChartConfig = Object.fromEntries(shown.map((g) => [`v_${g.key}`, { label: g.label, color: g.color }]));
  const order = fg ? [...shown.filter((g) => g !== fg), fg] : shown;
  const per = metric === "followers" ? "" : " so far";
  const range = (a: number, b: number) => (B === 1 ? fd(a) : fr(a, b));

  return (
    <ChartContainer config={config} className={cn("aspect-auto w-full", className)}>
      <LineChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="x" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
        <YAxis tickLine={false} axisLine={false} width={44} domain={[mn, mx]} ticks={ticks} allowDataOverflow tickFormatter={compact} />
        <ChartTooltip
          cursor={{ strokeDasharray: "2 3" }}
          content={({ active, payload }) => {
            const i = (payload?.[0]?.payload as { i?: number } | undefined)?.i;
            if (!active || i === undefined) return null;
            const a = starts[i];
            const ca = span.cs + i * B;
            const list = fg ? [fg] : groups;
            return (
              <div className="grid min-w-40 gap-1 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
                <span className="font-medium">{range(a, Math.min(a + B - 1, span.e))}</span>
                {list.map((g) => (
                  <span key={g.key} className="flex items-center gap-1.5 tabular-nums">
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-(--dot)" style={{ "--dot": g.color } as React.CSSProperties} />
                    <span className="text-muted-foreground">{g.label}</span>
                    <span className="ml-auto pl-3 font-medium">{!g.vals ? "Not provided" : g.vals[i] === null ? "–" : `${int(g.vals[i]!)}${per}`}</span>
                  </span>
                ))}
                {fg?.cmp && (
                  <span className="text-muted-foreground tabular-nums">
                    {range(ca, Math.min(ca + B - 1, span.ce))}: {fg.cmp[i] === null ? "–" : int(fg.cmp[i]!)}
                  </span>
                )}
              </div>
            );
          }}
        />
        {fg?.cmp && <Line dataKey={`c_${fg.key}`} stroke={fg.color} strokeWidth={1.8} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} />}
        {order.map((g) => {
          const faded = fg && g !== fg;
          return (
            <Line
              key={g.key}
              dataKey={`v_${g.key}`}
              stroke={g.color}
              strokeOpacity={faded ? 0.22 : 1}
              strokeWidth={fg === g ? 2.6 : 1.8}
              dot={false}
              activeDot={faded ? false : { r: 3 }}
              isAnimationActive={false}
            />
          );
        })}
      </LineChart>
    </ChartContainer>
  );
}
