"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon, HeartIcon, ReplyIcon, ThumbsUpIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import type { SocialNetwork } from "@/lib/mock/social";
import type { NetComment, NetPerson } from "@/lib/mock/social-people";
import { SCROLL_POPOVER_LIST } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { NOW_MS } from "./model";
import { FILL } from "./network-icon";
import { ago } from "./post-preview";
import { brand } from "./rules";
import { AccountAvatar, SQUARE_AVATAR } from "./shared";

// A live page's people inside its network preview (designer 2026-12-08): the comment count opens the comments the
// way that network shows them, the like count opens who reacted. Network looks are theirs; the popover chrome and
// "Reply in Inbox" are Saella's. No reply box here: answering happens in the Inbox.

/** What a live page brings to its preview; absent in the composer. */
export type PreviewPeople = {
  comments: NetComment[];
  likers: NetPerson[];
  /** This post's comments in the Inbox; null where there is no inbox for the network (TikTok) or already in it. */
  inboxHref: string | null;
};
/** The page answering, as the network shows it. */
export type PageId = { name: string; handle?: string | null; kind?: string | null };

const n = (v: number) => v.toLocaleString("en-US");
const when = (iso: string) => ago(iso, NOW_MS) ?? "Just now";
const FIRST = 5;
const STEP = 10;

/** A count or label the user can click, keeping the network's text: a hover background, never an underline. */
export function CountButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      className={cn("h-auto rounded-md px-1 py-0.5 font-normal text-current hover:bg-muted hover:text-foreground aria-expanded:bg-muted", className)}
      {...props}
    />
  );
}

/** Facebook's and LinkedIn's small round like mark, in the network's own blue. */
export function LikeMark({ network, className }: { network: SocialNetwork; className?: string }) {
  return (
    <span className={cn("flex size-[18px] shrink-0 items-center justify-center rounded-full text-white", className)} style={{ backgroundColor: FILL[network] }}>
      <ThumbsUpIcon className="size-2.5 fill-current" aria-hidden />
    </span>
  );
}

/** Who reacted: a popover over the sheet (a dialog may not open over the sheet's own dialog, dialog.meta). */
export function PeoplePopover({
  network,
  people,
  total,
  children,
}: {
  network: SocialNetwork;
  people: NetPerson[];
  total: number;
  children: React.ReactNode;
}) {
  const reactions = network === "facebook" || network === "linkedin";
  const rest = total - people.length;
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-0 p-0">
        <PopoverHeader className="border-b px-3 py-2.5">
          <PopoverTitle>
            {reactions ? "Reactions" : "Likes"} <span className="font-normal text-muted-foreground tabular-nums">· {n(total)}</span>
          </PopoverTitle>
        </PopoverHeader>
        <ul className={cn("flex flex-col py-1", SCROLL_POPOVER_LIST)}>
          {people.map((p) => (
            <li key={p.handle} className="flex items-center gap-2.5 px-3 py-1.5">
              <span className="relative shrink-0">
                <AccountAvatar name={p.name} size="default" />
                {reactions && <LikeMark network={network} className="absolute -right-1 -bottom-1 size-4 ring-2 ring-popover" />}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{network === "instagram" || network === "threads" ? p.handle : p.name}</span>
                <span className="truncate text-xs text-muted-foreground">{network === "linkedin" ? p.headline : network === "facebook" ? null : p.name}</span>
              </span>
            </li>
          ))}
          {rest > 0 && <li className="px-3 py-2 text-xs text-muted-foreground">And {n(rest)} more</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** Below the opened comments: what the list leaves out, and the way to answer (the Inbox). */
function Foot({ network, rest, inboxHref }: { network: SocialNetwork; rest: number; inboxHref: string | null }) {
  if (rest <= 0 && !inboxHref) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-muted-foreground">{rest > 0 && `${n(rest)} more on ${brand(network)}`}</span>
      {inboxHref && (
        <Button variant="ghost" size="sm" className="-mr-2 font-normal" asChild>
          <Link href={inboxHref}>
            <ReplyIcon data-icon="inline-start" />
            Reply in Inbox
          </Link>
        </Button>
      )}
    </div>
  );
}

function useMore(count: number) {
  const [shown, setShown] = useState(FIRST);
  return { shown: Math.min(shown, count), more: shown < count, next: () => setShown(shown + STEP) };
}

/** The comments opened under a Facebook, Instagram, Threads or LinkedIn post, each in its network's own way. */
export function PostComments({ network, comments, total, page, inboxHref }: { network: SocialNetwork; comments: NetComment[]; total: number; page: PageId; inboxHref: string | null }) {
  const { shown, more, next } = useMore(comments.length);
  const list = comments.slice(0, shown);
  const rest = more ? 0 : total - comments.length;
  const pageName = network === "instagram" || network === "threads" ? (page.handle ?? page.name) : page.name;
  const moreLabel = network === "linkedin" ? "Load more comments" : network === "threads" ? "Show more replies" : "View more comments";

  return (
    <div className={cn("flex flex-col gap-3", network === "threads" ? "pt-1" : "px-4 pt-2 pb-3", network === "instagram" && "px-3")}>
      {(network === "facebook" || network === "linkedin") && (
        <span className={cn("flex items-center gap-1 font-semibold text-muted-foreground", network === "linkedin" ? "text-xs" : "text-sm")}>
          Most relevant <ChevronDownIcon className="size-3.5" aria-hidden />
        </span>
      )}
      {network === "threads" && <span className="border-t pt-3 text-[15px] font-semibold">Replies</span>}
      {/* One box that scrolls (designer 2026-12-08): many comments don't stretch the preview; "View more" loads into it.
          The top padding leaves room for the first comment's reactions bar. */}
      <div
        tabIndex={0}
        role="region"
        aria-label={network === "threads" ? "Replies" : "Comments"}
        className="-mx-1 flex max-h-80 flex-col gap-3 overflow-y-auto overscroll-contain rounded-md px-1 pt-1 outline-none [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className={cn("flex flex-col", network === "threads" ? "" : "gap-3")}>
          {list.map((c) =>
            network === "facebook" ? (
              <FacebookRow key={c.id} c={c} pageName={pageName} />
            ) : network === "instagram" ? (
              <InstagramRow key={c.id} c={c} pageName={pageName} />
            ) : network === "threads" ? (
              <ThreadsRow key={c.id} c={c} pageName={pageName} />
            ) : (
              <LinkedInRow key={c.id} c={c} page={page} />
            )
          )}
        </div>
        {more && (
          <CountButton className={cn("-mx-1 w-fit font-semibold text-muted-foreground", network === "linkedin" ? "text-xs" : "text-sm")} onClick={next}>
            {moreLabel}
          </CountButton>
        )}
      </div>
      <Foot network={network} rest={rest} inboxHref={inboxHref} />
    </div>
  );
}

// ── Reacting as the page (designer 2026-12-08): mock state, local to the preview, nothing is sent.

type Reaction = { key: string; label: string; emoji: string; color: string };
// The networks' own reaction sets and colours, like the network marks (FILL): theirs, not Saella colours.
const REACTIONS: Record<"facebook" | "linkedin", Reaction[]> = {
  facebook: [
    { key: "like", label: "Like", emoji: "👍", color: "#0866FF" },
    { key: "love", label: "Love", emoji: "❤️", color: "#F33E58" },
    { key: "care", label: "Care", emoji: "🥰", color: "#F7B125" },
    { key: "haha", label: "Haha", emoji: "😆", color: "#F7B125" },
    { key: "wow", label: "Wow", emoji: "😮", color: "#F7B125" },
    { key: "sad", label: "Sad", emoji: "😢", color: "#F7B125" },
    { key: "angry", label: "Angry", emoji: "😡", color: "#E9710F" },
  ],
  linkedin: [
    { key: "like", label: "Like", emoji: "👍", color: "#0A66C2" },
    { key: "celebrate", label: "Celebrate", emoji: "👏", color: "#44712E" },
    { key: "support", label: "Support", emoji: "🫶", color: "#715E86" },
    { key: "love", label: "Love", emoji: "❤️", color: "#B24020" },
    { key: "insightful", label: "Insightful", emoji: "💡", color: "#915907" },
    { key: "funny", label: "Funny", emoji: "😂", color: "#1A707E" },
  ],
};
/** The heart networks' red once liked. */
const HEART: Partial<Record<SocialNetwork, string>> = { instagram: "#FF3040", threads: "#FF3040", tiktok: "#FE2C55" };

export const reactionOf = (network: SocialNetwork, key: string | null) =>
  key ? (REACTIONS[network === "linkedin" ? "linkedin" : "facebook"].find((r) => r.key === key) ?? null) : null;

/** A reaction's mark: the round blue like, or the reaction's emoji. */
export function ReactionIcon({ network, r, className }: { network: SocialNetwork; r: Reaction; className?: string }) {
  if (r.key === "like") return <LikeMark network={network} className={className} />;
  return (
    <span aria-hidden className={cn("flex size-[18px] shrink-0 items-center justify-center text-sm leading-none", className)}>
      {r.emoji}
    </span>
  );
}

/** Facebook's and LinkedIn's Like: a click likes or takes it back; resting on it (or reaching it from the keyboard)
 *  for half a second pops the network's reactions above it. Esc closes the bar before the sheet. */
export function Reactable({
  network,
  value,
  onChange,
  className,
  children,
}: {
  network: "facebook" | "linkedin";
  value: string | null;
  onChange: (key: string | null) => void;
  className?: string;
  children: (cur: Reaction | null) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const trigger = useRef<HTMLButtonElement>(null);
  const later = (v: boolean, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(v), ms);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    // Capture on window runs before the sheet's own Esc (on document), so Esc closes only the bar.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);
  const pick = (key: string) => {
    window.clearTimeout(timer.current);
    setOpen(false);
    onChange(value === key ? null : key);
  };
  const cur = reactionOf(network, value);
  return (
    <span
      className="relative inline-flex"
      onPointerEnter={() => later(true, 500)}
      onPointerLeave={() => later(false, 300)}
      onFocus={(e) => {
        if (e.target === trigger.current && e.target.matches(":focus-visible")) later(true, 500);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) later(false, 0);
      }}
    >
      <CountButton
        ref={trigger}
        aria-pressed={!!cur}
        className={cn(cur && "font-semibold", className)}
        style={cur ? { color: cur.color } : undefined}
        onClick={() => pick(value ?? "like")}
      >
        {children(cur)}
      </CountButton>
      {open && (
        // The bottom padding bridges the gap, so moving up from Like onto the bar keeps it open.
        <span role="group" aria-label="Reactions" className="absolute bottom-full left-0 z-30 pb-1.5">
          <span className="flex items-center gap-0.5 rounded-full bg-card px-1.5 py-1 shadow-float ring-1 ring-border duration-150 animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-1 motion-reduce:animate-none">
            {REACTIONS[network].map((r) => (
              <Button
                key={r.key}
                variant="ghost"
                size="icon"
                aria-label={r.label}
                aria-pressed={value === r.key}
                onClick={() => pick(r.key)}
                className="size-10 origin-bottom rounded-full p-0 transition-transform duration-150 hover:scale-125 hover:bg-transparent focus-visible:scale-125 motion-reduce:transition-none"
              >
                <ReactionIcon network={network} r={r} className="size-8 text-[28px] [&_svg]:size-4" />
              </Button>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}

/** Instagram's, Threads' and TikTok's heart: a click likes (filled red), another takes it back. */
export function HeartToggle({
  network,
  on,
  onToggle,
  className,
  iconClassName,
}: {
  network: SocialNetwork;
  on: boolean;
  onToggle: () => void;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <CountButton aria-label="Like" aria-pressed={on} className={cn("p-0", className)} onClick={onToggle}>
      {/* Re-keyed so a like pops the heart (small → full), as the apps do; taking it back doesn't animate. */}
      <HeartIcon
        key={String(on)}
        className={cn(iconClassName, on && "fill-current duration-300 ease-out animate-in zoom-in-50 motion-reduce:animate-none")}
        style={on ? { color: HEART[network] } : undefined}
        aria-hidden
      />
    </CountButton>
  );
}

/** Double-tapping the photo or video (Instagram, TikTok) likes it: a big heart swells in the middle and fades, as in the
 *  apps. Re-keyed per tap; skipped when the viewer asks for less motion (the like itself still lands). */
export function LikeBurst({ network, tap }: { network: SocialNetwork; tap: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !tap || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = el.animate(
      [
        { transform: "scale(0)", opacity: 0 },
        { transform: "scale(1.2)", opacity: 1, offset: 0.25 },
        { transform: "scale(1)", opacity: 1, offset: 0.45 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { duration: 900, easing: "ease-out", fill: "forwards" }
    );
    return () => a.cancel();
  }, [tap]);
  if (!tap) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      <HeartIcon
        ref={ref}
        className="size-24 fill-current opacity-0 drop-shadow-lg"
        strokeWidth={0}
        style={{ color: network === "tiktok" ? HEART.tiktok : "#FFFFFF" }}
      />
    </span>
  );
}

// Facebook: a grey bubble with the name over the text, "time · Like · Reply" under it; the page's answer nested and
// marked "Author". The pill on the bubble's corner counts reactions, with the page's own once it reacts.
function FacebookComment({ who, text, at, likes, author, small }: { who: string; text: string; at: string; likes: number; author?: boolean; small?: boolean }) {
  const [mine, setMine] = useState<string | null>(null);
  const r = reactionOf("facebook", mine);
  const count = likes + (r ? 1 : 0);
  return (
    <div className="flex gap-2">
      <AccountAvatar name={who} size={small ? "sm" : "default"} />
      <div className="flex min-w-0 flex-col">
        <div className="relative w-fit max-w-full rounded-2xl bg-muted px-3 py-2">
          <p className="text-[13px] font-semibold">
            {who}
            {author && <span className="font-normal text-muted-foreground"> · Author</span>}
          </p>
          <p className="text-[15px] leading-snug break-words">{text}</p>
          {count > 0 && (
            <span className="absolute -right-3 -bottom-2.5 flex items-center gap-1 rounded-full bg-card py-0.5 pr-1.5 pl-0.5 text-xs text-muted-foreground ring-1 ring-border">
              <span className="flex -space-x-1">
                {(likes > 0 || r?.key === "like") && <LikeMark network="facebook" className="size-4" />}
                {r && r.key !== "like" && <ReactionIcon network="facebook" r={r} className="size-4 text-xs" />}
              </span>
              {count}
            </span>
          )}
        </div>
        <span className="flex items-center gap-2 px-2 pt-0.5 text-xs text-muted-foreground">
          <span className="px-1">{when(at)}</span>
          <Reactable network="facebook" value={mine} onChange={setMine} className="text-xs font-semibold">
            {(cur) => cur?.label ?? "Like"}
          </Reactable>
          <span className="font-semibold">Reply</span>
        </span>
      </div>
    </div>
  );
}

function FacebookRow({ c, pageName }: { c: NetComment; pageName: string }) {
  return (
    <div className="flex flex-col gap-2">
      <FacebookComment who={c.person.name} text={c.text} at={c.at} likes={c.likes} />
      {c.reply && (
        <div className="pl-10">
          <FacebookComment who={pageName} text={c.reply.text} at={c.reply.at} likes={0} author small />
        </div>
      )}
    </div>
  );
}

// Instagram: handle in bold leading the text, "time · N likes · Reply" under it, a small heart on the right.
function InstagramComment({ who, text, at, likes, small }: { who: string; text: string; at: string; likes: number; small?: boolean }) {
  const [on, setOn] = useState(false);
  const count = likes + (on ? 1 : 0);
  return (
    <div className="flex gap-3">
      <AccountAvatar name={who} size={small ? "sm" : "default"} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm break-words">
          <span className="mr-1 font-semibold">{who}</span>
          {text}
        </p>
        <span className="flex gap-3 text-xs font-semibold text-muted-foreground">
          <span className="font-normal">{when(at)}</span>
          {count > 0 && <span>{count === 1 ? "1 like" : `${count} likes`}</span>}
          <span>Reply</span>
        </span>
      </div>
      <HeartToggle network="instagram" on={on} onToggle={() => setOn(!on)} className="size-6 shrink-0 text-muted-foreground" iconClassName="size-3" />
    </div>
  );
}

function InstagramRow({ c, pageName }: { c: NetComment; pageName: string }) {
  return (
    <div className="flex flex-col gap-3">
      <InstagramComment who={c.person.handle} text={c.text} at={c.at} likes={c.likes} />
      {c.reply && (
        <div className="pl-11">
          <InstagramComment who={pageName} text={c.reply.text} at={c.reply.at} likes={0} small />
        </div>
      )}
    </div>
  );
}

// Threads: avatar, handle · time, text, the heart with its count; the page's answer chained by the thread line.
function ThreadsBody({ who, text, at, likes }: { who: string; text: string; at: string; likes: number }) {
  const [on, setOn] = useState(false);
  const count = likes + (on ? 1 : 0);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="flex items-center gap-2">
        <span className="truncate text-[15px] font-semibold">{who}</span>
        <span className="text-[15px] text-muted-foreground">{when(at)}</span>
      </span>
      <p className="text-[15px] leading-snug break-words">{text}</p>
      <span className="-ml-1.5 flex items-center gap-0.5 text-sm text-muted-foreground">
        <HeartToggle network="threads" on={on} onToggle={() => setOn(!on)} className="size-7 text-foreground" iconClassName="size-4" />
        {count > 0 && count}
      </span>
    </div>
  );
}

function ThreadsRow({ c, pageName }: { c: NetComment; pageName: string }) {
  return (
    <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-t py-3">
      <div className="flex flex-col items-center">
        <AccountAvatar name={c.person.handle} size="default" className="size-9" />
        {c.reply && <span aria-hidden className="mt-1.5 w-0.5 grow rounded-full bg-border" />}
      </div>
      <ThreadsBody who={c.person.handle} text={c.text} at={c.at} likes={c.likes} />
      {c.reply && (
        <>
          <div className="flex justify-center pt-3">
            <AccountAvatar name={pageName} size="default" className="size-9" />
          </div>
          <div className="pt-3">
            <ThreadsBody who={pageName} text={c.reply.text} at={c.reply.at} likes={0} />
          </div>
        </>
      )}
    </div>
  );
}

// LinkedIn: a grey card with name, the person's headline, time on the right, the text; "Like · N | Reply" under it.
function LinkedInComment({
  who,
  sub,
  text,
  at,
  likes,
  avatar,
  author,
}: {
  who: string;
  sub: string | null;
  text: string;
  at: string;
  likes: number;
  avatar: React.ReactNode;
  author?: boolean;
}) {
  const [mine, setMine] = useState<string | null>(null);
  const r = reactionOf("linkedin", mine);
  const count = likes + (r ? 1 : 0);
  return (
    <div className="flex gap-2">
      {avatar}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="rounded-lg bg-muted px-3 py-2">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-sm font-semibold">{who}</span>
            {author && <span className="shrink-0 rounded-sm bg-background px-1 text-xs text-muted-foreground">Author</span>}
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{when(at)}</span>
          </div>
          {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
          <p className="mt-1.5 text-sm break-words">{text}</p>
        </div>
        <span className="flex items-center gap-1.5 px-2 pt-0.5 text-xs font-semibold text-muted-foreground">
          <Reactable network="linkedin" value={mine} onChange={setMine} className="text-xs font-semibold">
            {(cur) => cur?.label ?? "Like"}
          </Reactable>
          {count > 0 && (
            <span className="flex items-center gap-1 font-normal">
              <span aria-hidden>·</span>
              <span className="flex -space-x-1">
                {(likes > 0 || r?.key === "like") && <LikeMark network="linkedin" className="size-4" />}
                {r && r.key !== "like" && <ReactionIcon network="linkedin" r={r} className="size-4 text-xs" />}
              </span>
              {count}
            </span>
          )}
          <span aria-hidden className="mx-1 h-3 w-px bg-border" />
          <span>Reply</span>
        </span>
      </div>
    </div>
  );
}

function LinkedInRow({ c, page }: { c: NetComment; page: PageId }) {
  return (
    <div className="flex flex-col gap-2">
      <LinkedInComment
        who={c.person.name}
        sub={c.person.headline}
        text={c.text}
        at={c.at}
        likes={c.likes}
        avatar={<AccountAvatar name={c.person.name} size="default" />}
      />
      {c.reply && (
        <div className="pl-10">
          <LinkedInComment
            who={page.name}
            sub={null}
            text={c.reply.text}
            at={c.reply.at}
            likes={0}
            author
            avatar={<AccountAvatar name={page.name} size="sm" className={cn(page.kind !== "linkedin_member" && SQUARE_AVATAR)} />}
          />
        </div>
      )}
    </div>
  );
}

// TikTok: name small and grey over the text, "time  Reply" under it, a heart with its count on the right.
function TikTokComment({ who, text, at, likes, creator }: { who: string; text: string; at: string; likes: number; creator?: boolean }) {
  const [on, setOn] = useState(false);
  const count = likes + (on ? 1 : 0);
  return (
    <div className="flex gap-2.5">
      <AccountAvatar name={who} size={creator ? "sm" : "default"} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-xs text-muted-foreground">
          {who}
          {creator && <span className="font-semibold text-foreground"> · Creator</span>}
        </span>
        <p className="text-sm leading-snug break-words">{text}</p>
        <span className="flex gap-4 pt-0.5 text-xs text-muted-foreground">
          <span>{when(at)}</span>
          <span className="font-semibold">Reply</span>
        </span>
      </div>
      <span className="flex w-7 shrink-0 flex-col items-center text-xs text-muted-foreground">
        <HeartToggle network="tiktok" on={on} onToggle={() => setOn(!on)} className="size-7" iconClassName="size-4" />
        {count > 0 && count}
      </span>
    </div>
  );
}

/** TikTok: the comments slide up from the bottom of the video, "N comments" with ×, a heart and count on each row.
 *  Esc closes it before the sheet. */
export function TikTokComments({
  open,
  onClose,
  comments,
  total,
  page,
}: {
  open: boolean;
  onClose: () => void;
  comments: NetComment[];
  total: number;
  page: PageId;
}) {
  const { shown, more, next } = useMore(comments.length);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    // Capture on window runs before the sheet's own Esc (on document), so Esc closes only the panel.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);
  const rest = more ? 0 : total - comments.length;
  return (
    <div
      role="region"
      aria-label="Comments"
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "absolute inset-x-0 bottom-0 z-20 flex h-[72%] flex-col rounded-t-xl bg-background transition-transform duration-300 ease-standard motion-reduce:transition-none",
        open ? "translate-y-0" : "translate-y-full"
      )}
    >
      <div className="relative flex shrink-0 items-center justify-center px-10 py-3">
        <span className="text-xs font-semibold tabular-nums">{n(total)} comments</span>
        <Button ref={closeRef} variant="ghost" size="icon-sm" className="absolute top-1.5 right-1.5 hover:bg-muted" aria-label="Close comments" onClick={onClose}>
          <XIcon />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-3 pb-3">
        {comments.slice(0, shown).map((c) => (
          <div key={c.id} className="flex flex-col gap-3">
            <TikTokComment who={c.person.name} text={c.text} at={c.at} likes={c.likes} />
            {c.reply && (
              <div className="pl-10">
                <TikTokComment who={page.handle ?? page.name} text={c.reply.text} at={c.reply.at} likes={0} creator />
              </div>
            )}
          </div>
        ))}
        {more && (
          <CountButton className="-mx-1 w-fit text-xs font-semibold text-muted-foreground" onClick={next}>
            View more
          </CountButton>
        )}
        {rest > 0 && <span className="text-xs text-muted-foreground">{n(rest)} more on TikTok</span>}
      </div>
    </div>
  );
}
