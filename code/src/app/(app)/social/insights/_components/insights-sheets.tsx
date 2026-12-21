"use client";

// Side sheets (design "L1", PATTERNS.md 9.9): post, collection and page, one frame — header, tabs, four (page: five)
// cards in the KPI cards' style, a chart with its own metric menu. Numbers match the row that opened the sheet:
// a post shows its page's numbers (Top posts show the best page, B12); a collection the Top collections row; a page
// its Pages row. A post opened from a collection or a page has Back.

import Link from "next/link";
import { ChevronLeftIcon, Clock3Icon, ExternalLinkIcon, FolderIcon, InfoIcon, MinusIcon, PlugIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Hint } from "@/components/saella/hint";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type ChartConfig, ChartContainer } from "@/components/ui/chart";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { localIso, type SocialMedia } from "@/lib/mock/social";
import { INSIGHT_NETWORKS, NETWORK_STATS, isoOf, type InsightData, type InsightNetwork, type InsightTarget } from "@/lib/mock/social-insights";
import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { PostPreview, ago } from "../../_components/post-preview";
import { NOW_MS } from "../../_components/shared";
import {
  type KpiMetric,
  type Metric,
  type Page,
  type Pill,
  type Span,
  type TopPost,
  LINKEDIN_VIEWS,
  NET_NAME,
  POST_METRICS,
  ageOf,
  clock,
  compact,
  fd,
  fr,
  int,
  kindOf,
  kpiOf,
  median,
  metricAt,
  metricOf,
  metricLabel,
  netLabel,
  plural,
  postAge,
  scaleOf,
  netNum,
  snap,
  sum,
  topPosts,
  usualOf,
  valueAt,
  yearOf,
  LAST_DAY,
} from "./insights-model";
import { METRIC_ICON, NETWORK_COLOR, NotProvided, PageAvatar, PillBadge, isOff, npWhy } from "./insights-parts";
import { LinesBlock, MetricMenu } from "./over-time";
import { PostThumb } from "./top-lists";
import { useFocusReturn } from "@/lib/use-focus-return";
import { reconnectLogin } from "../../_components/reconnect";
import { activeTab } from "../../_components/shared";

export type SheetState =
  | { type: "post"; id: string; back?: SheetState }
  | { type: "col"; id: number; tab?: string; metric?: KpiMetric; focus?: string | null }
  | { type: "page"; id: number; metric?: KpiMetric }
  | null;

const KIND = { video: "Video", photo: "Photo", photos: "Photos", text: "Text" } as const;
const hourText = (h: number) => `${h % 12 || 12} ${h >= 12 ? "PM" : "AM"}`;

export function InsightsSheet({
  state,
  data,
  all,
  pages,
  net,
  span,
  collections,
  onState,
}: {
  state: SheetState;
  data: InsightData;
  /** Every page (a post's tabs on All networks); `pages`: the ones in view. */
  all: Page[];
  pages: Page[];
  net: InsightNetwork | null;
  span: Span;
  collections: readonly { id: number; name: string }[];
  onState: (s: SheetState) => void;
}) {
  const label = state?.type === "col" ? "Collection results" : state?.type === "page" ? "Page results" : "Post results";
  // The sheet has no trigger of its own: however it closes, focus goes back to the row or card that opened it.
  const focus = useFocusReturn(activeTab);
  return (
    <Sheet open={!!state} onOpenChange={(o) => !o && onState(null)}>
      <SheetContent
        className="w-full gap-0 data-[side=right]:sm:max-w-4xl"
        aria-label={label}
        {...focus}
      >
        {state?.type === "post" && <PostBody key={state.id} state={state} data={data} all={all} net={net} onState={onState} />}
        {state?.type === "col" && <CollectionBody key={state.id} state={state} pages={pages} net={net} span={span} collections={collections} onState={onState} />}
        {state?.type === "page" && <PageBody key={state.id} state={state} all={all} span={span} onState={onState} />}
      </SheetContent>
    </Sheet>
  );
}

/** The sheets' metric row: one bordered strip, a hairline between cells (designer 2026-12-18, was a card per metric
 *  with an icon tile). The small icon sits by the label, as on the page's KPI tabs. */
const STAT_STRIP = "grid divide-x rounded-card border bg-card";

/** One cell of STAT_STRIP. */
function StatCard({ metric, label, value, pill, tip, sub, valueTip }: { metric: KpiMetric; label: string; value: string | null; pill?: Pill | null; tip?: string; sub?: string | null; valueTip?: string }) {
  const Icon = METRIC_ICON[metric];
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon aria-hidden className="size-3.5 shrink-0" />
        {label}
        {tip && (
          <Hint label={tip}>
            <InfoIcon tabIndex={0} aria-label={tip} className="size-3.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
          </Hint>
        )}
      </span>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {value === null ? (
          <NotProvided className="text-base" />
        ) : (
          <Hint label={value === "–" ? undefined : valueTip}>
            <span
              tabIndex={valueTip && value !== "–" ? 0 : undefined}
              className={cn("rounded-sm text-xl leading-tight font-medium tracking-tight tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50", value === "–" && "text-subtle-foreground")}
            >
              {value}
            </span>
          </Hint>
        )}
        {pill && value !== null && value !== "–" && <PillBadge pill={pill} />}
      </div>
      {sub && <span className="text-xs text-muted-foreground tabular-nums">{sub}</span>}
    </div>
  );
}

function SheetTabs({ value, items, onChange, label }: { value: string; items: { v: string; icon?: React.ReactNode; title: string; sub: string }[]; onChange: (v: string) => void; label: string }) {
  return (
    <Tabs value={value} onValueChange={onChange} className="shrink-0 gap-0 border-b px-6">
      <TabsList aria-label={label} className="h-auto flex-wrap justify-start gap-x-6 group-data-horizontal/tabs:h-auto">
        {items.map((x) => (
          <TabsTrigger key={x.v} value={x.v} className="h-auto flex-none gap-2 px-0 py-2.5">
            {x.icon}
            <span className="flex flex-col items-start leading-tight">
              {x.title}
              <span className="text-xs font-normal text-muted-foreground tabular-nums">{x.sub}</span>
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/** No numbers: a LinkedIn profile never has them; TikTok can be asked again. */
function NoStats({ p }: { p: Page }) {
  return (
    <Alert className="flex items-center gap-2">
      <InfoIcon className="size-4 shrink-0" />
      <AlertDescription className="flex-1">{p.profile ? "LinkedIn doesn't share stats for personal accounts." : `${NET_NAME[p.network]} isn't sharing stats for this ${NETWORK_STATS[p.network].unit.toLowerCase()}.`}</AlertDescription>
      {!p.profile && (
        <Button variant="outline" size="sm" onClick={() => toast(`${NET_NAME[p.network]} opens to allow stats. Sample only.`)}>
          Connect again
        </Button>
      )}
    </Alert>
  );
}

// ── Post
function PostBody({ state, data, all, net, onState }: { state: Extract<SheetState, { type: "post" }>; data: InsightData; all: Page[]; net: InsightNetwork | null; onState: (s: SheetState) => void }) {
  const t0 = data.target.get(state.id)!;
  const pageOf = (t: InsightTarget) => all.find((p) => p.accountId === t.accountId);
  // Tabs follow the network filter: All networks = every page it went to; one network = its pages.
  let every = (data.byPost.get(t0.post) ?? []).filter((x) => x.ok && pageOf(x));
  every.sort((a, b) => INSIGHT_NETWORKS.indexOf(pageOf(a)!.network) - INSIGHT_NETWORKS.indexOf(pageOf(b)!.network));
  if (net && every.some((x) => pageOf(x)!.network === net)) every = every.filter((x) => pageOf(x)!.network === net);
  if (!every.length) every = [t0];
  const t = every.find((x) => x.id === state.id) ?? every[0];
  const p = pageOf(t)!;
  const u = usualOf(t, p);
  const status = postAge(t, p);
  const statusText = status === "Stopped" ? `Stopped ${fd(p.disc!)} · disconnected` : status;
  const name = NET_NAME[p.network];
  const LeadIcon = !u || u.about ? MinusIcon : u.x > 1 ? TrendingUpIcon : TrendingDownIcon;
  const lead = !u ? null : u.about ? (
    <>Got about as many views as your usual {name} post.</>
  ) : u.x > 1 ? (
    <>
      Got <b className="font-semibold">{u.x.toFixed(1)}×</b> more views than your usual {name} post.
    </>
  ) : (
    <>
      Got fewer views than your usual {name} post: <b className="font-semibold">{u.x.toFixed(1)}×</b>.
    </>
  );

  return (
    <>
      <SheetHeader className="flex-row items-center gap-3 border-b p-5 pr-12">
        {state.back && (
          <Button variant="ghost" size="sm" onClick={() => onState(state.back!)}>
            <ChevronLeftIcon data-icon="inline-start" />
            Back
          </Button>
        )}
        <span className="relative shrink-0">
          <PostThumb t={t} className="size-12" />
          <NetworkIcon network={p.network} size={18} className="absolute -right-1 -bottom-1 rounded-full ring-2 ring-background" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <SheetTitle className="truncate text-lg">{t.text}</SheetTitle>
          <SheetDescription asChild>
            <div className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
              {KIND[t.kind]}
              {t.dur !== null && ` ${clock(t.dur)}`} ·{" "}
              <Hint label={WORKSPACE_TZ_LABEL}>
                <span>
                  Sent {fd(t.day, yearOf(t.day) !== yearOf(LAST_DAY))}, {hourText(t.hour)}
                </span>
              </Hint>
            </div>
          </SheetDescription>
        </div>
      </SheetHeader>
      <SheetTabs
        label="Pages"
        value={t.id}
        onChange={(id) => onState({ ...state, id })}
        items={every.map((x) => {
          const q = pageOf(x)!;
          const xv = valueAt(x, q, "seen");
          return { v: x.id, icon: <NetworkIcon network={q.network} size={18} />, title: q.account.name, sub: xv === null ? "Not provided" : plural(xv, "view") };
        })}
      />
      <div className={cn(SCROLL_SHEET_BODY, "grid grid-cols-[minmax(0,1fr)_18.75rem] items-start gap-7 p-6")}>
        <div className="flex min-w-0 flex-col gap-5">
          {!t.m ? (
            <>
              <NoStats p={p} />
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock3Icon aria-hidden className="size-4" />
                {statusText}
              </p>
            </>
          ) : (
            <>
              {/* The verdict on its own, first (designer 2026-12-18): is this post doing well for this page? The day count
                  moved onto the chart's Today line; only a disconnected page keeps a line here, the numbers stopped. */}
              {lead && (
                <section aria-label="Compared with your usual post" className="flex items-center gap-3 rounded-card bg-primary-subtle px-4 py-3">
                  <LeadIcon aria-hidden className="size-4 shrink-0 text-brand" />
                  <p className="text-base">{lead}</p>
                </section>
              )}
              {status === "Stopped" && (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Clock3Icon aria-hidden className="size-4" />
                  {statusText}
                </p>
              )}
              <div className={cn(STAT_STRIP, "grid-cols-4")}>
                {POST_METRICS.map((m) => (
                  <StatCard key={m.key} metric={m.key} label={netLabel(p.network, m.key)} tip={m.key === "views" && p.network === "linkedin" ? LINKEDIN_VIEWS : undefined} value={int(metricAt(t, p, m.key) ?? 0)} />
                ))}
              </div>
              <section className="flex flex-col gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-medium">
                  Views since it went out
                  <Hint label="Updates daily for a week, then weekly">
                    <InfoIcon tabIndex={0} aria-label="When it updates" className="size-3.5 rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
                  </Hint>
                </h3>
                <Curve t={t} p={p} usual={u?.base ?? null} />
                <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden className="h-0.5 w-4 bg-(--dot)" style={{ "--dot": NETWORK_COLOR[p.network] } as React.CSSProperties} />
                    This post
                  </span>
                  {u && (
                    <Hint label="This page's typical post, last 90 days">
                      <span tabIndex={0} className="flex items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                        <span aria-hidden className="w-4 border-t-2 border-dashed border-subtle-foreground" />
                        Your usual {name} post
                      </span>
                    </Hint>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="text-sm font-medium">Preview</h3>
          <PostPreview
            network={p.network}
            name={p.account.name}
            handle={p.account.handle}
            kind={p.account.kind}
            text={t.text}
            media={mediaOf(t)}
            metrics={t.m ? previewMetrics(t, p) : null}
            ago={ago(localIso(isoOf(t.day), `${String(t.hour).padStart(2, "0")}:00`), NOW_MS)}
            compact={p.network === "tiktok"}
          />
          <div>
            <Button variant="outline" size="sm" onClick={() => toast(`Opens the post on ${name}. Sample only.`)}>
              <ExternalLinkIcon data-icon="inline-start" />
              View on {name}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

function mediaOf(t: InsightTarget): SocialMedia[] {
  const photo = (k: number): SocialMedia => ({ kind: "image", url: `mock:photo-${k}`, width: 1080, height: 1350 });
  if (t.kind === "video") return [{ kind: "video", url: `mock:video-${t.post % 6}`, width: 1080, height: 1920, durationS: t.dur ?? 30 }];
  if (t.kind === "photos") return [photo(t.post % 6), photo((t.post + 1) % 6), photo((t.post + 2) % 6)];
  if (t.kind === "photo") return [photo(t.post % 6)];
  return [];
}
/** The post's numbers under the keys the preview reads (likes, comments, shares, reposts, saves). */
function previewMetrics(t: InsightTarget, p: Page): Record<string, number> {
  const g = (k: string) => valueAt(t, p, k) ?? 0;
  const m: Record<string, number> = { likes: metricAt(t, p, "likes") ?? 0, comments: metricAt(t, p, "comments") ?? 0, shares: metricAt(t, p, "shares") ?? 0 };
  if (p.network === "threads") m.reposts = g("reposts");
  if (p.network === "instagram") m.saves = g("saves");
  return m;
}

/** This post's views by age (frozen at day 30), against the page's usual post at each age (dashed). */
function Curve({ t, p, usual }: { t: InsightTarget; p: Page; usual: InsightTarget[] | null }) {
  const age = ageOf(t, p);
  const sa = snap(age);
  const ages = [0.04, 1, 2, 3, 4, 5, 6, 7, 14, 21, 28, 30];
  const rows = ages.map((a) => {
    const base = usual?.filter((b) => ageOf(b, p) >= a) ?? [];
    return { a, post: a <= sa || a < 1 ? valueAt(t, p, "seen", a) : null, usual: base.length ? median(base.map((b) => valueAt(b, p, "seen", a)!)) : null };
  });
  const scale = scaleOf(rows.flatMap((r) => [r.post, r.usual]));
  const config: ChartConfig = { post: { label: "This post", color: NETWORK_COLOR[p.network] }, usual: { label: "Usual", color: "var(--subtle-foreground)" } };
  const stopped = postAge(t, p) === "Stopped";
  return (
    <ChartContainer config={config} className="aspect-auto h-52 w-full" role="img" aria-label="Views since the post went out">
      <LineChart data={rows} margin={{ left: 0, right: 12, top: 14, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="a"
          type="number"
          domain={[0, 30]}
          ticks={[0, 7, 14, 21, 30]}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={(a: number) => (a === 0 ? "Sent" : `Day ${a}`)}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={44}
          domain={[0, scale.mx]}
          ticks={scale.ticks}
          tick={(q: { y?: number | string; payload: { value: number } }) => (
            <text x={0} y={q.y} dy={4} textAnchor="start" className="fill-muted-foreground text-xs tabular-nums">
              {compact(q.payload.value)}
            </text>
          )}
        />
        {age < 30 && <ReferenceLine x={age} stroke="var(--subtle-foreground)" strokeDasharray="2 3" label={{ value: stopped ? "Stopped" : `Today · Day ${Math.max(1, age)}`, position: "insideTopLeft", className: "fill-muted-foreground text-xs" }} />}
        {usual && <Line dataKey="usual" stroke="var(--subtle-foreground)" strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
        <Line dataKey="post" stroke={NETWORK_COLOR[p.network]} strokeWidth={2.4} dot={{ r: 2.5, fill: NETWORK_COLOR[p.network] }} isAnimationActive={false} connectNulls={false} />
      </LineChart>
    </ChartContainer>
  );
}

// ── Collection
function CollectionBody({
  state,
  pages,
  net,
  span: S,
  collections,
  onState,
}: {
  state: Extract<SheetState, { type: "col" }>;
  pages: Page[];
  net: InsightNetwork | null;
  span: Span;
  collections: readonly { id: number; name: string }[];
  onState: (s: SheetState) => void;
}) {
  const only = (t: InsightTarget) => t.col === state.id;
  const name = collections.find((c) => c.id === state.id)?.name ?? "Collection";
  const live = (t: InsightTarget) => only(t) && t.ok && !!t.m && t.day >= S.s && t.day <= S.e;
  const nets = INSIGHT_NETWORKS.filter((n) => pages.some((p) => p.network === n && p.targets.some(live)));
  // Tabs follow the network filter: All networks first, then each network its posts went to.
  const tabs = [...(net ? [] : [{ key: "all", pages }]), ...nets.map((n) => ({ key: n as string, pages: pages.filter((p) => p.network === n) }))].map((x) => ({ ...x, tot: sum(x.pages, S.s, S.e, { only }) }));
  const tab = tabs.find((x) => x.key === state.tab) ?? tabs[0];
  const all = tabs.find((x) => x.key === "all") ?? tab;
  const network = tab && tab.key !== "all" ? (tab.key as InsightNetwork) : null;
  const metric = (state.metric && state.metric !== "followers" ? state.metric : "views") as Metric;
  const top = tab ? topPosts(tab.pages, S, only).slice(0, 3) : [];
  const href = `/social?view=collections&open=${state.id}${network ? `&cnet=${network}` : ""}`;
  const groups = (network ? [network] : nets).map((n) => ({ key: n, label: NET_NAME[n], color: NETWORK_COLOR[n], pages: pages.filter((p) => p.network === n) }));

  return (
    <>
      <SheetHeader className="flex-row items-center gap-3 border-b p-5 pr-12">
        <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-lg border bg-primary-subtle text-primary-soft-foreground">
          <FolderIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <SheetTitle className="truncate text-lg">{name}</SheetTitle>
          <SheetDescription className="tabular-nums">
            {plural(all?.tot.n ?? 0, "post")} · {fr(S.s, S.e)}
          </SheetDescription>
        </div>
      </SheetHeader>
      {tab && (
        <SheetTabs
          label="Networks"
          value={tab.key}
          onChange={(k) => onState({ ...state, tab: k, focus: null })}
          items={tabs.map((x) => ({
            v: x.key,
            icon: x.key === "all" ? undefined : <NetworkIcon network={x.key as InsightNetwork} size={18} />,
            title: x.key === "all" ? "All networks" : NET_NAME[x.key as InsightNetwork],
            sub: plural(x.tot.views ?? 0, "view"),
          }))}
        />
      )}
      <div className={cn(SCROLL_SHEET_BODY, "flex flex-col gap-6 p-6")}>
        {!tab ? (
          <p className="text-sm text-muted-foreground">No posts went out in {fr(S.s, S.e)}</p>
        ) : (
          <>
            <div className={cn(STAT_STRIP, "grid-cols-4")}>
              {POST_METRICS.map((m) => (
                <StatCard
                  key={m.key}
                  metric={m.key}
                  // The KPI names on every tab ("Reactions", not Instagram's "Likes"), as the Top posts below (QA 2026-12-15).
                  label={m.label}
                  tip={m.key === "views" && network === "linkedin" ? LINKEDIN_VIEWS : undefined}
                  value={metricOf(tab.tot, m.key) === null ? "–" : int(metricOf(tab.tot, m.key)!)}
                />
              ))}
            </div>
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-medium">{POST_METRICS.find((m) => m.key === metric)!.label} over time</h3>
                <span className="ml-auto">
                  <MetricMenu value={metric} options={POST_METRICS} onChange={(k) => onState({ ...state, metric: k })} />
                </span>
              </div>
              <LinesBlock groups={groups} metric={metric} span={S} focus={state.focus ?? null} onFocus={(f) => onState({ ...state, focus: f })} only={only} chartClass="h-52" />
            </section>
            <SheetTopPosts rows={top} href={href} onOpen={(id) => onState({ type: "post", id, back: state })} />
          </>
        )}
      </div>
    </>
  );
}

// ── Page
function PageBody({ state, all, span: S, onState }: { state: Extract<SheetState, { type: "page" }>; all: Page[]; span: Span; onState: (s: SheetState) => void }) {
  const p = all.find((x) => x.accountId === state.id)!;
  const K = kpiOf([p], S, "pages");
  const off = isOff(p);
  const metric = state.metric ?? "views";
  const options = (["views", "likes", "comments", "shares", "followers"] as KpiMetric[]).map((k) => ({ key: k, label: metricLabel(k) }));
  const top = topPosts([p], S).slice(0, 3);
  const value = (k: KpiMetric) => {
    if (k === "followers") return K.f ? netNum(K.f.gain) : "–";
    const v = K.cur[k];
    return v === null ? "–" : int(v);
  };
  // The posts list takes up to 30 days: the last 30 of this range.
  const href = `/social?status=published&acc=${p.accountId}&range=custom&from=${isoOf(Math.max(S.s, S.e - 29))}&to=${isoOf(S.e)}`;

  return (
    <>
      <SheetHeader className="flex-row items-center gap-3 border-b p-5 pr-12">
        <PageAvatar page={p} size="lg" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <SheetTitle className="truncate text-lg">{p.account.name}</SheetTitle>
          <SheetDescription className="tabular-nums">
            {kindOf(p)} · {fr(S.s, S.e)}
          </SheetDescription>
        </div>
      </SheetHeader>
      <div className={cn(SCROLL_SHEET_BODY, "flex flex-col gap-6 p-6")}>
        {off && (
          <Alert variant="destructive" className="flex items-center gap-2">
            <PlugIcon className="size-4 shrink-0" />
            <AlertDescription className="flex-1">{p.disc !== undefined ? `Disconnected on ${fd(p.disc)}. Numbers stop there.` : "Disconnected."}</AlertDescription>
            <Button size="sm" onClick={() => reconnectLogin(p.account)}>
              Connect
            </Button>
          </Alert>
        )}
        {!p.stats ? (
          <NoStats p={p} />
        ) : (
          <>
            <div className={cn(STAT_STRIP, "grid-cols-5")}>
              {(["views", "likes", "comments", "shares", "followers"] as KpiMetric[]).map((k) => (
                <StatCard
                  key={k}
                  metric={k}
                  label={metricLabel(k)}
                  tip={k === "views" && p.network === "linkedin" ? LINKEDIN_VIEWS : undefined}
                  value={value(k)}
                  pill={k === "followers" ? K.folPill : K.pill(k)}
                  valueTip={k === "followers" && K.f ? `${int(K.f.end)} followers in total` : undefined}
                />
              ))}
            </div>
            <section className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-medium">{metricLabel(metric)} over time</h3>
                <span className="ml-auto">
                  <MetricMenu value={metric} options={options} onChange={(k) => onState({ ...state, metric: k })} />
                </span>
              </div>
              <LinesBlock
                groups={[{ key: String(p.accountId), label: p.account.name, color: NETWORK_COLOR[p.network], pages: [p] }]}
                metric={metric}
                span={S}
                focus={null}
                onFocus={() => {}}
                chartClass="h-52"
              />
            </section>
          </>
        )}
        <SheetTopPosts
          rows={top}
          href={href}
          onOpen={(id) => onState({ type: "post", id, back: state })}
          empty={!p.stats ? npWhy(p) : `No posts went out in ${fr(S.s, S.e)}`}
        />
      </div>
    </>
  );
}

const TOP_GRID = "grid grid-cols-[1.25rem_2.25rem_minmax(0,1fr)_repeat(4,4.75rem)] items-center gap-x-2.5";

/** "Top posts" in the collection and page sheets: three rows, the same columns as the screen's Top posts; "View more"
 *  opens the full list (Collections for a collection, the posts list for a page). A row opens the post sheet. */
function SheetTopPosts({ rows, href, onOpen, empty = "No posts in these dates" }: { rows: TopPost[]; href: string; onOpen: (id: string) => void; empty?: string }) {
  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-medium">Top posts</h3>
        <Button variant="ghost" size="sm" className="ml-auto" asChild>
          <Link href={href}>View more</Link>
        </Button>
      </div>
      {!rows.length ? (
        <p className="py-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          <div aria-hidden className={cn(TOP_GRID, "px-2 pb-1 text-xs text-muted-foreground")}>
            <span />
            <span />
            <span />
            <span>Views</span>
            <span>Reactions</span>
            <span>Comments</span>
            <span>Shares</span>
          </div>
          {rows.map((x, i) => (
            <Button key={x.t.id} variant="ghost" className={cn(TOP_GRID, "h-auto w-full justify-stretch px-2 py-2 text-left font-normal")} onClick={() => onOpen(x.t.id)}>
              <span className="text-center text-sm text-muted-foreground tabular-nums">{i + 1}</span>
              <PostThumb t={x.t} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{x.t.text}</span>
                <span className="text-sm text-muted-foreground tabular-nums">{fd(x.t.day)}</span>
              </span>
              {[x.views, x.likes, x.comments, x.shares].map((v, j) => (
                <span key={j} className="tabular-nums">
                  {int(v)}
                </span>
              ))}
            </Button>
          ))}
        </>
      )}
    </section>
  );
}
