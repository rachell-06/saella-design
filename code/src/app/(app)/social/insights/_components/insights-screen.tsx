"use client";

// Social › Insights (PRD-12 US-SOC-M; prototype approved by the designer 2026-12-10, PATTERNS.md 9.26). "How did my posts
// do, and which page needs me?" Top to bottom:
//   1. Period, Compare to (previous period / same period last year / custom with the period's length / Off) and the
//      network. The compare range is printed once, under the controls.
//   2. Five KPIs: Saella's own counts, the same on every network, so they add up. Reply is the page's one orange button.
//   3. Seen, by network: each network in its own words, never added across networks (AC-SOC-M-03).
//   4. Over time, one line per network; a focused line shows its compare range dashed, at the same post age.
//   5. Pages / Posts.
// All numbers come from insights-model.ts (one source, PATTERNS.md 9.7). URL: ?window=7|30|90|range (&from=&to=)
// &cmp=year|custom|off (&cfrom=) &net=instagram &metric=inter|followers &tab=posts.

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { InfoIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { PeriodPicker } from "@/components/saella/period-picker";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { NOW, TODAY } from "@/lib/mock/constants";
import { INSIGHT_NETWORKS, INSIGHT_PAGES, LAST_DAY, NETWORK_STATS, dayNum, isoOf, type InsightNetwork } from "@/lib/mock/social-insights";
import { useSocial } from "@/lib/mock/social-store";
import { NetworkIcon } from "../../_components/network-icon";
import { brand } from "../../_components/rules";
import { type ChartMetric, type CompareMode, type Page, MIN_POSTS, change, duration, fr, int, pct0, spanOf, sum } from "./insights-model";
import { ComparePicker } from "./compare-picker";
import { InsightsSheet, type SheetState } from "./insights-sheets";
import { InsightsTable, type TableTab } from "./insights-table";
import { NetworkCards } from "./network-cards";
import { OverTime } from "./over-time";

const PRESETS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];
const MODES: CompareMode[] = ["prev", "year", "custom", "off"];
const METRICS: ChartMetric[] = ["seen", "inter", "followers"];
const NOW_MS = Date.parse(NOW);

export function InsightsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { accounts, inbox } = useSocial();
  const [focus, setFocus] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);

  function setParams(next: Record<string, string | null>) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }

  // Pages with their live accounts: a reconnect on another screen shows here at once.
  const all: Page[] = INSIGHT_PAGES.flatMap((p) => {
    const account = accounts.find((a) => a.id === p.accountId);
    return account ? [{ ...p, account }] : [];
  });
  const networks = INSIGHT_NETWORKS.filter((n) => all.some((p) => p.network === n));
  const netParam = params.get("net") as InsightNetwork | null;
  const net = netParam && networks.includes(netParam) ? netParam : null;
  const pages = net ? all.filter((p) => p.network === net) : all;

  // Period: a preset ending today, or a custom range up to a year.
  const win = params.get("window");
  const from = params.get("from");
  const to = params.get("to");
  const custom = win === "range" && from && to && from <= to;
  const days = PRESETS.some((p) => p.value === win) ? Number(win) : 30;
  const e = custom ? Math.min(dayNum(to), LAST_DAY) : LAST_DAY;
  const s = custom ? Math.max(dayNum(from), e - 365) : LAST_DAY - days + 1;
  const mode: CompareMode = MODES.includes(params.get("cmp") as CompareMode) ? (params.get("cmp") as CompareMode) : "prev";
  const cfrom = params.get("cfrom");
  const S = spanOf(s, e, mode, cfrom ? dayNum(cfrom) : null, pages);
  const metric: ChartMetric = METRICS.includes(params.get("metric") as ChartMetric) ? (params.get("metric") as ChartMetric) : "seen";
  const tab: TableTab = params.get("tab") === "posts" ? "posts" : "pages";

  const openPage = (p: Page) => setSheet({ type: "page", id: p.accountId });
  const openPost = (id: string) => setSheet({ type: "post", id });
  const pickNetwork = (n: InsightNetwork | null) => {
    setFocus(null);
    setParams({ net: n });
  };

  return (
    <>
      <PageHeader
        title="Insights"
        actions={
          <div className="flex flex-col items-end gap-1">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <PeriodPicker
                presets={PRESETS}
                value={custom ? "range" : String(days)}
                from={custom ? isoOf(s) : null}
                to={custom ? isoOf(e) : null}
                label={custom ? fr(s, e) : `Last ${days} days`}
                today={TODAY}
                maxDays={366}
                className="w-44"
                onPreset={(v) => setParams({ window: v === "30" ? null : v, from: null, to: null })}
                onRange={(f, t) => setParams({ window: "range", from: f, to: t })}
              />
              <span className="text-sm text-muted-foreground">Compare to</span>
              <ComparePicker
                mode={mode}
                span={S}
                onMode={(m) => setParams({ cmp: m === "prev" ? null : m, cfrom: null })}
                onCustom={(start) => setParams({ cmp: "custom", cfrom: isoOf(start) })}
              />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {fr(S.s, S.e)}
              {S.on && ` · vs ${fr(S.cs, S.ce)}`}
            </p>
          </div>
        }
      >
        {networks.length > 1 && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Network"
            className="mt-2"
            value={net ?? "all"}
            onValueChange={(v) => v && pickNetwork(v === "all" ? null : (v as InsightNetwork))}
          >
            <ToggleGroupItem value="all">All networks</ToggleGroupItem>
            {networks.map((n) => (
              <ToggleGroupItem key={n} value={n}>
                <NetworkIcon network={n} size={16} />
                {brand(n)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </PageHeader>

      {S.noData && (
        <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground">
          <InfoIcon aria-hidden className="size-4 shrink-0" />
          Nothing to compare: no numbers for that range.
          {mode !== "prev" && (
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => setParams({ cmp: null, cfrom: null })}>
              Compare to previous period
            </Button>
          )}
        </div>
      )}

      <Kpis pages={pages} span={S} net={net} inbox={inbox} />

      <NetworkCards pages={pages} networks={networks} net={net} span={S} onNetwork={(n) => pickNetwork(n)} onPage={openPage} />

      <OverTime
        pages={pages}
        net={net}
        span={S}
        metric={metric}
        onMetric={(m) => setParams({ metric: m === "seen" ? null : m })}
        focus={focus}
        onFocus={setFocus}
      />

      <InsightsTable
        pages={pages}
        net={net}
        span={S}
        tab={tab}
        onTab={(t) => setParams({ tab: t === "pages" ? null : t })}
        onPage={openPage}
        onPost={openPost}
        activePage={sheet?.type === "page" ? sheet.id : null}
        activePost={sheet?.type === "post" ? sheet.id : null}
      />

      <InsightsSheet state={sheet} pages={all} span={S} onOpen={setSheet} />
    </>
  );
}

/** Saella's own counts: posts sent and replies. Counts compare only from 20 posts in the compare range ("was N"
 *  below that); "Didn't go out" always reads "was N"; a rate reads "was x%". */
function Kpis({ pages, span: S, net, inbox }: { pages: Page[]; span: ReturnType<typeof spanOf>; net: InsightNetwork | null; inbox: ReturnType<typeof useSocial>["inbox"] }) {
  const cur = sum(pages, S.s, S.e);
  const cmp = S.on ? sum(pages, S.cs, S.ce) : null;
  const netQ = net ? `&net=${net}` : "";
  const postsNote = cmp ? (cmp.posts >= MIN_POSTS && cur.posts >= MIN_POSTS ?`${change(cur.posts, cmp.posts)} · was ${int(cmp.posts)}` : `was ${int(cmp.posts)}`) : undefined;
  const onlyNoInbox = pages.length > 0 && pages.every((p) => !NETWORK_STATS[p.network].inbox);

  // Waiting right now (not tied to the dates): the open questions in Inbox for these pages.
  const ids = new Set(pages.map((p) => p.accountId));
  const waiting = inbox.filter((m) => m.status === "open" && m.asks && !m.spam && ids.has(m.accountId));
  const oldest = waiting.length ? Math.max(...waiting.map((m) => Math.floor((NOW_MS - Date.parse(m.at)) / 86_400_000))) : 0;

  const rate = cur.need ? cur.rep / cur.need : null;
  const crate = cmp && cmp.need >= MIN_POSTS ? cmp.rep / cmp.need : null;
  const time = cur.rep ? cur.mins / cur.rep : null;
  const ctime = cmp?.rep ? cmp.mins / cmp.rep : null;
  const timeNote =
    time !== null && ctime !== null ? `${change(time, ctime) === "About the same" ? "About the same" : time < ctime ? "faster" : "slower"} · was ${duration(ctime)}` : undefined;

  return (
    <KpiStrip>
      <KpiStripItem label="Posts sent" value={int(cur.posts)} note={postsNote} detail="Each page counts once" href={`/social/posts?status=published${netQ}`} hrefLabel="See posts sent" />
      <KpiStripItem
        label="Didn't go out"
        value={int(cur.failed)}
        note={cmp ? `was ${int(cmp.failed)}` : undefined}
        detail={`${int(cur.failed)} of ${int(cur.posts + cur.failed)} tried`}
        action={
          cur.failed > 0 ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/social/posts?status=failed${netQ}`}>See posts</Link>
            </Button>
          ) : undefined
        }
      />
      {onlyNoInbox ? (
        <>
          <KpiStripItem label="Replied" value="Not provided" muted note="TikTok replies aren't in Inbox" />
          <KpiStripItem label="Reply time" value="Not provided" muted />
          <KpiStripItem label="Waiting for a reply" value="Not provided" muted />
        </>
      ) : (
        <>
          <KpiStripItem
            label="Replied"
            value={rate === null ? undefined : pct0(rate)}
            muted={cur.need > 0 && cur.need < MIN_POSTS}
            note={cur.need ? `${int(cur.rep)}/${int(cur.need)}${crate !== null ? ` · was ${pct0(crate)}` : ""}` : "Nothing to reply to"}
            detail={cur.noInbox ? "TikTok not counted: no Inbox" : undefined}
            href="/social/inbox"
            hrefLabel="Open Inbox"
          />
          <KpiStripItem label="Reply time" value={time === null ? undefined : duration(time)} note={timeNote} detail="Average time to first reply" />
          <KpiStripItem
            label="Waiting for a reply"
            value={int(waiting.length)}
            note={waiting.length ? `oldest ${oldest} day${oldest === 1 ? "" : "s"}` : undefined}
            detail="Right now, not tied to the dates"
            action={
              waiting.length > 0 ? (
                <Button size="sm" asChild>
                  <Link href="/social/inbox">Reply</Link>
                </Button>
              ) : undefined
            }
          />
        </>
      )}
    </KpiStrip>
  );
}
