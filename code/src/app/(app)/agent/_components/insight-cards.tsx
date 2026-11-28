"use client";

import { useMemo, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { resolveSpan, sentIn, sum, trend } from "@/app/(app)/overview/_components/metrics";
import { Button } from "@/components/ui/button";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { batchTitle, getBatch, recipientRows } from "@/lib/mock/batches";
import { sampleCampaigns } from "@/lib/mock/campaigns";
import { INTENTS, type ReplyIntent, withReplies } from "@/lib/mock/replies";
import { cn } from "@/lib/utils";
import { n } from "./run-model";

// "What I noticed" on the agent's start page, after Beautiful UI's InsightCards (MIT): a pager ("What I noticed 2 ‹ ›"),
// one line in the agent's words with the number in bold, a small chart that proves it, and one action that puts the
// task in the composer. Every number comes from the same batches the reports and Overview read (lib/mock/batches via
// overview/metrics), so it matches what the user finds there. Charts follow PATTERNS 9.7: a share is drawn to its exact
// value, rates only as numbers or over time, weeks with under 20 delivered left out. No autoplay: the user pages.
// Backend: the agent's scheduled look at the workspace's numbers; each insight names the query it came from.

type Insight = { key: string; prose: React.ReactNode; card: React.ReactNode; action: string; prompt: string };

const pct = (part: number, whole: number) => (whole ? (100 * part) / whole : 0);
const fmtPct = (v: number) => `${v.toFixed(1)}%`;

// ---------- 1. replies by intent: a share of a total, as a segmented bar ----------

/** Solid tones of the report's intent badges (lib/mock/replies INTENTS), so the colours match the Recipients tab. */
const INTENT_TONE: Record<ReplyIntent, string> = {
  meet: "bg-success",
  question: "bg-info",
  ooo: "bg-muted-foreground/50",
  "not-interested": "bg-warning",
  "wrong-person": "bg-muted-foreground/25",
};

function useReplies() {
  return useMemo(() => {
    const b = getBatch("b1")!;
    const replied = withReplies(b, recipientRows(b)).filter((r) => r.reply);
    const parts = INTENTS.map((i) => ({ ...i, count: replied.filter((r) => r.reply!.intent === i.value).length })).filter((p) => p.count > 0);
    return { title: batchTitle(b), id: b.id, total: replied.length, parts };
  }, []);
}

/** The bar and its legend only: the sentence above already says the number that matters. */
function RepliesCard({ data }: { data: ReturnType<typeof useReplies> }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
      {/* Each segment is its share of the replies, drawn to the exact value (PATTERNS 9.7). */}
      <div
        role="img"
        aria-label={data.parts.map((p) => `${p.label} ${n(p.count)}`).join(", ")}
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
      >
        {data.parts.map((p, i) => (
          <span
            key={p.value}
            className={cn(
              "h-full min-w-1 animate-in fade-in fill-mode-backwards duration-500 ease-emphasized first:rounded-l-full last:rounded-r-full motion-reduce:animate-none",
              INTENT_TONE[p.value]
            )}
            style={{ width: `${pct(p.count, data.total)}%`, animationDelay: `${i * 60}ms` }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {data.parts.map((p) => (
          <li key={p.value} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("size-2 rounded-full", INTENT_TONE[p.value])} />
            <span className="text-muted-foreground">{p.label}</span>
            <span className="tabular-nums">{n(p.count)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- 2. open rate by week, hotels against distributors: two lines over time ----------

const SERIES = {
  hotel: { label: "Hotel buyers", color: "var(--chart-1)" },
  distributor: { label: "Distributors", color: "var(--chart-3)" },
} as const;
type Tag = keyof typeof SERIES;

function useOpens() {
  return useMemo(() => {
    const span = resolveSpan("90");
    const list = sentIn(sampleCampaigns, span);
    const of = (tag: Tag) => list.filter((b) => b.tags.includes(tag));
    const weeks = { hotel: trend(of("hotel"), span), distributor: trend(of("distributor"), span) };
    // A week with under 20 delivered is too few to judge: left out, not drawn as 0 (PATTERNS 9.7).
    const rate = (p: { opens: number; delivered: number }) => (p.delivered >= 20 ? Number(pct(p.opens, p.delivered).toFixed(1)) : null);
    const points = weeks.hotel.map((p, i) => ({ label: p.label, tip: p.tip, hotel: rate(p), distributor: rate(weeks.distributor[i]) }));
    const avg = (tag: Tag) => {
      const t = sum(of(tag));
      return pct(t.opens, t.delivered);
    };
    return { points, hotel: avg("hotel"), distributor: avg("distributor") };
  }, []);
}

function OpensCard({ data }: { data: ReturnType<typeof useOpens> }) {
  const config = { hotel: SERIES.hotel, distributor: SERIES.distributor } satisfies ChartConfig;
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      {/* The legend only: the sentence above already gives both rates. */}
      <ul className="flex gap-4 text-sm">
        {(Object.keys(SERIES) as Tag[]).map((k) => (
          <li key={k} className="flex items-center gap-1.5 text-muted-foreground">
            <span aria-hidden className="size-2 rounded-full" style={{ background: SERIES[k].color }} />
            {SERIES[k].label}
          </li>
        ))}
      </ul>
      <ChartContainer config={config} className="aspect-auto h-36 w-full" aria-label="Open rate per week, last 3 months">
        <LineChart data={data.points} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={6} minTickGap={24} />
          <YAxis hide domain={["dataMin - 4", "dataMax + 4"]} />
          <ChartTooltip
            cursor={{ stroke: "var(--border)" }}
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(_, payload) => (payload?.[0]?.payload as { tip?: string } | undefined)?.tip}
                formatter={(v, name) => (
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="text-muted-foreground">{SERIES[name as Tag]?.label}</span>
                    <span className="font-medium tabular-nums">{fmtPct(Number(v))}</span>
                  </span>
                )}
              />
            }
          />
          {(Object.keys(SERIES) as Tag[]).map((k) => (
            // A skipped week is bridged, never drawn as 0 (as the Overview sparklines); each real week has its dot.
            <Line key={k} dataKey={k} type="linear" stroke={`var(--color-${k})`} strokeWidth={2} dot={{ r: 2, fill: `var(--color-${k})`, strokeWidth: 0 }} activeDot={{ r: 3.5 }} connectNulls isAnimationActive={false} />
          ))}
        </LineChart>
      </ChartContainer>
    </div>
  );
}

// ---------- the pager ----------

export function InsightCards({ onAsk }: { onAsk: (prompt: string) => void }) {
  const replies = useReplies();
  const opens = useOpens();
  const meet = replies.parts.find((p) => p.value === "meet")?.count ?? 0;
  const pages: Insight[] = [
    {
      key: "replies",
      prose: (
        <>
          <strong className="font-semibold tabular-nums">{n(meet)}</strong> of the {n(replies.total)} replies to “{replies.title}” want to meet.
        </>
      ),
      card: <RepliesCard data={replies} />,
      action: `Draft answers to the ${n(meet)} who want to meet`,
      prompt: `Draft answers to the ${n(meet)} hotel buyers who replied to “${replies.title}” and want to meet`,
    },
    {
      key: "opens",
      prose: (
        <>
          Hotel buyers opened <strong className="font-semibold tabular-nums">{fmtPct(opens.hotel)}</strong> of your emails in the last 3
          months, distributors <strong className="font-semibold tabular-nums">{fmtPct(opens.distributor)}</strong>.
        </>
      ),
      card: <OpensCard data={opens} />,
      action: "Rewrite the hotel intro to get more opens",
      prompt: "Rewrite “Intro – ceramics catalog” for hotel buyers so more of them open it",
    },
  ];
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const move = (d: 1 | -1) => {
    setDir(d);
    setPage((p) => (p + d + pages.length) % pages.length);
  };
  const x = pages[page];
  return (
    <section aria-label="What I noticed" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="flex items-baseline gap-1.5 text-sm">
          <span className="font-medium">What I noticed</span>
          <span className="text-muted-foreground tabular-nums">
            {page + 1} of {pages.length}
          </span>
        </h2>
        <span className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon-xs" aria-label="Previous insight" onClick={() => move(-1)}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label="Next insight" onClick={() => move(1)}>
            <ChevronRightIcon />
          </Button>
        </span>
      </div>
      {/* Pages cross-fade in the direction of travel; still under reduced motion. */}
      <div
        key={x.key}
        aria-live="polite"
        className={cn(
          "flex flex-col gap-2.5 animate-in fade-in duration-300 ease-emphasized motion-reduce:animate-none",
          dir === 1 ? "slide-in-from-right-2" : "slide-in-from-left-2"
        )}
      >
        <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">{x.prose}</p>
        {x.card}
        <Button variant="outline" size="sm" className="self-start" onClick={() => onAsk(x.prompt)}>
          {x.action}
        </Button>
      </div>
    </section>
  );
}
