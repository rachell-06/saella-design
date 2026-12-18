"use client";

// The five KPIs as the tab row on top of the chart card (designer sketch "A", 2026-12-17): Views · Reactions ·
// Comments · Shares · Followers. Each tab is a Radix tab (arrow keys move between them); the picked one is the chart's
// metric (&metric= in the URL). A tab: small icon + label, then the number with, when Compare is on, a chip "▲ 8%"
// (the same change as before, its % only; the difference and the compare number are on hover). Picked: ink bar at the
// bottom, ink text. No orange.
// All networks adds the networks up (designer-approved; AC-SOC-M-03 still open with the PO, decisions.md "Chưa chốt").
// A network that isn't sharing stats is left out, said once under the chart title (B8). Pages left out of a compare
// ("8 of 11 accounts") are named in the chip's tip only.

import { InfoIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Badge } from "@/components/ui/badge";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { InsightNetwork } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { type KpiMetric, type Page, type Pill, type Span, KPI_METRICS, NET_NAME, int, kpiOf, netNum } from "./insights-model";
import { METRIC_ICON, NotProvided } from "./insights-parts";

/** The chip: "▲ 98 (8%)" shows as "▲ 8%"; a change with no % ("▲ 57" followers, "0%") stays as it is. */
const chipText = (t: string) => {
  const m = /^(\S+) .*\(([^)]+)\)$/.exec(t);
  return m ? `${m[1]} ${m[2]}` : t;
};

function KpiChip({ pill }: { pill: Pill }) {
  const isChg = "chg" in pill;
  const variant = !isChg ? "secondary" : pill.chg.tone === "up" ? "success" : pill.chg.tone === "down" ? "destructive" : "secondary";
  const text = isChg ? chipText(pill.chg.text) : pill.note;
  // The tip names what the % hides: "▲ 98 (8%)" and the compare side.
  const tip = isChg ? [text !== pill.chg.text ? pill.chg.text : "", pill.tip].filter(Boolean).join(" · ") : pill.tip;
  return (
    <Hint label={tip || undefined}>
      <Badge variant={variant} className="h-auto max-w-full whitespace-normal tabular-nums">
        {text}
      </Badge>
    </Hint>
  );
}

export function KpiTabs({ pages, span: S, word }: { pages: Page[]; span: Span; word: string }) {
  const K = kpiOf(pages, S, word);
  const none = !K.cur.stats;
  const value = (k: KpiMetric) => {
    if (none) return null;
    if (k === "followers") return K.f ? netNum(K.f.gain) : "–";
    const v = K.cur[k];
    return v === null ? "–" : int(v);
  };
  // Followers is the net change in the range ("+312", "−12"), as the other tabs count the range; the total is on hover.
  const total = K.f ? `${int(K.f.end)} followers in total` : undefined;

  return (
    <TabsList aria-label="Totals" className="grid h-auto w-full grid-cols-2 gap-0 border-b p-0 group-data-horizontal/tabs:h-auto lg:grid-cols-5">
      {KPI_METRICS.map(({ key, label }) => {
        const v = value(key);
        const pill = key === "followers" ? K.folPill : K.pill(key);
        const Icon = METRIC_ICON[key];
        return (
          <TabsTrigger
            key={key}
            value={key}
            className={cn(
              "group/kpi h-auto flex-col items-stretch justify-start gap-1.5 rounded-none border-0 px-4 py-3 text-left font-normal whitespace-normal not-first:border-l not-first:border-border",
              "hover:bg-muted/50 focus-visible:ring-inset aria-selected:font-medium",
              "after:bg-foreground group-data-horizontal/tabs:after:-bottom-px"
            )}
          >
            <span className="flex items-center gap-1.5 text-sm">
              <Icon aria-hidden className="size-3.5" />
              {label}
            </span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {v === null ? (
                <NotProvided className="text-base" />
              ) : (
                <Hint label={key === "followers" && v !== "–" ? total : undefined}>
                  <span
                    className={cn(
                      "text-2xl leading-none font-medium tracking-tight tabular-nums",
                      v === "–" ? "text-subtle-foreground" : "text-foreground/75 group-aria-selected/kpi:text-foreground"
                    )}
                  >
                    {v}
                  </span>
                </Hint>
              )}
              {pill && v !== null && v !== "–" && <KpiChip pill={pill} />}
            </span>
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}

/** "TikTok not included": a network that isn't sharing stats is left out of the totals (B8). */
export function LeftOut({ left }: { left: InsightNetwork[] }) {
  if (!left.length) return null;
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <InfoIcon aria-hidden className="size-4 shrink-0" />
      {left.map((n) => NET_NAME[n]).join(" and ")} not included
    </p>
  );
}
