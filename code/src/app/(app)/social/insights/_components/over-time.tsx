"use client";

// "Over time" (prototype 2026-12-10): one line per network, or per page with one network picked. Seen and
// Interactions are running totals by the day each post went out; Followers is the count each day. A legend chip
// focuses its line and brings its compare range as a dashed line, read at the same post age. Pages that stopped during
// the period stay out of the dashed line (designer 2026-12-10), so it compares like with like.

import { ChartCard } from "@/components/saella/chart-card";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { INSIGHT_NETWORKS, NETWORK_STATS, type InsightNetwork } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { brand } from "../../_components/rules";
import { type ChartMetric, type Page, type Span, seriesOf, stopped } from "./insights-model";
import { NETWORK_COLOR, PAGE_COLORS } from "./insights-parts";
import { type ChartGroup, TimeChart } from "./time-chart";

const METRICS: { value: ChartMetric; label: string }[] = [
  { value: "seen", label: "Seen" },
  { value: "inter", label: "Interactions" },
  { value: "followers", label: "Followers" },
];

/** The dashed line's points: pages still connected and already there in the compare range. */
export function compareSeries(pages: Page[], metric: ChartMetric, S: Span) {
  const kept = pages.filter((p) => !stopped(p, S) && p.conn <= S.ce);
  return S.on && kept.length ? seriesOf(kept, metric, S.cs, S.ce, S.B, metric === "followers" ? undefined : S.s) : null;
}

export function OverTime({
  pages,
  net,
  span: S,
  metric,
  onMetric,
  focus,
  onFocus,
}: {
  pages: Page[];
  net: InsightNetwork | null;
  span: Span;
  metric: ChartMetric;
  onMetric: (m: ChartMetric) => void;
  focus: string | null;
  onFocus: (key: string | null) => void;
}) {
  const word = (n: InsightNetwork) => (metric === "seen" ? NETWORK_STATS[n].term : metric === "inter" ? "Interactions" : "Followers");
  const sets: { key: string; label: string; color: string; pages: Page[] }[] = net
    ? pages.map((p, i) => ({ key: String(p.accountId), label: p.account.name, color: PAGE_COLORS[i % PAGE_COLORS.length], pages: [p] }))
    : INSIGHT_NETWORKS.filter((n) => pages.some((p) => p.network === n)).map((n) => ({ key: n, label: `${brand(n)} · ${word(n)}`, color: NETWORK_COLOR[n], pages: pages.filter((p) => p.network === n) }));
  const groups: ChartGroup[] = sets.map((g) => ({ ...g, vals: seriesOf(g.pages, metric, S.s, S.e, S.B), cmp: compareSeries(g.pages, metric, S) }));
  const fg = focus ? groups.find((g) => g.key === focus && g.vals) : undefined;
  const unit = S.B === 1 ? "day" : S.B === 7 ? "week" : "month";
  const how = metric === "followers" ? `Followers at the end of each ${unit}` : "Running total, by the day each post went out";

  return (
    <ChartCard
      title="Over time"
      action={
        <ToggleGroup type="single" variant="outline" size="sm" aria-label="Number to show" value={metric} onValueChange={(v) => v && onMetric(v as ChartMetric)}>
          {METRICS.map((m) => (
            <ToggleGroupItem key={m.value} value={m.value}>
              {m.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Focus a line">
          {groups.map((g) => {
            const on = fg?.key === g.key;
            const chip = (
              <Button
                key={g.key}
                variant="outline"
                size="sm"
                aria-pressed={on}
                disabled={!g.vals}
                onClick={() => onFocus(on ? null : g.key)}
                className={cn("rounded-full font-normal text-muted-foreground hover:text-foreground", on && "border-foreground font-medium text-foreground ring-1 ring-foreground")}
              >
                <span aria-hidden className="size-2.5 rounded-full bg-(--dot)" style={{ "--dot": g.color } as React.CSSProperties} />
                {g.label}
              </Button>
            );
            // A line the network gives no numbers for can't be focused; say why.
            return g.vals ? (
              chip
            ) : (
              <Hint key={g.key} label="Not provided">
                <span tabIndex={0} className="rounded-full">
                  {chip}
                </span>
              </Hint>
            );
          })}
        </div>
        {groups.some((g) => g.vals) ? (
          <TimeChart groups={groups} span={S} metric={metric} focus={fg?.key ?? null} className="h-64" />
        ) : (
          <p className="flex h-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">{net ? `${brand(net)} isn't sharing numbers` : "No numbers yet"}</p>
        )}
        {/* One line: what the dashed line is (when there is one), and how the lines count. */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          {fg?.cmp ? (
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="w-4 border-t-2 border-dashed border-(--dot)" style={{ "--dot": fg.color } as React.CSSProperties} />
              {metric === "followers" ? "Compare range" : "Compare range, same post age"}
            </span>
          ) : fg && S.on ? (
            <span>No data to compare</span>
          ) : null}
          <span className="ml-auto">{how}</span>
        </div>
      </div>
    </ChartCard>
  );
}
