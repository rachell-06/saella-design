"use client";

import { CheckIcon, ClockIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import type { SocialAccount, SocialTarget } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { pageOff } from "./adapt";
import { NetworkIcon } from "./network-icon";
import { AccountAvatar } from "./shared";
import { brand, type PageState, pageState, pageWord } from "./rules";

// Where a post goes, page by page: the network's mark with a small status badge on its corner (designer 2026-12-04,
// after Buffer's list). Four states (designer 2026-12-09, `pageState`), each in a status hue, except scheduled: ◷ white with a grey clock, a turning white loader on yellow for sending (going out, waiting its turn, or held back by the network),
// ✓ green published, ✗ red failed. The word and the page's name show on hover; colour is never the only signal (the
// glyph differs per state).
const MARK: Record<PageState, { Icon: typeof CheckIcon; className: string }> = {
  // Quiet: white with a grey clock (designer 2026-12-09 kept it, not blue): waiting is the normal state, so it stays quiet.
  scheduled: { Icon: ClockIcon, className: "border border-input bg-card text-muted-foreground" },
  // A yellow mark with a white, turning loader (designer 2026-12-09, was a still ↑ arrow). White as on the green and
  // red marks (`success-foreground`: dark in dark mode); low contrast on yellow, the designer's call; the turn and
  // the hover word carry it too. Still under reduced motion.
  sending: { Icon: LoaderCircleIcon, className: "bg-warning text-success-foreground [&_svg]:animate-spin motion-reduce:[&_svg]:animate-none" },
  published: { Icon: CheckIcon, className: "bg-success text-success-foreground" },
  failed: { Icon: XIcon, className: "bg-destructive text-destructive-foreground" },
};

/** A page's word on its mark; one disconnected before its post went says so instead of Scheduled. */
const wordOf = (t: Parameters<typeof pageWord>[0], due?: boolean, off?: boolean) => (off ? "Disconnected" : pageWord(t, due));

/**
 * `still`: inside a button (a calendar post), so no tooltip or focus of its own; the button's label says the status.
 * Below 20px the corner badge shrinks with the mark.
 * `avatar`: the page's own avatar instead of the network's mark, where the network is already named above (the post
 * sheet's page list, designer 2026-12-10).
 */
export function PageMark({
  target,
  account,
  size = 24,
  still,
  due,
  avatar,
  off,
}: {
  target: Pick<SocialTarget, "network" | "status" | "issue" | "tiktokDraft">;
  account?: SocialAccount;
  size?: number;
  still?: boolean;
  /** The post's time has come (`isDue`): a page still waiting is Sending, not Scheduled. */
  due?: boolean;
  avatar?: boolean;
  /** Its account was disconnected, so the post won't go out there (`pageOff`). */
  off?: boolean;
}) {
  const state = off ? "failed" : pageState(target, due);
  const mark = state ? MARK[state] : undefined;
  // The word with its note: "Published · In TikTok drafts", "Published · Removed by Instagram". Draft
  // shows on the post only, never on a page (Design PRD 2026-12-08).
  const word = wordOf(target, due, off);
  const name = account?.name ?? brand(target.network);
  const small = size < 20;
  const body = (
    <span
      tabIndex={still ? undefined : 0}
      aria-hidden={still || undefined}
      className="relative inline-flex shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={avatar ? ({ "--mark": `${size}px` } as React.CSSProperties) : undefined}
    >
      {avatar && account ? (
        <AccountAvatar name={account.name} kind={account.kind} size="default" className="size-(--mark) [&_[data-slot=avatar-fallback]]:text-xs" />
      ) : (
        <NetworkIcon network={target.network} size={size} />
      )}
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

/**
 * Every page of a post, in a row. Not `still`: hovering a network's marks opens a card with that network's pages only
 * (designer 2026-12-10, after the post sheet's page list), each with its avatar, state badge and state word, instead of
 * a tooltip per mark.
 */
export function PageMarks({
  targets,
  accounts,
  className,
  size,
  still,
  due,
}: {
  targets: SocialTarget[];
  accounts: readonly SocialAccount[];
  className?: string;
  size?: number;
  still?: boolean;
  due?: boolean;
}) {
  const accountOf = (t: SocialTarget) => accounts.find((a) => a.id === t.accountId);
  const offOf = (t: SocialTarget) => pageOff(t, accountOf(t));
  if (still)
    return (
      <span className={cn("flex flex-wrap items-center gap-2", className)}>
        {targets.map((t) => (
          <PageMark key={t.id} target={t} account={accountOf(t)} size={size} still due={due} off={offOf(t)} />
        ))}
      </span>
    );
  // One hover card per network: its marks are the trigger, the card lists only that network's pages (designer
  // 2026-12-10).
  const nets = [...new Set(targets.map((t) => t.network))];
  return (
    <span className={cn("flex flex-wrap items-center gap-2", className)}>
      {nets.map((n) => {
        const list = targets.filter((t) => t.network === n);
        return (
          <HoverCard key={n} openDelay={150} closeDelay={100}>
            <HoverCardTrigger asChild>
              {/* Focusable so keyboard users get the same list; the sr-only line reads each page and its state. */}
              <span tabIndex={0} className="relative flex items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {list.map((t) => (
                  <PageMark key={t.id} target={t} account={accountOf(t)} size={size} still due={due} off={offOf(t)} />
                ))}
                <span className="sr-only">
                  {list
                    .map((t) => {
                      const word = wordOf(t, due, offOf(t));
                      return `${accountOf(t)?.name ?? brand(n)}, ${brand(n)}${word ? `: ${word}` : ""}`;
                    })
                    .join(". ")}
                </span>
              </span>
            </HoverCardTrigger>
            <HoverCardContent align="start" className="flex w-72 flex-col gap-2.5 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <NetworkIcon network={n} size={14} />
                {brand(n)}
              </p>
              {list.map((t) => {
                const a = accountOf(t);
                const word = wordOf(t, due, offOf(t));
                return (
                  <div key={t.id} className="flex min-w-0 items-center gap-2.5">
                    <PageMark target={t} account={a} size={28} still due={due} off={offOf(t)} avatar />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium">{a?.name ?? brand(n)}</span>
                      {word && <span className="truncate text-xs text-muted-foreground">{word}</span>}
                    </span>
                  </div>
                );
              })}
            </HoverCardContent>
          </HoverCard>
        );
      })}
    </span>
  );
}
