"use client";

// Top posts | Top collections (design "L1"), side by side. Columns Views · Reactions · Comments · Shares (the KPI
// names, so every network lines up). All networks: the best post of each network, its network in the subtitle; one network: its
// top 5. A post row shows its best page's numbers, as its sheet does (B12). Collections: top 5 by views over the pages
// in view, the same numbers as the collection's sheet. Rows open sheets (PATTERNS.md 9.1). Drawn as the app's tables
// (DataTable look: bordered box, tinted header row, row lines, hover), so the card title sits above a real table.

import { FolderIcon, ImageIcon, ImagesIcon, PlayIcon, TypeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { InsightNetwork, InsightTarget } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { type Page, type Span, type TopCollection, type TopPost, NET_NAME, clock, fd, fr, int, plural, topPosts } from "./insights-model";
import { npWhy } from "./insights-parts";

/** A post's thumbnail: its kind, and a video's length. */
export function PostThumb({ t, className }: { t: Pick<InsightTarget, "kind" | "dur">; className?: string }) {
  const Icon = t.kind === "photos" ? ImagesIcon : t.kind === "text" ? TypeIcon : t.kind === "video" ? PlayIcon : ImageIcon;
  return (
    <span aria-hidden className={cn("relative flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground", className)}>
      <Icon className="size-4" />
      {t.dur !== null && <span className="sr-only">{clock(t.dur)}</span>}
    </span>
  );
}

const HEAD = ["Views", "Reactions", "Comments", "Shares"];
// Each number column just fits its header; the title column takes the rest.
const COL_W = ["w-20", "w-23", "w-24", "w-18"];

/** The table frame every list uses: the DataTable box, a fixed layout so long titles truncate. */
function ListTable({ first, label, children }: { first: string; label: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-card border">
      <Table aria-label={label} className="table-fixed">
        <colgroup>
          <col />
          {COL_W.map((w) => (
            <col key={w} className={w} />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead className="px-3">{first}</TableHead>
            {HEAD.map((h) => (
              <TableHead key={h} className="px-3">
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

/** A clickable row (PATTERNS.md 9.1): the whole row opens the sheet; the title is its keyboard button. */
function ListRow({ lead, title, sub, v, label, onOpen }: { lead: React.ReactNode; title: string; sub: string; v: [number | null, number | null, number | null, number | null]; label: string; onOpen: () => void }) {
  return (
    <TableRow
      className="cursor-pointer"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        // A cell takes no focus: the title does, so closing the sheet lands back on this row.
        e.currentTarget.querySelector("button")?.focus();
        onOpen();
      }}
    >
      <TableCell className="px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          {lead}
          <div className="flex min-w-0 flex-col">
            <Button variant="ghost" className="h-auto min-w-0 justify-start border-0 p-0 font-medium hover:bg-transparent" aria-label={label} onClick={onOpen}>
              <span className="truncate" title={title}>
                {title}
              </span>
            </Button>
            <span className="truncate text-sm text-muted-foreground tabular-nums">{sub}</span>
          </div>
        </div>
      </TableCell>
      {v.map((x, i) => (
        <TableCell key={i} className="px-3 py-2.5 tabular-nums">
          {/* No number: the cell stays empty, never 0 (DESIGN.md §2 "Tables"). */}
          {x === null ? null : int(x)}
        </TableCell>
      ))}
    </TableRow>
  );
}

export function TopPostsCard({ pages, networks, net, span: S, onPost }: { pages: Page[]; networks: InsightNetwork[]; net: InsightNetwork | null; span: Span; onPost: (t: TopPost) => void }) {
  const all = !net;
  const rows = all
    ? networks.map((n) => {
        const ps = pages.filter((p) => p.network === n);
        return { n, ps, top: topPosts(ps, S)[0] ?? null };
      })
    : topPosts(pages, S)
        .slice(0, 5)
        .map((top) => ({ n: net, ps: pages, top }));
  const none = !all && pages.length > 0 && pages.every((p) => !p.stats);

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="font-heading text-base font-medium">
          <h2>Top posts</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {none || !rows.some((r) => r.top) ? (
          <p className="py-4 text-sm text-muted-foreground">{none ? npWhy(pages[0]) : `No posts went out in ${fr(S.s, S.e)}`}</p>
        ) : (
          <ListTable first="Post" label="Top posts">
            {rows.map(({ n, ps, top }) =>
              !top ? (
                <TableRow key={n} className="hover:bg-transparent">
                  <TableCell colSpan={5} className="px-3 py-2.5">
                    <div className="flex items-center gap-3 text-sm text-muted-foreground">
                      <NetworkIcon network={n} size={16} />
                      {NET_NAME[n]} · {ps.length && ps.every((p) => !p.stats) ? "Not provided" : "No posts"}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                <ListRow
                  key={top.t.id}
                  lead={all ? <NetworkIcon network={n} size={16} /> : <PostThumb t={top.t} />}
                  title={top.t.text}
                  sub={all ? `${NET_NAME[n]} · ${fd(top.t.day)}` : fd(top.t.day)}
                  v={[top.views, top.likes, top.comments, top.shares]}
                  label={`${top.t.text} ${int(top.views)} views`}
                  onOpen={() => onPost(top)}
                />
              )
            )}
          </ListTable>
        )}
      </CardContent>
    </Card>
  );
}

export function TopCollectionsCard({ rows, span: S, onOpen, empty }: { rows: TopCollection[]; span: Span; onOpen: (id: number) => void; empty?: string }) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="font-heading text-base font-medium">
          <h2>Top collections</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!rows.length ? (
          <p className="py-4 text-sm text-muted-foreground">{empty ?? `No posts went out in ${fr(S.s, S.e)}`}</p>
        ) : (
          <ListTable first="Collection" label="Top collections">
            {rows.map((c) => (
              <ListRow
                key={c.id}
                lead={
                  <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground">
                    <FolderIcon className="size-4" />
                  </span>
                }
                title={c.name}
                sub={plural(c.posts, "post")}
                v={[c.tot.views, c.tot.likes, c.tot.comments, c.tot.shares]}
                label={c.name}
                onOpen={() => onOpen(c.id)}
              />
            ))}
          </ListTable>
        )}
      </CardContent>
    </Card>
  );
}
