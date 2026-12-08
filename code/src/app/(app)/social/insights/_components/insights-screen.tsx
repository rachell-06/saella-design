"use client";

// Social › Insights (PRD-12 US-SOC-M; designer 2026-12-08, PATTERNS.md 9.24): "which page works best, and which needs
// me". Laid out like Overview: header with Filter (Network, Page) + period, a quiet-page alert (paused page: Turn on;
// others: New post), three KPIs, followers gained or people reached over time, and every page ranked.
//   - Never adds two networks together (AC-SOC-M-03, BR-SOC-04): the chart draws one panel per network, one line per
//     page; the KPIs are Saella's own counts (posts published, replies), the same on every network.
//   - A number the network doesn't give reads "Not provided" (AC-SOC-M-01 wording), never 0 or empty; a number with
//     nothing to count in the period stays empty (DESIGN.md §2 "Tables").
//   - KPIs, chart and table come from the same filtered pages and period (PATTERNS.md 9.7 "One source").
//   - Ranked by engagement by default, every number column sorts (AC-SOC-M-05; designer 2026-12-08). A rate from fewer
//     than MIN_ITEMS items is grey ("Too few to judge yet") and sorts last, so it never tops the ranking.
// URL: ?net=facebook,instagram &acc=11,21 &window=7|14|30|90|180|year|range (&from=&to=) &metric=reach (default: followers gained).

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ClockAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/layout/page-header";
import { ChartCard } from "@/components/saella/chart-card";
import { DataTable, type DataTableColumn } from "@/components/saella/data-table";
import { FilterChips, FilterMultiSelect, FilterPopover, type FilterChip } from "@/components/saella/filter-popover";
import { Hint } from "@/components/saella/hint";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { PeriodPicker } from "@/components/saella/period-picker";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TODAY } from "@/lib/mock/constants";
import { SUPPORTED_NETWORKS, type SocialAccount, type SocialNetwork } from "@/lib/mock/social";
import { type AccountInsights, QUIET_DAYS, accountInsights, daysAgo, followersAt, reachOver } from "@/lib/mock/social-insights";
import { socialActions, useSocial } from "@/lib/mock/social-store";
import { WINDOWS, type WindowKey, resolveSpan } from "@/lib/period";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { accountProblem } from "../../_components/reconnect";
import { brand, kindLabel } from "../../_components/rules";
import { AccountAvatar } from "../../_components/shared";

const PRESETS = WINDOWS.filter((w) => w.value !== "range");
type Metric = "gained" | "reach";
const METRICS: { value: Metric; label: string }[] = [
  { value: "gained", label: "Followers gained" },
  { value: "reach", label: "People reached" },
];
// Lines tell pages of one network apart; a panel never holds more than a few pages.
const LINE_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-6)"];

type Row = AccountInsights & { account: SocialAccount };

// ── Formatting
const int = (n: number) => n.toLocaleString("en-US");
const compact = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const pct = (part: number, whole: number, digits = 0) => `${((part / whole) * 100).toFixed(digits)}%`;
const signed = (n: number) => (n > 0 ? `+${int(n)}` : n < 0 ? `−${int(-n)}` : "0");
function duration(min: number) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest && h < 10 ? `${h} h ${rest} min` : `${h} h`;
}
/** A rate from fewer items than this is grey and sorts last (designer 2026-12-08). */
const MIN_ITEMS = 5;
const FEW = "Too few to judge yet";
const engagementOf = (r: Row) => (r.engagements === null || !r.reach || r.reach < MIN_ITEMS ? undefined : r.engagements / r.reach);
const repliedOf = (r: Row) => (r.asked && r.asked >= MIN_ITEMS && r.answered !== null ? r.answered / r.asked : undefined);
const replyTimeOf = (r: Row) => (r.answered && r.replyMinutes !== null ? r.replyMinutes / r.answered : undefined);
const publishedOf = (r: Row) => (r.tried >= MIN_ITEMS ? r.published / r.tried : undefined);

// ── Time buckets (PATTERNS.md 9.7): day up to 31 days, week (Mon–Sun) up to 120, month beyond.
type Bucket = { key: string; label: string; tip: string; end: number; days: number };
const dateOf = (d: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - d * 86_400_000);
const fmt = (date: Date, o: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-US", { timeZone: "UTC", ...o });

function bucketsOf(end: number, days: number): Bucket[] {
  const size = days <= 31 ? "day" : days <= 120 ? "week" : "month";
  const out: (Bucket & { date: Date })[] = [];
  for (let d = end + days - 1; d >= end; d--) {
    const date = dateOf(d);
    const monday = dateOf(d + ((date.getUTCDay() + 6) % 7));
    const key = size === "day" ? date.toISOString() : size === "week" ? monday.toISOString() : fmt(date, { year: "numeric", month: "2-digit" });
    const last = out[out.length - 1];
    if (last?.key === key) {
      last.end = d;
      last.days += 1;
      continue;
    }
    const start = size === "week" ? monday : date;
    out.push({
      key,
      date: start,
      end: d,
      days: 1,
      label: "",
      tip: size === "day" ? fmt(date, { weekday: "short", month: "short", day: "numeric" }) : size === "week" ? `Week of ${fmt(monday, { month: "short", day: "numeric" })}` : fmt(date, { month: "long", year: "numeric" }),
    });
  }
  // A half-width panel holds about 10 labels: name every n-th bucket; a day or week label carries its month on the
  // first one named and when the month changes ("Sep 28 Oct 1 4 7 …", PATTERNS.md 9.7).
  const step = Math.ceil(out.length / 10);
  let month = -1;
  out.forEach((b, i) => {
    if (i % step) return;
    if (size === "month") b.label = fmt(b.date, { month: "short" });
    else {
      b.label = b.date.getUTCMonth() !== month ? fmt(b.date, { month: "short", day: "numeric" }) : String(b.date.getUTCDate());
      month = b.date.getUTCMonth();
    }
  });
  return out;
}

export function InsightsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { accounts } = useSocial();

  function setParams(next: Record<string, string | null>) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }

  const shownAccounts = accounts.filter((a) => SUPPORTED_NETWORKS.includes(a.network));
  const connectedNets = SUPPORTED_NETWORKS.filter((n) => shownAccounts.some((a) => a.network === n));
  const nets = (params.get("net") ?? "").split(",").filter((n): n is SocialNetwork => connectedNets.includes(n as SocialNetwork));
  const accs = (params.get("acc") ?? "")
    .split(",")
    .map(Number)
    .filter((id) => shownAccounts.some((a) => a.id === id));
  const metric: Metric = params.get("metric") === "reach" ? "reach" : "gained";

  const windowKey: WindowKey = WINDOWS.some((w) => w.value === params.get("window")) ? (params.get("window") as WindowKey) : "30";
  const from = params.get("from");
  const to = params.get("to");
  const span = resolveSpan(windowKey, from, to);
  // The period as days back from today: it ends `end` days ago and lasts `days` days.
  const end = span.key === "range" && to ? Math.max(0, daysAgo(to)) : 0;
  const days = Math.max(1, span.days);

  const picked = shownAccounts.filter((a) => (!nets.length || nets.includes(a.network)) && (!accs.length || accs.includes(a.id)));
  const rows: Row[] = picked.map((a) => ({ ...accountInsights(a.id, end, days), account: a }));
  // Preview: ?state=many shows the table as an agency with many brands sees it (6× the pages), to see the pager.
  const tableRows: Row[] =
    params.get("state") === "many"
      ? Array.from({ length: 6 }, (_, k) =>
          rows.map((r) => ({ ...r, accountId: r.accountId * 100 + k, account: { ...r.account, name: k ? `${r.account.name} ${k + 1}` : r.account.name } })),
        ).flat()
      : rows;

  // KPIs: Saella's own counts, total part ÷ total whole (PATTERNS.md 9.7), never a network number added up.
  const tried = rows.reduce((s, r) => s + r.tried, 0);
  const published = rows.reduce((s, r) => s + r.published, 0);
  const asked = rows.reduce((s, r) => s + (r.asked ?? 0), 0);
  const answered = rows.reduce((s, r) => s + (r.answered ?? 0), 0);
  const replyMinutes = rows.reduce((s, r) => s + (r.replyMinutes ?? 0), 0);
  const quiet = rows.filter((r) => r.lastPostDaysAgo >= QUIET_DAYS).sort((a, b) => b.lastPostDaysAgo - a.lastPostDaysAgo);

  const pageLabel = (a: SocialAccount) => `${a.name} (${brand(a.network)})`;
  const chips: FilterChip[] = [
    ...nets.map((n) => ({ key: `net-${n}`, label: "Network", value: brand(n), onRemove: () => setParams({ net: nets.filter((x) => x !== n).join() }) })),
    ...accs.map((id) => {
      const a = shownAccounts.find((x) => x.id === id)!;
      return { key: `acc-${id}`, label: "Page", value: pageLabel(a), onRemove: () => setParams({ acc: accs.filter((x) => x !== id).join() }) };
    }),
  ];
  const clearAll = () => setParams({ net: null, acc: null });

  return (
    <>
      <PageHeader
        title="Insights"
        description="See which pages work best and which need you."
        actions={
          <>
            <FilterPopover count={chips.length} onClearAll={clearAll}>
              <FilterMultiSelect
                label="Network"
                placeholder="Any network"
                options={connectedNets.map(brand)}
                value={nets.map(brand)}
                onChange={(v) => setParams({ net: connectedNets.filter((n) => v.includes(brand(n))).join() })}
              />
              <FilterMultiSelect
                label="Page"
                placeholder="Any page"
                options={shownAccounts.map(pageLabel)}
                value={accs.map((id) => pageLabel(shownAccounts.find((a) => a.id === id)!))}
                onChange={(v) => setParams({ acc: shownAccounts.filter((a) => v.includes(pageLabel(a))).map((a) => a.id).join() })}
              />
            </FilterPopover>
            <PeriodPicker
              presets={PRESETS}
              value={span.key}
              from={from}
              to={to}
              label={span.key === "range" ? span.label : (WINDOWS.find((w) => w.value === span.key)?.label ?? "Last 30 days")}
              today={TODAY}
              className="w-44"
              onPreset={(v) => setParams({ window: v === "30" ? null : v, from: null, to: null })}
              onRange={(f, t) => setParams({ window: "range", from: f, to: t })}
            />
          </>
        }
      />
      <FilterChips chips={chips} onClearAll={clearAll} />

      {quiet.length > 0 && (
        // AC-SOC-M-05: a page with no post for QUIET_DAYS. One line, the way out is a new post.
        <Alert variant="warning">
          <ClockAlertIcon />
          <AlertTitle>
            {quiet.length === 1
              ? `${quiet[0].account.name} hasn't posted in ${quiet[0].lastPostDaysAgo} days`
              : `${quiet.length} pages haven't posted in ${QUIET_DAYS} days`}
          </AlertTitle>
          <AlertAction>
            {quiet.length === 1 && quiet[0].account.status === "disabled" ? (
              // A paused page can't post: switch it back on first (same words as Accounts).
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const a = quiet[0].account;
                  socialActions.updateAccount(a.id, (x) => ({ ...x, status: "active" }));
                  toast.success(`${a.name} is live again.`);
                }}
              >
                Turn on
              </Button>
            ) : (
              <Button variant="outline" size="sm" asChild>
                <Link href="/social/new">New post</Link>
              </Button>
            )}
          </AlertAction>
        </Alert>
      )}

      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No pages match these filters</EmptyTitle>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={clearAll}>
              Clear filters
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <KpiStrip>
            <KpiStripItem label="Posts published" muted={tried < MIN_ITEMS} value={tried ? pct(published, tried) : undefined} note={tried ? `${int(published)}/${int(tried)} posts` : undefined} />
            <KpiStripItem label="Replied" muted={asked < MIN_ITEMS} value={asked ? pct(answered, asked) : undefined} note={asked ? `${int(answered)}/${int(asked)} comments and messages` : undefined} />
            <KpiStripItem label="Avg. reply time" value={answered ? duration(replyMinutes / answered) : undefined} />
          </KpiStrip>

          <ChartCard
            title="Growth by page"
            action={
              // A segmented switch, as Month / Week on Posts › Schedule (designer 2026-12-08: was a toggle group).
              <Tabs value={metric} onValueChange={(v) => setParams({ metric: v === "gained" ? null : v })}>
                <TabsList variant="default" aria-label="Number to show">
                  {METRICS.map((m) => (
                    <TabsTrigger key={m.value} value={m.value}>
                      {m.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            }
          >
            <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
              {connectedNets
                .filter((n) => picked.some((a) => a.network === n))
                .map((n) => (
                  <NetworkPanel key={n} network={n} accounts={picked.filter((a) => a.network === n)} metric={metric} end={end} days={days} />
                ))}
            </div>
          </ChartCard>

          {/* Built like Overview's boards (leaderboards.tsx): one card, the title inside it, the table edge to edge. */}
          <section
            aria-labelledby="pages-heading"
            className="flex flex-col gap-3 overflow-hidden rounded-card border bg-card pt-4 [&_.group\/dt]:rounded-none [&_.group\/dt]:border-x-0 [&_.group\/dt]:border-b-0 [&_[data-slot=table-container]]:max-h-none [&_.group\/dt+div]:px-5 [&_.group\/dt+div]:pb-4"
          >
            <h2 id="pages-heading" className="px-5 font-heading text-base font-medium">
              Pages
            </h2>
            <DataTable
              label="Pages ranked"
              data={tableRows}
              columns={COLUMNS}
              getRowId={(r) => String(r.accountId)}
              initialSorting={[{ id: "engagement", desc: true }]}
              // 10 rows a page, as Posts (designer 2026-12-08); the pager shows only past 10 pages.
              pageSizeOptions={[10, 20, 50]}
            />
          </section>
        </>
      )}
    </>
  );
}

/** One network's pages over the period: one line per page, never added together (AC-SOC-M-03). */
function NetworkPanel({ network, accounts, metric, end, days }: { network: SocialNetwork; accounts: SocialAccount[]; metric: Metric; end: number; days: number }) {
  const buckets = bucketsOf(end, days);
  // New followers or people reached in each bucket, per page. Beyond 31 days both are per day, so a week or month cut
  // short by the period doesn't read as a drop. Pages the network gives no number for are left out (the table says
  // "Not provided").
  const perDay = days > 31;
  const value = (id: number, b: Bucket) => {
    let v: number | null;
    if (metric === "reach") v = reachOver(id, b.end, b.days);
    else {
      const now = followersAt(id, b.end);
      const before = followersAt(id, b.end + b.days);
      v = now === null || before === null ? null : now - before;
    }
    return v === null ? null : Math.round(v / (perDay ? b.days : 1));
  };
  const lines = accounts.filter((a) => value(a.id, buckets[0]) !== null);
  const config: ChartConfig = Object.fromEntries(lines.map((a, i) => [`a${a.id}`, { label: a.name, color: LINE_COLORS[i % LINE_COLORS.length] }]));
  const data = buckets.map((b) => ({ label: b.label, tip: b.tip, ...Object.fromEntries(lines.map((a) => [`a${a.id}`, value(a.id, b)])) }));

  return (
    // Three levels (designer 2026-12-08): the card's title, then each network in its own frame with its name a step
    // up, then the pages as a small grey legend under it.
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-col gap-1.5">
        <h3 className="flex items-center gap-2 font-medium">
          <NetworkIcon network={network} size={20} />
          {brand(network)}
        </h3>
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {lines.map((a) => (
            <li key={a.id} className="flex items-center gap-1.5">
              <span aria-hidden style={{ "--series": config[`a${a.id}`].color } as CSSProperties} className="w-3 border-t-2 border-(--series)" />
              {a.name}
            </li>
          ))}
        </ul>
      </div>
      {lines.length ? (
        <ChartContainer config={config} className="aspect-auto h-48 w-full">
          <LineChart data={data} margin={{ left: 0, right: 8, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
            <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} domain={[(min: number) => Math.min(0, min), "auto"]} tickFormatter={compact} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  indicator="line"
                  labelFormatter={(_, payload) => (payload?.[0]?.payload as { tip?: string } | undefined)?.tip}
                  formatter={(v, name) => (
                    <div className="flex w-full items-center justify-between gap-4">
                      <span className="text-muted-foreground">{config[String(name)]?.label}</span>
                      <span className="font-medium tabular-nums">
                        {metric === "gained" ? signed(Number(v)) : int(Number(v))}
                        {perDay && " a day"}
                      </span>
                    </div>
                  )}
                />
              }
            />
            {lines.map((a) => (
              <Line key={a.id} dataKey={`a${a.id}`} type="monotone" stroke={`var(--color-a${a.id})`} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ChartContainer>
      ) : (
        <p className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Not provided</p>
      )}
    </div>
  );
}

// ── Table
function NotProvided({ network }: { network: SocialNetwork }) {
  return (
    <Hint label={`${brand(network)} doesn't share this number`}>
      <span tabIndex={0} className="text-subtle-foreground outline-none focus-visible:underline">
        Not provided
      </span>
    </Hint>
  );
}

/** "93% (52)": the rate, then the count in grey (PATTERNS.md 9.7); the whole behind it on hover. Fewer than
 *  MIN_ITEMS behind it: all grey, "Too few to judge yet". */
function RateCell({ part, whole, digits = 0, hint }: { part: number; whole: number; digits?: number; hint: string }) {
  const few = whole < MIN_ITEMS;
  return (
    <Hint label={few ? FEW : hint}>
      <span tabIndex={0} className={cn("outline-none focus-visible:underline", few && "text-muted-foreground")}>
        {pct(part, whole, digits)} <span className="text-muted-foreground">({int(part)})</span>
      </span>
    </Hint>
  );
}

function HeadHint({ label, hint }: { label: string; hint: string }) {
  return (
    <Hint label={hint}>
      <span>{label}</span>
    </Hint>
  );
}

const NUM = { align: "end" } as const;

const COLUMNS: DataTableColumn<Row>[] = [
  {
    id: "page",
    header: "Page",
    accessorFn: (r) => r.account.name,
    cell: ({ row }) => {
      const a = row.original.account;
      const problem = accountProblem(a);
      return (
        <div className="flex items-center gap-3">
          <span className="relative shrink-0">
            <AccountAvatar name={a.name} kind={a.kind} size="default" />
            <NetworkIcon network={a.network} size={16} className="absolute -right-1 -bottom-1 rounded-full ring-2 ring-background" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="max-w-52 truncate font-medium" title={a.name}>
              {a.name}
            </span>
            <span className="truncate text-sm text-muted-foreground">
              {kindLabel(a.network, a.kind)}
              {problem ? (
                <span className="text-destructive-soft-foreground"> · Needs reconnecting</span>
              ) : a.status === "disabled" ? (
                " · Paused"
              ) : null}
            </span>
          </div>
        </div>
      );
    },
  },
  {
    id: "followers",
    header: "Followers",
    meta: NUM,
    accessorFn: (r) => r.followers ?? undefined,
    sortUndefined: "last",
    cell: ({ row }) => (row.original.followers === null ? <NotProvided network={row.original.network} /> : int(row.original.followers)),
  },
  {
    id: "reach",
    header: "People reached",
    meta: NUM,
    accessorFn: (r) => r.reach ?? undefined,
    sortUndefined: "last",
    cell: ({ row }) => (row.original.reach === null ? <NotProvided network={row.original.network} /> : int(row.original.reach)),
  },
  {
    id: "engagement",
    header: () => <HeadHint label="Engagement" hint="Likes, comments, shares and saves per person reached" />,
    meta: NUM,
    accessorFn: engagementOf,
    sortUndefined: "last",
    cell: ({ row }) => {
      const r = row.original;
      if (r.engagements === null) return <NotProvided network={r.network} />;
      return r.reach ? <RateCell part={r.engagements} whole={r.reach} digits={1} hint={`${int(r.engagements)} likes, comments, shares and saves`} /> : null;
    },
  },
  {
    // The rate in the cell, the speed on hover (designer 2026-12-08: "91% · 49 min" read unclear; AC-SOC-M-04 keeps both).
    id: "replied",
    header: () => <HeadHint label="Replied" hint="How many comments and messages you answered" />,
    meta: NUM,
    accessorFn: repliedOf,
    sortUndefined: "last",
    cell: ({ row }) => {
      const r = row.original;
      if (r.asked === null || r.answered === null) return <NotProvided network={r.network} />;
      if (!r.asked) return null;
      const t = replyTimeOf(r);
      const few = r.asked < MIN_ITEMS;
      return (
        <Hint label={few ? FEW : t !== undefined ? `Avg. reply time: ${duration(t)}` : `${int(r.answered)} of ${int(r.asked)} answered`}>
          <span tabIndex={0} className={cn("outline-none focus-visible:underline", few && "text-muted-foreground")}>
            {pct(r.answered, r.asked)}
          </span>
        </Hint>
      );
    },
  },
  {
    id: "published",
    header: () => <HeadHint label="Posts published" hint="Posts that went out without a problem" />,
    meta: NUM,
    accessorFn: publishedOf,
    sortUndefined: "last",
    cell: ({ row }) => {
      const r = row.original;
      return r.tried ? <RateCell part={r.published} whole={r.tried} hint={`${int(r.published)} of ${int(r.tried)} went out`} /> : null;
    },
  },
  {
    id: "messaged",
    // One line, as every other table's header (designer 2026-12-08); the full name on hover.
    header: () => (
      <Hint label="People who sent a message">
        <span tabIndex={0}>Messaged</span>
      </Hint>
    ),
    meta: NUM,
    accessorFn: (r) => r.messaged ?? undefined,
    sortUndefined: "last",
    cell: ({ row }) => (row.original.messaged === null ? <NotProvided network={row.original.network} /> : int(row.original.messaged)),
  },
];

