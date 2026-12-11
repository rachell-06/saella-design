"use client";

import { useEffect, useState } from "react";
import { SUPPORTED_NETWORKS, type SocialNetwork } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { ListRow } from "@/components/saella/list-row";
import { NetworkIcon } from "./network-icon";
import { previewWidth } from "./post-preview";
import { brand } from "./rules";

export type SwitchItem = {
  key: string;
  network: SocialNetwork;
  title: string;
  sub?: string;
  /** What leads the row: the page's mark (network icon + its state: live, failed…); without it, the network icon. */
  mark?: React.ReactNode;
  /** In place of `sub`: the page's own numbers (Likes, Comments). */
  stats?: React.ReactNode;
  /** A small action for this row only (Retry a failed page), beside the row, never inside its button. */
  action?: React.ReactNode;
  /** Above the preview: status, link, what needs fixing. */
  head?: React.ReactNode;
  body: React.ReactNode;
};

// One preview at a time at the network's own width, with a rail on the right to move between networks or accounts
// (live PreviewSwitcher.tsx). ← → step through the rail unless the user is typing.
export function PreviewSwitcher({
  items: given,
  label,
  className,
  groupByNetwork,
  initialKey,
}: {
  items: SwitchItem[];
  label: string;
  className?: string;
  /** The item shown first (a failed page), instead of the first in the rail. */
  initialKey?: string;
  /** Rail grouped under a header per network (icon + name + count). */
  groupByNetwork?: boolean;
}) {
  // Grouped: rows in network order, so ← → walk the rail as it reads.
  const items = groupByNetwork ? SUPPORTED_NETWORKS.flatMap((n) => given.filter((i) => i.network === n)) : given;
  const [active, setActive] = useState(initialKey ?? items[0]?.key);
  const cur = items.find((i) => i.key === active) ?? items[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable || el.getAttribute("role") === "tab")) return;
      const i = items.findIndex((x) => x.key === cur?.key);
      const next = items[(i + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length];
      if (next) setActive(next.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, cur?.key]);

  if (!cur) return null;
  const row = (i: SwitchItem) => {
    const button = (
      <ListRow
        key={i.key}
        selected={i.key === cur.key}
        onSelect={() => setActive(i.key)}
        // Neutral selection, as the Inbox list (designer 2026-12-08: less orange).
        className="gap-3 px-3 py-2.5 aria-[current=true]:bg-muted aria-[current=true]:before:opacity-0 focus-visible:ring-foreground/30"
      >
        {i.mark ?? <NetworkIcon network={i.network} size={28} />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-medium">{i.title}</span>
          {/* The row's action (Retry) sits on this second line, so the page's name keeps the full width (UX pass
              2026-12-08: "Northwind Stu…" beside Retry). */}
          {i.stats ?? (i.sub && <span className={cn("truncate text-sm text-muted-foreground", i.action && "pr-16")}>{i.sub}</span>)}
        </span>
      </ListRow>
    );
    if (!i.action) return button;
    return (
      <div key={i.key} className="relative">
        {button}
        <div className="absolute right-3 bottom-2">{i.action}</div>
      </div>
    );
  };
  return (
    // Standing on a page it takes rounded-card (pass className); inside a sheet it stays rounded-lg (DESIGN.md §6).
    // shrink-0: in the post sheet's scrolling body it keeps its full height, so the body scrolls to the end of the
    // preview (it used to shrink to the sheet and clip the image and actions, designer 2026-12-07).
    <div className={cn("grid shrink-0 grid-cols-[minmax(0,1fr)_256px] divide-x overflow-hidden rounded-lg border", className)}>
      <div className="flex min-w-0 flex-col gap-4 bg-muted/40 p-6">
        {/* The head (status, reason, numbers) lines up with the preview under it: same width, centred. */}
        {cur.head && (
          <div className="mx-auto w-full" style={{ maxWidth: previewWidth(cur.network) }}>
            {cur.head}
          </div>
        )}
        <div key={cur.key}>{cur.body}</div>
      </div>
      <nav aria-label={label} className="flex flex-col py-2">
        {groupByNetwork
          ? SUPPORTED_NETWORKS.filter((n) => items.some((i) => i.network === n)).map((n) => {
              const rows = items.filter((i) => i.network === n);
              return (
                <section key={n} aria-label={brand(n)} className="flex flex-col pb-1 [&+&]:border-t [&+&]:pt-1">
                  <h3 className="flex items-center gap-2 px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                    <NetworkIcon network={n} size={16} />
                    <span>
                      {brand(n)}
                      {rows.length > 1 && <span className="font-normal tabular-nums"> · {rows.length} accounts</span>}
                    </span>
                  </h3>
                  {rows.map((i) => row(i))}
                </section>
              );
            })
          : items.map((i) => row(i))}
      </nav>
    </div>
  );
}
