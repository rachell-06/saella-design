"use client";

// Pages / Posts (prototype 2026-12-10). Pages ranked by interaction rate (AC-SOC-M-05); every number column sorts and a
// number too thin to judge sorts last. "Change vs <range>" in the header says what every Change cell compares to;
// a page that stopped says "Stopped Oct 12" there instead. Posts: each post's numbers at its age, up to day 30.
// A click on a row opens its sheet (PATTERNS.md 9.1).

import { useMemo } from "react";
import { ImageIcon } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/saella/data-table";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NETWORK_STATS, NOW_DAY, targetsOf, type InsightNetwork, type InsightTarget } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { brand, kindLabel } from "../../_components/rules";
import {
  FEW,
  MIN_POSTS,
  type Page,
  type Span,
  type Totals,
  type Verdict,
  ageOf,
  change,
  fd,
  followersOf,
  fr,
  int,
  interactionsOf,
  judge,
  pct0,
  pct1,
  signed,
  sum,
  valueAt,
} from "./insights-model";
import { ConnectButton, GreyNote, NotProvided, PageAvatar, isOff } from "./insights-parts";

export type TableTab = "pages" | "posts";

type PageRow = {
  p: Page;
  cur: Totals;
  cmp: Totals | null;
  v: Verdict;
  f: ReturnType<typeof followersOf>;
  fc: ReturnType<typeof followersOf>;
  rate: number | null;
  crate: number | null;
  /** Fewer than MIN_POSTS posts with numbers: the rate is grey and sorts last. */
  few: boolean;
};
type PostRow = { t: InsightTarget; p: Page; seen: number | null; inter: number | null; rate: number | null; age: number };

const NUM = { align: "end" } as const;
const noInbox = (p: Page) => !NETWORK_STATS[p.network].inbox || !p.stats;
const repliedOf = (r: PageRow) => (noInbox(r.p) || !r.cur.need ? undefined : r.cur.rep / r.cur.need);

export function pageRows(pages: Page[], S: Span): PageRow[] {
  return pages.map((p) => {
    const cur = sum([p], S.s, S.e);
    const cmp = S.on ? sum([p], S.cs, S.ce, S.s) : null;
    return {
      p,
      cur,
      cmp,
      v: judge([p], cur, cmp, S),
      f: followersOf([p], S.s, S.e),
      fc: S.on ? followersOf([p], S.cs, S.ce) : null,
      rate: cur.seen ? (cur.inter ?? 0) / cur.seen : null,
      crate: cmp?.seen ? (cmp.inter ?? 0) / cmp.seen : null,
      few: cur.n < MIN_POSTS,
    };
  });
}

export function postRows(pages: Page[], S: Span): PostRow[] {
  const out: PostRow[] = [];
  for (const p of pages)
    for (const t of targetsOf(p.accountId)) {
      if (t.day < S.s || t.day > S.e || !t.ok) continue;
      const seen = valueAt(t, p, "seen");
      const inter = interactionsOf(t, p);
      out.push({ t, p, seen, inter, rate: seen ? (inter ?? 0) / seen : null, age: ageOf(t, p) });
    }
  return out;
}

/** "Day 12 of 30", "Final", or "Stopped" for a post whose page disconnected before day 30. */
export function postAge(r: { t: InsightTarget; p: Page; age: number }) {
  if (r.age >= 30) return "Final";
  if (r.p.disc !== undefined && r.p.disc - r.t.day < Math.min(30, NOW_DAY - r.t.day)) return "Stopped";
  return `Day ${Math.max(1, r.age)} of 30`;
}

/** A rate change reads "was 6.9%" (prototype); under 1% apart, "About the same". */
const wasRate = (now: number, was: number) => (change(now, was) === "About the same" ? "About the same" : `was ${pct1(was)}`);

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
  net: InsightNetwork | null;
  span: Span;
  tab: TableTab;
  onTab: (t: TableTab) => void;
  onPage: (p: Page) => void;
  onPost: (id: string) => void;
  activePage: number | null;
  activePost: string | null;
}) {
  const term = net ? NETWORK_STATS[net].term : "Seen";
  const pRows = useMemo(() => pageRows(pages, S), [pages, S]);
  const tRows = useMemo(() => postRows(pages, S), [pages, S]);
  const pageColumns = useMemo(() => pageCols(S, term, !net, onPage), [S, term, net, onPage]);
  const postColumns = useMemo(() => postCols(term, !net, onPost), [term, net, onPost]);

  return (
    // Built like Overview's boards: one card, the tabs inside it, the table edge to edge.
    <section
      aria-label="Pages and posts"
      className="flex flex-col gap-0 overflow-hidden rounded-card border bg-card [&_.group\/dt]:rounded-none [&_.group\/dt]:border-x-0 [&_.group\/dt]:border-b-0 [&_.group\/dt+div]:px-5 [&_.group\/dt+div]:py-3 [&_[data-slot=table-container]]:max-h-none [&_td]:px-2.5 [&_td:first-child]:pl-4 [&_th]:px-2.5 [&_th:first-child]:pl-4"
    >
      <Tabs value={tab} onValueChange={(v) => onTab(v as TableTab)}>
        <div className="flex flex-wrap items-center gap-3 px-5 pt-3 pb-2">
          <TabsList aria-label="Show">
            <TabsTrigger value="pages">Pages</TabsTrigger>
            <TabsTrigger value="posts">Posts</TabsTrigger>
          </TabsList>
          {tab === "pages" && S.on && (
            <span className="ml-auto text-sm text-muted-foreground">
              Change vs <span className="font-medium text-foreground tabular-nums">{fr(S.cs, S.ce)}</span>
            </span>
          )}
        </div>
      </Tabs>
      {tab === "pages" ? (
        <DataTable
          key="pages"
          label="Pages"
          data={pRows}
          columns={pageColumns}
          getRowId={(r) => String(r.p.accountId)}
          initialSorting={[{ id: "rate", desc: true }]}
          pageSizeOptions={[10, 20, 50]}
          countNoun="pages"
          onRowClick={(r) => onPage(r.p)}
          activeRowId={activePage !== null ? String(activePage) : null}
          emptyState={<p className="py-10 text-center text-muted-foreground">No pages</p>}
        />
      ) : (
        <DataTable
          key="posts"
          label="Posts"
          data={tRows}
          columns={postColumns}
          getRowId={(r) => r.t.id}
          initialSorting={[{ id: "seen", desc: true }]}
          pageSizeOptions={[10, 20, 50]}
          countNoun="posts"
          onRowClick={(r) => onPost(r.t.id)}
          activeRowId={activePost}
          emptyState={<p className="py-10 text-center text-muted-foreground">No posts went out in {fr(S.s, S.e)}</p>}
        />
      )}
    </section>
  );
}

/** A number with the network's own word under it, when the table mixes networks. */
function Seen({ value, network, mixed }: { value: string; network: InsightNetwork; mixed: boolean }) {
  if (!mixed) return <>{value}</>;
  return (
    <span className="flex flex-col leading-tight">
      <span>{value}</span>
      <span className="text-xs text-muted-foreground">{NETWORK_STATS[network].term}</span>
    </span>
  );
}

/** Change cells wrap to two short lines so nine columns fit 1440 ("Too few to / judge yet"). */
const WRAP = "inline-block max-w-28 whitespace-normal leading-tight";

function verdictCell(v: Verdict) {
  if (v.k === "stop") return <GreyNote text={v.text} tip={v.tip} className={WRAP} />;
  if (v.k === "few") return <GreyNote text={FEW} tip={v.tip} className={WRAP} />;
  if (v.k === "new") return <GreyNote text="New" tip={v.tip} />;
  return null;
}

function pageCols(S: Span, term: string, mixed: boolean, onPage: (p: Page) => void): DataTableColumn<PageRow>[] {
  const cr = fr(S.cs, S.ce);
  const cols: DataTableColumn<PageRow>[] = [
    {
      id: "name",
      header: "Page",
      accessorFn: (r) => r.p.account.name,
      cell: ({ row }) => {
        const { p } = row.original;
        const off = isOff(p);
        return (
          <div className="flex items-center gap-3">
            <PageAvatar page={p} />
            <div className="flex min-w-0 flex-col">
              {/* The row's real button for keyboards; a click anywhere on the row does the same. */}
              <Button variant="ghost" className="h-auto max-w-40 justify-start border-0 p-0 font-medium hover:bg-transparent" onClick={() => onPage(p)}>
                <span className="truncate">{p.account.name}</span>
              </Button>
              <span className="truncate text-sm text-muted-foreground">
                {kindLabel(p.network, p.account.kind)}
                {off && (
                  <>
                    {" · "}
                    <span className="text-destructive-soft-foreground">Disconnected</span>
                  </>
                )}
              </span>
            </div>
            {off && (
              <span className="ml-auto">
                <ConnectButton page={p} />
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
      cell: ({ row }) => (!row.original.p.stats ? <NotProvided network={row.original.p.network} /> : row.original.f ? int(row.original.f.end) : null),
    },
    {
      id: "gained",
      header: "Gained",
      meta: NUM,
      accessorFn: (r) => r.f?.gain,
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (!r.p.stats) return <NotProvided network={r.p.network} />;
        if (!r.f) return null;
        const tip = r.f.newer ? `Since connected ${fd(r.p.conn)}` : S.on && r.fc ? `${cr}: ${signed(r.fc.gain)}` : undefined;
        return (
          <Hint label={tip}>
            <span tabIndex={tip ? 0 : undefined} className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
              {signed(r.f.gain)}
            </span>
          </Hint>
        );
      },
    },
    {
      id: "seen",
      header: term,
      meta: NUM,
      accessorFn: (r) => (r.cur.n ? (r.cur.seen ?? undefined) : undefined),
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (!r.p.stats) return <NotProvided network={r.p.network} />;
        return r.cur.n ? <Seen value={int(r.cur.seen ?? 0)} network={r.p.network} mixed={mixed} /> : null;
      },
    },
  ];
  if (S.on)
    cols.push({
      id: "dseen",
      header: "Change",
      meta: NUM,
      accessorFn: (r) => (r.v.k === "ok" && r.cmp?.seen ? ((r.cur.seen ?? 0) - r.cmp.seen) / r.cmp.seen : undefined),
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (r.v.k === "stop") return verdictCell(r.v);
        if (!r.p.stats || !r.cur.n) return null;
        if (r.v.k !== "ok") return verdictCell(r.v);
        return <GreyNote text={change(r.cur.seen, r.cmp!.seen)} tip={`${cr}: ${int(r.cmp!.seen ?? 0)}, same post age`} className="text-foreground/80" />;
      },
    });
  cols.push({
    id: "rate",
    header: () => (
      <Hint label="Likes, comments and shares per person seen">
        <span>Interaction rate</span>
      </Hint>
    ),
    meta: NUM,
    accessorFn: (r) => (r.few || r.rate === null ? undefined : r.rate),
    sortUndefined: "last",
    cell: ({ row }) => {
      const r = row.original;
      if (!r.p.stats) return <NotProvided network={r.p.network} />;
      if (r.rate === null) return null;
      return (
        <Hint label={r.few ? `${FEW}: ${r.cur.n} posts` : `${int(r.cur.inter ?? 0)} interactions`}>
          <span tabIndex={0} className={cn("rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50", r.few && "text-muted-foreground")}>
            {pct1(r.rate)}
          </span>
        </Hint>
      );
    },
  });
  if (S.on)
    cols.push({
      id: "drate",
      header: "Change",
      meta: NUM,
      accessorFn: (r) => (r.v.k === "ok" && !r.few && r.rate !== null && r.crate !== null ? r.rate - r.crate : undefined),
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (r.v.k === "stop") return verdictCell(r.v);
        if (!r.p.stats || r.rate === null) return null;
        if (r.v.k !== "ok") return verdictCell(r.v);
        if (r.few || r.crate === null) return <GreyNote text={FEW} tip={`${r.cur.n} posts in ${fr(S.s, S.e)}`} className={WRAP} />;
        return <GreyNote text={wasRate(r.rate, r.crate)} tip={cr} className="text-foreground/80" />;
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
      accessorFn: (r) => (r.cur.need < MIN_POSTS ? undefined : repliedOf(r)),
      sortUndefined: "last",
      cell: ({ row }) => {
        const r = row.original;
        if (!NETWORK_STATS[r.p.network].inbox) return <NotProvided network={r.p.network} why={`${brand(r.p.network)} replies aren't in Inbox yet`} />;
        if (!r.p.stats) return <NotProvided network={r.p.network} why={`${brand(r.p.network)} shares no numbers for profiles`} />;
        if (!r.cur.need) return null;
        const few = r.cur.need < MIN_POSTS;
        return (
          <Hint label={few ? FEW : `${int(r.cur.rep)} of ${int(r.cur.need)} replied`}>
            <span tabIndex={0} className={cn("rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50", few && "text-muted-foreground")}>
              {pct0(r.cur.rep / r.cur.need)}
            </span>
          </Hint>
        );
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

function postCols(term: string, mixed: boolean, onPost: (id: string) => void): DataTableColumn<PostRow>[] {
  return [
    {
      id: "post",
      header: "Post",
      accessorFn: (r) => r.t.text,
      cell: ({ row }) => {
        const { t, p } = row.original;
        return (
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg border text-muted-foreground">
              <ImageIcon className="size-4" />
            </span>
            <div className="flex min-w-0 flex-col">
              <Button variant="ghost" className="h-auto max-w-80 justify-start border-0 p-0 font-medium hover:bg-transparent" onClick={() => onPost(t.id)}>
                <span className="truncate">{t.text}</span>
              </Button>
              <span className="truncate text-sm text-muted-foreground">
                {p.account.name} · {kindLabel(p.network, p.account.kind)}
              </span>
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
          <span className="text-xs text-muted-foreground">{postAge(row.original)}</span>
        </span>
      ),
    },
    {
      id: "seen",
      header: term,
      meta: NUM,
      accessorFn: (r) => r.seen ?? undefined,
      sortUndefined: "last",
      cell: ({ row }) => (row.original.seen === null ? <NotProvided network={row.original.p.network} /> : <Seen value={int(row.original.seen)} network={row.original.p.network} mixed={mixed} />),
    },
    {
      id: "inter",
      header: "Interactions",
      meta: NUM,
      accessorFn: (r) => r.inter ?? undefined,
      sortUndefined: "last",
      cell: ({ row }) => (row.original.inter === null ? <NotProvided network={row.original.p.network} /> : int(row.original.inter)),
    },
    {
      id: "rate",
      header: "Interaction rate",
      meta: NUM,
      accessorFn: (r) => r.rate ?? undefined,
      sortUndefined: "last",
      cell: ({ row }) => (row.original.rate === null ? null : pct1(row.original.rate)),
    },
  ];
}
