"use client";

import { ArrowUpIcon, CheckIcon, ClockIcon, MinusIcon, XIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import type { SocialAccount, SocialTarget } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "./network-icon";
import { brand, pageWord } from "./rules";

// Where a post goes, page by page: the network's mark with a small status badge on its corner (designer 2026-12-04,
// after Buffer's list): ◷ scheduled, ↑ publishing, ✓ published, ✗ failed, – removed. The word
// and the page's name show on hover; colour is never the only signal (the glyph differs per state).
const MARK: Partial<Record<SocialTarget["status"], { Icon: typeof CheckIcon; className: string }>> = {
  queued: { Icon: ClockIcon, className: "border border-input bg-card text-muted-foreground" },
  publishing: { Icon: ArrowUpIcon, className: "bg-brand text-primary-foreground" },
  published: { Icon: CheckIcon, className: "bg-success text-success-foreground" },
  failed: { Icon: XIcon, className: "bg-destructive text-destructive-foreground" },
  removed: { Icon: MinusIcon, className: "bg-muted-foreground text-background" },
  cancelled: { Icon: MinusIcon, className: "bg-muted-foreground text-background" },
};

/**
 * `still`: inside a button (a calendar post), so no tooltip or focus of its own; the button's label says the status.
 * Below 20px the corner badge shrinks with the mark.
 */
export function PageMark({
  target,
  account,
  size = 24,
  still,
}: {
  target: Pick<SocialTarget, "network" | "status" | "issue" | "tiktokDraft">;
  account?: SocialAccount;
  size?: number;
  still?: boolean;
}) {
  const mark = MARK[target.status];
  // The word with its note: "Scheduled · Delayed by Instagram's posting limit", "Published · In TikTok drafts". Draft
  // shows on the post only, never on a page (Design PRD 2026-12-08).
  const word = target.status === "draft" ? null : pageWord(target);
  const name = account?.name ?? brand(target.network);
  const small = size < 20;
  const body = (
    <span
      tabIndex={still ? undefined : 0}
      aria-hidden={still || undefined}
      className="relative inline-flex shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <NetworkIcon network={target.network} size={size} />
      {mark && (
        <span
          aria-hidden
          className={cn(
            "absolute flex items-center justify-center rounded-full ring-2 ring-card",
            small ? "-right-0.5 -bottom-0.5 size-2.5" : "-right-1 -bottom-1 size-3.5",
            mark.className
          )}
        >
          {/* Sized on the icon itself: a Button around the mark (calendar) sizes every svg inside it otherwise. */}
          <mark.Icon className={cn("stroke-3", small ? "size-2" : "size-2.5")} />
        </span>
      )}
      {!still && (
        <span className="sr-only">
          {name}, {brand(target.network)}
          {word && `: ${word}`}
        </span>
      )}
    </span>
  );
  return still ? body : <Hint label={word ? `${name} · ${word}` : name}>{body}</Hint>;
}

/** Every page of a post, in a row. */
export function PageMarks({
  targets,
  accounts,
  className,
  size,
  still,
}: {
  targets: SocialTarget[];
  accounts: readonly SocialAccount[];
  className?: string;
  size?: number;
  still?: boolean;
}) {
  return (
    <span className={cn("flex flex-wrap items-center gap-2", className)}>
      {targets.map((t) => (
        <PageMark key={t.id} target={t} account={accounts.find((a) => a.id === t.accountId)} size={size} still={still} />
      ))}
    </span>
  );
}
