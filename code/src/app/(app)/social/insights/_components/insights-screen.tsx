"use client";

// Social › Insights (PRD Social US-SOC-M; design "L1" approved by the designer, PATTERNS.md 9.26). "How did my posts
// do, and where?" Top to bottom:
//   1. Sticky header: title, the dates (one button: range, Compare), the network.
//   2. One card (designer sketch "A", 2026-12-17): five KPI tabs on top (with Compare on, a chip each; the compare side
//      counts only pages that were there for both, B1); the picked tab (&metric=) is the chart below,
//      "<Metric> over time": one line per network (one network: per page).
//   4. By network (All networks only), then Top posts and Top collections.
//   5. One network picked: its table (Pages / Accounts / Posts).
// All numbers come from insights-model.ts (one source, PATTERNS.md 9.7).
// URL: ?per=month|quarter|custom (&from=&to=) &cmp=off|prev|year|custom (&cfrom=) &net= &metric= &tab= &demo=new|few|lastyear|nostats

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { InfoIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { INSIGHT_DEMOS, dayNum, insightData, isoOf, type InsightDemo, type InsightNetwork } from "@/lib/mock/social-insights";
import { useSocial } from "@/lib/mock/social-store";
import { usePageScrolled } from "@/lib/use-page-scrolled";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { DatePicker } from "./date-picker";
import {
  type CmpMode,
  type KpiMetric,
  type Page,
  type Per,
  type RangePick,
  INSIGHT_NETWORKS,
  KPI_METRICS,
  LAST_DAY,
  NETWORK_STATS,
  NET_NAME,
  isUnit,
  spanOf,
  topCollections,
  unitRg,
  vsLabel,
  yi,
} from "./insights-model";
import { NETWORK_COLOR, PAGE_COLORS, npWhy } from "./insights-parts";
import { InsightsSheet, type SheetState } from "./insights-sheets";
import { InsightsTable, type TableTab, tabsOf } from "./insights-table";
import { KpiTabs, LeftOut } from "./kpi-cards";
import { NetworkCards } from "./network-cards";
import { OverTime, type LineGroup } from "./over-time";
import { TopCollectionsCard, TopPostsCard } from "./top-lists";

const PERS: Per[] = ["month", "quarter", "custom"];
const CMPS: CmpMode[] = ["off", "prev", "year", "custom"];
/** What each demo state opens with (a thin month compares; last year compares a year back). */
const cmpFor = (d: InsightDemo): CmpMode => (d === "lastyear" ? "year" : d === "few" ? "prev" : "off");

/** The dates from the URL: a month (this month by default), a quarter, or a range of up to a year. */
function pickOf(params: URLSearchParams, demo: InsightDemo): RangePick {
  const per = PERS.includes(params.get("per") as Per) ? (params.get("per") as Per) : "month";
  const cmp = CMPS.includes(params.get("cmp") as CmpMode) ? (params.get("cmp") as CmpMode) : cmpFor(demo);
  const day = (k: string) => {
    const v = params.get(k);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? dayNum(v) : null;
  };
  const from = day("from");
  const to = day("to");
  const cfrom = day("cfrom");
  if (isUnit(per) && from !== null && from <= LAST_DAY) {
    const r = unitRg(per, ...yi(per, from));
    return { per, s: r.s, e: r.e, cmp, cs: cmp === "custom" ? cfrom : null };
  }
  if (per === "custom" && from !== null && to !== null && from <= to) {
    const e = Math.min(to, LAST_DAY);
    return { per, s: Math.max(from, e - 364), e, cmp, cs: cmp === "custom" ? cfrom : null };
  }
  // This month (no dates in the URL): a custom compare keeps its start when it comes before; otherwise the previous month.
  const r = unitRg("month", ...yi("month", LAST_DAY));
  const keep = cmp === "custom" && cfrom !== null && cfrom < r.s;
  return { per: "month", s: r.s, e: r.e, cmp: cmp === "custom" && !keep ? "prev" : cmp, cs: keep ? cfrom : null };
}

const isThisMonth = (p: RangePick) => p.per === "month" && p.e === LAST_DAY;

export function InsightsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { accounts, collections } = useSocial();
  const scrolled = usePageScrolled();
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

  const demo = (INSIGHT_DEMOS as readonly string[]).includes(params.get("demo") ?? "") ? (params.get("demo") as InsightDemo) : null;
  const data = insightData(demo);
  // Pages with their live accounts: a reconnect on another screen shows here at once.
  const all: Page[] = data.pages.flatMap((p) => {
    const account = accounts.find((a) => a.id === p.accountId);
    return account ? [{ ...p, account }] : [];
  });
  // Only networks with a page (A11): a network with none isn't shown, it isn't "no stats".
  const networks = INSIGHT_NETWORKS.filter((n) => all.some((p) => p.network === n));
  const netParam = params.get("net") ?? (demo === "nostats" ? "tiktok" : null);
  const net = netParam && networks.includes(netParam as InsightNetwork) ? (netParam as InsightNetwork) : null;
  const pages = net ? all.filter((p) => p.network === net) : all;

  const pick = pickOf(params, demo);
  const S = spanOf(pick, pages);
  const metric: KpiMetric = KPI_METRICS.some((m) => m.key === params.get("metric")) ? (params.get("metric") as KpiMetric) : "views";
  const tabParam = params.get("tab") as TableTab | null;
  const tab: TableTab = net && tabsOf(net).some((t) => t.v === tabParam) ? tabParam! : "pages";

  const pickNetwork = (n: InsightNetwork | null) => {
    setFocus(null);
    setParams({ net: n ?? (demo === "nostats" ? "all" : null), tab: null });
  };
  const apply = (p: RangePick) =>
    setParams({
      // This month is the default: no dates in the URL.
      per: isThisMonth(p) ? null : p.per,
      from: isThisMonth(p) ? null : isoOf(p.s),
      to: p.per === "custom" ? isoOf(p.e) : null,
      cmp: p.cmp === cmpFor(demo) ? null : p.cmp,
      cfrom: p.cmp === "custom" && p.cs !== null ? isoOf(p.cs) : null,
    });

  // A network (or a page) left out of the totals when it shares no stats (B8: the name comes from the data).
  const left = net ? [] : networks.filter((n) => all.filter((p) => p.network === n).every((p) => !p.stats));
  const groups: LineGroup[] = net
    ? pages.map((p, i) => ({ key: String(p.accountId), label: p.account.name, color: PAGE_COLORS[i % PAGE_COLORS.length], pages: [p], why: p.stats ? undefined : npWhy(p) }))
    : networks.map((n) => {
        const ps = all.filter((p) => p.network === n);
        return { key: n, label: NET_NAME[n], color: NETWORK_COLOR[n], pages: ps, why: ps.every((p) => !p.stats) ? npWhy(ps[0]) : undefined };
      });
  const word = !net ? "accounts" : NETWORK_STATS[net].unit === "Page" ? "Pages" : "accounts";

  return (
    <>
      {/* The background also covers the page padding on both sides (a shadow, so the line stays flush with the cards):
          what scrolls under it never shows past its edges. */}
      <div
        className={cn(
          "sticky top-0 z-20 -mt-4 border-b bg-background pt-4 pb-5 shadow-[-1.5rem_0_0_var(--background),1.5rem_0_0_var(--background)] transition-colors md:-mt-4 md:pt-4",
          !scrolled && "border-transparent"
        )}
      >
        <PageHeader title="Insights" description="See how your posts did and which pages need you." actions={<DatePicker pick={pick} pages={pages} first={data.first} onApply={apply} />}>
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
                  {NET_NAME[n]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </PageHeader>
      </div>

      {S.noData && (
        <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground">
          <InfoIcon aria-hidden className="size-4 shrink-0" />
          Nothing to compare: no data for that range.
          {pick.cmp !== "prev" && (
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => apply({ ...pick, cmp: "prev", cs: null })}>
              Compare to previous period
            </Button>
          )}
        </div>
      )}

      <OverTime
        groups={groups}
        span={S}
        metric={metric}
        onMetric={(m) => setParams({ metric: m === "views" ? null : m })}
        tabs={<KpiTabs pages={pages} span={S} word={word} />}
        period={S.on ? `% vs ${vsLabel(pick, S)}` : undefined}
        note={<LeftOut left={left} />}
        focus={focus}
        onFocus={setFocus}
        empty={net ? `${NET_NAME[net]} isn't sharing stats` : undefined}
      />

      {!net && (
        <NetworkCards
          pages={all}
          networks={networks}
          span={S}
          onNetwork={(n) => {
            pickNetwork(n);
            document.getElementById("page-content")?.scrollTo({ top: 0 });
          }}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TopPostsCard pages={pages} networks={networks} net={net} span={S} onPost={(x) => setSheet({ type: "post", id: x.t.id })} />
        <TopCollectionsCard
          rows={topCollections(pages, S, collections)}
          span={S}
          onOpen={(id) => setSheet({ type: "col", id })}
          empty={pages.length && pages.every((p) => !p.stats) ? npWhy(pages[0]) : undefined}
        />
      </div>

      {net && (
        <InsightsTable
          pages={pages}
          net={net}
          span={S}
          tab={tab}
          onTab={(t) => setParams({ tab: t === "pages" ? null : t })}
          onPage={(p) => setSheet({ type: "page", id: p.accountId })}
          onPost={(t) => setSheet({ type: "post", id: t.id })}
          activePage={sheet?.type === "page" ? sheet.id : null}
          activePost={sheet?.type === "post" ? sheet.id : null}
        />
      )}

      <InsightsSheet state={sheet} data={data} all={all} pages={pages} net={net} span={S} collections={collections} onState={setSheet} />
    </>
  );
}
