"use client";

// Top posts | Top collections (design "L1"), side by side. Columns Views · Reactions · Comments · Shares (the KPI
// names, so every network lines up). All networks: the best post of each network, with its Channel; one network: its
// top 5. A post row shows its best page's numbers, as its sheet does (B12). Collections: top 5 by views over the pages
// in view, the same numbers as the collection's sheet. Rows open sheets (PATTERNS.md 9.1).

import { FolderIcon, ImageIcon, ImagesIcon, PlayIcon, TypeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { InsightNetwork, InsightTarget } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { type Page, type Span, type TopCollection, type TopPost, NET_NAME, clock, fd, fr, int, plural, topPosts } from "./insights-model";
import { npWhy } from "./insights-parts";

const GRID = "grid grid-cols-[1.25rem_2.25rem_minmax(0,1fr)_repeat(4,4rem)] items-start gap-x-2";
// All networks: the network icon takes the thumbnail's place; its name goes in the subtitle, so the title keeps room.
const GRID_CH = "grid grid-cols-[1.25rem_minmax(0,1fr)_repeat(4,4rem)] items-start gap-x-2";
const HEAD = ["Views", "Reactions", "Comments", "Shares"];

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

function Numbers({ v }: { v: [number, number, number, number] }) {
  return (
    <>
      {v.map((x, i) => (
        <span key={i} className="text-right tabular-nums">
          {int(x)}
        </span>
      ))}
    </>
  );
}

export function TopPostsCard({ pages, networks, net, span: S, onPost }: { pages: Page[]; networks: InsightNetwork[]; net: InsightNetwork | null; span: Span; onPost: (t: TopPost) => void }) {
  const all = !net;
  const grid = all ? GRID_CH : GRID;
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
    <Card className="gap-2">
      <CardHeader>
        <CardTitle className="font-heading text-base font-medium">
          <h2>Top posts</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col px-2.5">
        {none || !rows.some((r) => r.top) ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">{none ? npWhy(pages[0]) : `No posts went out in ${fr(S.s, S.e)}`}</p>
        ) : (
          <>
            <div aria-hidden className={cn(grid, "px-2 pb-1 text-xs text-muted-foreground")}>
              <span />
              {!all && <span />}
              <span />
              {HEAD.map((h) => (
                <span key={h} className="text-right">{h}</span>
              ))}
            </div>
            {rows.map(({ n, ps, top }, i) => {
              const channel = all && (
                <span className="flex h-5 items-center">
                  <NetworkIcon network={n} size={16} />
                </span>
              );
              if (!top)
                return (
                  <div key={n} className={cn(grid, "px-2 py-2")}>
                    {channel}
                    <span className="col-span-5 text-sm text-muted-foreground">{NET_NAME[n]} · {ps.length && ps.every((p) => !p.stats) ? "Not provided" : "No posts"}</span>
                  </div>
                );
              return (
                <Button
                  key={top.t.id}
                  variant="ghost"
                  className={cn(grid, "h-auto w-full justify-stretch px-2 py-2 text-left font-normal")}
                  aria-label={`${top.t.text} ${int(top.views)} views`}
                  onClick={() => onPost(top)}
                >
                  {all ? channel : <span className="text-center text-sm text-muted-foreground tabular-nums">{i + 1}</span>}
                  {!all && <PostThumb t={top.t} />}
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{top.t.text}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">{all ? `${NET_NAME[n]} · ${fd(top.t.day)}` : fd(top.t.day)}</span>
                  </span>
                  <Numbers v={[top.views, top.likes, top.comments, top.shares]} />
                </Button>
              );
            })}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function TopCollectionsCard({ rows, span: S, onOpen, empty }: { rows: TopCollection[]; span: Span; onOpen: (id: number) => void; empty?: string }) {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle className="font-heading text-base font-medium">
          <h2>Top collections</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col px-2.5">
        {!rows.length ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">{empty ?? `No posts went out in ${fr(S.s, S.e)}`}</p>
        ) : (
          <>
            <div aria-hidden className={cn(GRID, "px-2 pb-1 text-xs text-muted-foreground")}>
              <span />
              <span />
              <span />
              {HEAD.map((h) => (
                <span key={h} className="text-right">{h}</span>
              ))}
            </div>
            {rows.map((c, i) => (
              <Button key={c.id} variant="ghost" className={cn(GRID, "h-auto w-full justify-stretch px-2 py-2 text-left font-normal")} onClick={() => onOpen(c.id)}>
                <span className="text-center text-sm text-muted-foreground tabular-nums">{i + 1}</span>
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground">
                  <FolderIcon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">{plural(c.posts, "post")}</span>
                </span>
                <Numbers v={[c.tot.views ?? 0, c.tot.likes ?? 0, c.tot.comments ?? 0, c.tot.shares ?? 0]} />
              </Button>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
