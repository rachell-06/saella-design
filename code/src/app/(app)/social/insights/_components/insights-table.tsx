"use client";

// One network's table (design "L1"; All networks has the cards and top lists instead). Tabs: Facebook "Pages · Posts";
// Instagram, Threads, TikTok "Accounts · Posts"; LinkedIn "Pages · Accounts · Posts" (Accounts = personal profiles,
// every number "Not provided"). Pages ranked by interaction rate (AC-SOC-M-05); a rate too thin to judge is grey and
// sorts last. Posts: 5, then "Show N more". A click on a row opens its sheet (PATTERNS.md 9.1).

import { useMemo, useState } from "react";
import { Hint } from "@/components/saella/hint";
import { DataTable, type DataTableColumn } from "@/components/saella/data-table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NETWORK_STATS, type InsightNetwork, type InsightTarget } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import {
  type Cmp,
  type Page,
  type Span,
  type Totals,
  FEW,
  MIN_POSTS,
  MIN_REPLIES,
  MIN_VIEWS,
  NET_NAME,
  chg,
  cmpOf,
  dayCounts,
  fd,
  follow,
  fr,
  int,
  interactionsOf,
  pct0,
  pct1,
  postAge,
  signed,
  sum,
  valueAt,
} from "./insights-model";
import { ChangeText, ConnectButton, GreyNote, NotProvided, PageAvatar, isOff, npWhy } from "./insights-parts";
import { PostThumb } from "./top-lists";

export type TableTab = "pages" | "accts" | "posts";
const POSTS_SHOWN = 5;
const NUM = { align: "end" } as const;

type PageRow = { p: Page; cur: Totals; f: ReturnType<typeof follow>; fc: ReturnType<typeof follow>; c: Cmp | null; rate: number | null; crate: number | null; few: boolean };
type PostRow = { t: InsightTarget; p: Page; views: number | null; rows: Record<string, number | null>; rate: number | null };

/** The tabs a network has. */
export function tabsOf(net: InsightNetwork): { v: TableTab; label: string }[] {
  const first = NETWORK_STATS[net].unit === "Page" ? "Pages" : "Accounts";
  if (net === "linkedin")
    return [
      { v: "pages", label: "Pages" },
      { v: "accts", label: "Accounts" },
      { v: "posts", label: "Posts" },
    ];
  return [
    { v: "pages", label: first },
    { v: "posts", label: "Posts" },
  ];
}

function pageRow(p: Page, S: Span): PageRow {
  const cur = sum([p], S.s, S.e);
  const c = cmpOf([p], S);
  const ok = c?.v.k === "ok";
  return {
    p,
    cur,
    f: follow([p], S.s, S.e),
    fc: S.on ? follow([p], S.cs, S.ce) : null,
    c,
    rate: cur.views ? (cur.inter ?? 0) / cur.views : null,
    crate: ok && c!.b!.views ? (c!.b!.inter ?? 0) / c!.b!.views : null,
    few: cur.n < MIN_POSTS || (cur.views ?? 0) < MIN_VIEWS,
  };
}

export function InsightsTable({
  pages,
  net,
  span: S,
  tab,
  onTab,
  onPage,
  onPost,
  activePage,
  activePost,
}: {
  pages: Page[];
  net: InsightNetwork;
  span: Span;
  tab: TableTab;
  onTab: (t: TableTab) => void;
  onPage: (p: Page) => void;
  onPost: (t: InsightTarget) => void;
  activePage: number | null;
  activePost: string | null;
}) {
  const [more, setMore] = useState(false);
  const tabs = tabsOf(net);
  const current = tabs.some((x) => x.v === tab) ? tab : "pages";
  const acct = current === "accts" || NETWORK_STATS[net].unit === "account";
  const shown = useMemo(() => pages.filter((p) => net !== "linkedin" || !!p.profile === (current === "accts")), [pages, net, current]);
  const pRows = useMemo(() => shown.map((p) => pageRow(p, S)), [shown, S]);
  const tRows = useMemo(() => {
    const out: PostRow[] = [];
    for (const p of pages)
      for (const t of p.targets) {
        if (t.day < S.s || t.day > S.e || !t.ok) continue;
        const views = valueAt(t, p, "seen");
        const rows = Object.fromEntries(NETWORK_STATS[p.network].rows.map(([k]) => [k, valueAt(t, p, k)]));
        out.push({ t, p, views, rows, rate: views ? (interactionsOf(t, p) ?? 0) / views : null });
      }
    return out;
  }, [pages, S]);
  const pageColumns = useMemo(() => pageCols(net, S, acct ? "Account" : "Page", onPage), [net, S, acct, onPage]);
  const postColumns = useMemo(() => postCols(net, onPost), [net, onPost]);
  const rest = tRows.length - POSTS_SHOWN;

  return (
    <section
      aria-label="Table"
      className="flex flex-col gap-0 overflow-hidden rounded-card border bg-card [&_.group\/dt]:rounded-none [&_.group\/dt]:border-x-0 [&_.group\/dt]:border-b-0 [&_[data-slot=table-container]]:max-h-none [&_td]:px-1.5 [&_td:first-child]:pl-4 [&_th]:px-1.5 [&_th:first-child]:pl-4"
    >
      <Tabs value={current} onValueChange={(v) => onTab(v as TableTab)} className="gap-0">
        <div className="flex flex-wrap items-center gap-3 px-4 pt-2">
          <TabsList aria-label="Show">
            {tabs.map((x) => (
              <TabsTrigger key={x.v} value={x.v}>
                {x.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {current !== "posts" && S.on && (
            <span className="ml-auto text-sm text-muted-foreground tabular-nums">
              Change vs <span className="font-medium text-foreground">{fr(S.cs, S.ce)}</span>
              {dayCounts(S) && ` · ${dayCounts(S)}`}
            </span>
          )}
        </div>
        {tabs
          .filter((x) => x.v !== "posts")
          .map((x) => (
            <TabsContent key={x.v} value={x.v} className="mt-2">
              <DataTable
                key={`${net}-${x.v}`}
                label={x.label}
                data={pRows}
                columns={pageColumns}
                getRowId={(r) => String(r.p.accountId)}
                initialSorting={[{ id: "rate", desc: true }]}
                countNoun={x.label.toLowerCase()}
                onRowClick={(r) => onPage(r.p)}
                activeRowId={activePage !== null ? String(activePage) : null}
                emptyState={<p className="py-10 text-center text-muted-foreground">No {x.label.toLowerCase()}</p>}
              />
            </TabsContent>
          ))}
        <TabsContent value="posts" className="mt-2">
          <DataTable
            key={`${net}-posts`}
            label="Posts"
            data={tRows}
            columns={postColumns}
            getRowId={(r) => r.t.id}
            initialSorting={[{ id: "views", desc: true }]}
            rowLimit={more ? tRows.length : POSTS_SHOWN}
            onRowClick={(r) => onPost(r.t)}
            activeRowId={activePost}
            emptyState={<p className="py-10 text-center text-muted-foreground">No posts went out in {fr(S.s, S.e)}</p>}
          />
          {rest > 0 && (
            <div className="border-t px-2.5 py-2">
              <Button variant="ghost" size="sm" onClick={() => setMore(!more)}>
                {more ? "Show less" : `Show ${int(rest)} more`}
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}

/** No number yet (no posts in the range): the cell stays empty, never "–" or 0 (DESIGN.md §2 "Tables"). */
const DASH = null;

/** A number with its change on a second, smaller line (Compare on). */
function Stacked({ value, under }: { value: React.ReactNode; under: React.ReactNode }) {
  if (!under) return <>{value}</>;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span>{value}</span>
      <span className="text-xs">{under}</span>
    </div>
  );
}

/** Grey, with the reason on hover, in place of a change. */
const verdict = (c: Cmp) => (c.v.k === "ok" ? null : <GreyNote text={c.v.text} tip={c.v.tip} className="inline-block max-w-28 leading-tight whitespace-normal" />);

function pageCols(net: InsightNetwork, S: Span, first: string, onPage: (p: Page) => void): DataTableColumn<PageRow>[] {
  const cr = fr(S.cs, S.ce);
  const stats = NETWORK_STATS[net];
  const np = (r: PageRow) => <NotProvided why={npWhy(r.p)} />;
  const cols: DataTableColumn<PageRow>[] = [
    {
      id: "name",
      header: first,
      accessorFn: (r) => r.p.account.name,
      cell: ({ row }) => {
        const { p } = row.original;
        const off = isOff(p);
        const fix = off ? "Connect" : !p.stats && !p.profile ? "Connect again to allow stats" : null;
        return (
          <div className="flex items-center gap-3">
            <PageAvatar page={p} />
            <div className="flex min-w-0 flex-col">
              {/* The row's real button for keyboards; a click anywhere on the row does the same. */}
              <Button variant="ghost" className="h-auto max-w-44 justify-start border-0 p-0 font-medium hover:bg-transparent" onClick={() => onPage(p)}>
                <span className="truncate">{p.account.name}</span>
              </Button>
              {/* Only what's wrong: the tab already says Pages / Accounts of this network (QA 2026-12-15, the kind made the
                  column wide enough to scroll the table). */}
              {off ? (
                <span className="truncate text-sm text-destructive-soft-foreground">Disconnected</span>
              ) : (
                !p.stats && !p.profile && <span className="truncate text-sm text-muted-foreground">No stats</span>
              )}
            </div>
            {fix && (
              <span className="ml-auto">
                <ConnectButton page={p} label={fix} />
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "followers",
      header: "Followers",
      meta: NUM,
      accessorFn: (r) => r.f?.end,
      sortUndefined: "last",
      cell: ({ row }) => (!row.original.p.stats ? np(row.original) : row.original.f ? int(row.original.f.end) : DASH),
    },
    {
      id: "gained",
      header: "Gained",
      meta: NUM,
      accessorFn: (r) => r.f?.gain,
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (!r.p.stats) return np(r);
        if (!r.f) return DASH;
        const tip = r.f.newer ? `Since connected ${fd(r.p.conn)}` : S.on && r.fc ? `${cr}: ${signed(r.fc.gain)}` : undefined;
        return <GreyNote text={signed(r.f.gain)} tip={tip} className="text-foreground" />;
      },
    },
    {
      id: "views",
      header: "Views",
      meta: NUM,
      accessorFn: (r) => r.cur.views ?? undefined,
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (!r.p.stats) return np(r);
        // Compare on: the change sits under the number, as on the KPI cards (QA 2026-12-15: a "Change" column of its
        // own made 12 columns, wider than 1440).
        const under = !S.on || !r.c ? null : r.c.v.k !== "ok" ? verdict(r.c) : (() => {
          const x = chg(r.c.a!.views, r.c.b!.views);
          return x ? <ChangeText chg={x} tip={`${cr}: ${int(r.c.b!.views ?? 0)}`} /> : null;
        })();
        if (r.cur.views === null) return r.c?.v.k === "stop" ? under : DASH;
        return <Stacked value={int(r.cur.views)} under={under} />;
      },
    },
  ];
  for (const [k, label] of stats.rows)
    cols.push({
      id: `m-${k}`,
      header: label,
      meta: NUM,
      accessorFn: (r) => (r.cur.views === null ? undefined : (r.cur.rows[k] ?? 0)),
      sortUndefined: "last",
      cell: ({ row }) => (!row.original.p.stats ? np(row.original) : row.original.cur.views === null ? DASH : int(row.original.cur.rows[k] ?? 0)),
    });
  cols.push({
    id: "rate",
    header: () => (
      <Hint label="Likes, comments and shares per view">
        <span>Interaction rate</span>
      </Hint>
    ),
    meta: NUM,
    accessorFn: (r) => (r.few || r.rate === null ? undefined : r.rate),
    sortUndefined: "last",
    cell: ({ row }) => {
      const r = row.original;
      if (!r.p.stats) return np(r);
      // Compare on: what it was, under the rate (as Views above).
      const under = !S.on || !r.c
        ? null
        : r.c.v.k !== "ok"
          ? verdict(r.c)
          : r.few || r.crate === null || r.rate === null
            ? null
            : <GreyNote text={`was ${pct1(r.crate)}`} tip={cr} />;
      if (r.rate === null) return r.c?.v.k === "stop" ? under : DASH;
      return (
        <Stacked
          value={<GreyNote text={pct1(r.rate)} tip={r.few ? FEW : `${int(r.cur.inter ?? 0)} of ${int(r.cur.views ?? 0)} views`} className={cn(!r.few && "text-foreground")} />}
          under={under}
        />
      );
    },
  });
  cols.push(
    {
      id: "replied",
      header: () => (
        <Hint label="Comments and messages you answered">
          <span>Replied</span>
        </Hint>
      ),
      meta: NUM,
      accessorFn: (r) => (!NETWORK_STATS[r.p.network].inbox || !r.p.stats || r.cur.need < MIN_REPLIES ? undefined : r.cur.rep / r.cur.need),
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (!NETWORK_STATS[r.p.network].inbox) return <NotProvided why={`${NET_NAME[r.p.network]} replies aren't in Inbox`} />;
        if (!r.p.stats) return np(r);
        if (!r.cur.need) return DASH;
        const few = r.cur.need < MIN_REPLIES;
        return <GreyNote text={pct0(r.cur.rep / r.cur.need)} tip={few ? FEW : `${int(r.cur.rep)} of ${int(r.cur.need)} replied`} className={cn(!few && "text-foreground")} />;
      },
    },
    {
      id: "posts",
      header: "Posts",
      meta: NUM,
      accessorFn: (r) => r.cur.posts,
      cell: ({ row }) => int(row.original.cur.posts),
    }
  );
  return cols;
}

function postCols(net: InsightNetwork, onPost: (t: InsightTarget) => void): DataTableColumn<PostRow>[] {
  const np = (r: PostRow) => <NotProvided why={npWhy(r.p)} />;
  return [
    {
      id: "post",
      header: "Post",
      accessorFn: (r) => r.t.text,
      cell: ({ row }) => {
        const { t, p } = row.original;
        return (
          <div className="flex items-center gap-3">
            <PostThumb t={t} />
            <div className="flex min-w-0 flex-col">
              <Button variant="ghost" className="h-auto max-w-80 justify-start border-0 p-0 font-medium hover:bg-transparent" onClick={() => onPost(t)}>
                <span className="truncate">{t.text}</span>
              </Button>
              <span className="truncate text-sm text-muted-foreground">{p.account.name}</span>
            </div>
          </div>
        );
      },
    },
    {
      id: "day",
      header: "Sent",
      meta: NUM,
      accessorFn: (r) => r.t.day * 100 + r.t.hour,
      cell: ({ row }) => (
        <span className="flex flex-col leading-tight">
          <span>{fd(row.original.t.day)}</span>
          <span className="text-xs text-muted-foreground">{postAge(row.original.t, row.original.p)}</span>
        </span>
      ),
    },
    {
      id: "views",
      header: "Views",
      meta: NUM,
      accessorFn: (r) => r.views ?? undefined,
      sortUndefined: "last",
      cell: ({ row }) => (row.original.views === null ? np(row.original) : int(row.original.views)),
    },
    ...NETWORK_STATS[net].rows.map(
      ([k, label]): DataTableColumn<PostRow> => ({
        id: `m-${k}`,
        header: label,
        meta: NUM,
        accessorFn: (r) => r.rows[k] ?? undefined,
        sortUndefined: "last",
        cell: ({ row }) => (row.original.rows[k] == null ? np(row.original) : int(row.original.rows[k]!)),
      })
    ),
    {
      id: "rate",
      header: "Interaction rate",
      meta: NUM,
      accessorFn: (r) => r.rate ?? undefined,
      sortUndefined: "last",
      // A post with no stats: "Not provided", like its other numbers (A9).
      cell: ({ row }) => (row.original.views === null ? np(row.original) : row.original.rate === null ? null : pct1(row.original.rate)),
    },
  ];
}
