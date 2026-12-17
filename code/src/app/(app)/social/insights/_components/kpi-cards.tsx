"use client";

// Five KPI cards (design "L1", Studio Admin dashboard "metric cards"): icon tile, label, big number, and with Compare on
// a pill "▲ 98 (8%)". Not clickable, no tooltips on the labels; the chart below has its own metric menu.
// All networks adds the networks up (designer-approved; AC-SOC-M-03 still open with the PO, decisions.md "Chưa chốt").
// A network that isn't sharing stats is left out, said once under the row (B8). Pages left out of a compare
// ("8 of 11 accounts") are named in the pill's tip only.

import { InfoIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { InsightNetwork } from "@/lib/mock/social-insights";
import { Hint } from "@/components/saella/hint";
import { type KpiMetric, type Page, type Span, KPI_METRICS, NET_NAME, int, kpiOf, netNum } from "./insights-model";
import { IconTile, NotProvided, PillBadge } from "./insights-parts";

export function KpiCards({ pages, span: S, word, left }: { pages: Page[]; span: Span; word: string; left: InsightNetwork[] }) {
  const K = kpiOf(pages, S, word);
  const none = !K.cur.stats;
  const value = (k: KpiMetric) => {
    if (none) return null;
    if (k === "followers") return K.f ? netNum(K.f.gain) : "–";
    const v = K.cur[k];
    return v === null ? "–" : int(v);
  };
  // Followers is the net change in the range ("+312", "−12"), as the other cards count the range; the total is on hover.
  const total = K.f ? `${int(K.f.end)} followers in total` : undefined;

  return (
    <section aria-label="Totals" className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {KPI_METRICS.map(({ key, label }) => {
          const v = value(key);
          const pill = key === "followers" ? K.folPill : K.pill(key);
          return (
            <Card key={key} className="gap-1 px-4">
              <span className="mb-2">
                <IconTile metric={key} />
              </span>
              <span className="text-sm text-muted-foreground">{label}</span>
              {/* The pill goes under the number: beside a long number ("1,814,190") it would not fit the card. */}
              <div className="flex flex-col items-start gap-1.5">
                {v === null ? (
                  <NotProvided className="text-base" />
                ) : (
                  <Hint label={key === "followers" && v !== "–" ? total : undefined}>
                    <span
                      tabIndex={key === "followers" && v !== "–" ? 0 : undefined}
                      className={`rounded-sm text-3xl leading-none font-medium tracking-tight tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${v === "–" ? "text-subtle-foreground" : ""}`}
                    >
                      {v}
                    </span>
                  </Hint>
                )}
                {pill && v !== null && v !== "–" && <PillBadge pill={pill} />}
              </div>
            </Card>
          );
        })}
      </div>
      {left.length > 0 && (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <InfoIcon aria-hidden className="size-4 shrink-0" />
          {left.map((n) => NET_NAME[n]).join(" and ")} not included
        </p>
      )}
    </section>
  );
}
