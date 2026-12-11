"use client";

import { useRef, useState } from "react";
import {
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EarthIcon,
  EllipsisIcon,
  ForwardIcon,
  HeartIcon,
  ImageIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  MusicIcon,
  Repeat2Icon,
  SendIcon,
  Share2Icon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Hint } from "@/components/saella/hint";
import { cn } from "@/lib/utils";
import type { SocialMedia, SocialNetwork } from "@/lib/mock/social";
import { FILL } from "./network-icon";
import {
  CountButton,
  HeartToggle,
  LikeBurst,
  LikeMark,
  PeoplePopover,
  PostComments,
  Reactable,
  ReactionIcon,
  reactionOf,
  TikTokComments,
  type PreviewPeople,
} from "./preview-people";
import { brand } from "./rules";
import { AccountAvatar, MediaTile, PlayVideoContext, SQUARE_AVATAR } from "./shared";

export type PreviewMedia = SocialMedia & { preview?: string };

// The post as it sits in each network's feed today (Mobbin refs 2026-12-03: TikTok/Instagram/Threads iOS, LinkedIn
// web): each network's header, where it folds the text, how it lays out media, and its own action row. Drawn with
// Saella tokens so it follows the app theme; the video networks are always dark, as the apps are (a `dark` scope).
const FOLD: Record<SocialNetwork, { chars: number; lines: number }> = {
  facebook: { chars: 480, lines: 5 },
  instagram: { chars: 125, lines: 2 },
  threads: { chars: 500, lines: 12 },
  linkedin: { chars: 210, lines: 3 },
  tiktok: { chars: 90, lines: 2 },
  youtube: { chars: 100, lines: 2 },
  pinterest: { chars: 100, lines: 2 },
};
const VERTICAL: SocialNetwork[] = ["tiktok", "youtube"];
/** The width each network's preview is drawn at (the max-w classes below), so what sits above a preview can line up
 *  with it (designer 2026-12-08: the page's note sat wider than its preview). */
export function previewWidth(network: SocialNetwork) {
  if (VERTICAL.includes(network)) return 288;
  return ({ instagram: 468, threads: 520, pinterest: 360, linkedin: 555 } as Partial<Record<SocialNetwork, number>>)[network] ?? 500;
}

function fold(text: string, chars: number, lines: number) {
  const ls = text.split("\n");
  let shown = ls.slice(0, lines).join("\n");
  if (Array.from(shown).length > chars) {
    shown = Array.from(shown).slice(0, chars).join("");
    const cut = shown.lastIndexOf(" ");
    if (cut > chars * 0.6) shown = shown.slice(0, cut);
  }
  return { shown: shown.replace(/[.,;:!?]+$/, ""), cut: shown.length < text.length };
}

/** Hashtags and links in the link colour, as the networks show them. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(#[\p{L}\p{N}_]+|https?:\/\/\S+|\b[\w-]+(?:\.[a-z]{2,})+\/\S*)/u).map((part, i) =>
        i % 2 ? (
          <span key={i} className="text-info-soft-foreground">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </>
  );
}

function Collage({ media, ratio }: { media: PreviewMedia[]; ratio: string }) {
  if (!media.length) return null;
  if (media.length === 1) return <MediaTile media={media[0]} className={cn("w-full", ratio)} />;
  const shown = media.slice(0, 4);
  return (
    <div className="grid grid-cols-2 gap-0.5">
      {shown.map((m, i) => (
        <div key={i} className={cn("relative", media.length === 3 && i === 0 && "col-span-2")}>
          <MediaTile media={m} className={cn("w-full", media.length === 3 && i === 0 ? "aspect-video" : "aspect-square")} />
          {i === 3 && media.length > 4 && (
            <span className="absolute inset-0 flex items-center justify-center bg-foreground/50 text-2xl font-medium text-background">
              +{media.length - 4}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Instagram's carousel (designer 2026-12-07: the preview showed only the first of several photos): one photo at a
 *  time at 4:5, "1/3" in the top right corner, round arrows over the sides, and the dots on their own line right under
 *  the photo, above the action icons (Mobbin, Instagram iOS: dwellmagazine, samleefin18). */
function useCarousel(count: number) {
  const [i, setI] = useState(0);
  // Photos removed in the composer: never point past the last one.
  const at = Math.min(i, Math.max(count - 1, 0));
  return { at, prev: () => setI(Math.max(at - 1, 0)), next: () => setI(Math.min(at + 1, count - 1)) };
}

function CarouselSlides({ media, at, prev, next, className }: { media: PreviewMedia[]; at: number; prev: () => void; next: () => void; className: string }) {
  const many = media.length > 1;
  // Solid with a border and shadow, so the arrow shows on a white photo too (designer 2026-12-07: it was lost on a
  // screenshot).
  const arrow = "absolute top-1/2 z-10 size-8 -translate-y-1/2 rounded-full border bg-background text-foreground shadow-md hover:bg-background";
  // Drag or swipe the photo sideways, as in the app.
  const startX = useRef<number | null>(null);
  return (
    <div
      className={cn("relative touch-pan-y overflow-hidden select-none", many && "cursor-grab active:cursor-grabbing", className)}
      role={many ? "group" : undefined}
      aria-roledescription={many ? "carousel" : undefined}
      onPointerDown={(e) => {
        if (many && !(e.target as HTMLElement).closest("button")) startX.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (startX.current === null) return;
        const dx = e.clientX - startX.current;
        startX.current = null;
        if (dx < -40) next();
        else if (dx > 40) prev();
      }}
      onPointerLeave={() => (startX.current = null)}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="flex h-full transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `translateX(-${at * 100}%)` }}>
        {media.map((m, k) => (
          <MediaTile key={k} media={m} className="h-full w-full shrink-0" />
        ))}
      </div>
      {many && (
        <>
          <span className="absolute top-3 right-3 rounded-full bg-foreground/70 px-2 py-0.5 text-xs font-medium text-background tabular-nums">
            {at + 1}/{media.length}
          </span>
          {at > 0 && (
            <Button variant="ghost" size="icon-sm" className={cn(arrow, "left-2")} aria-label="Previous photo" onClick={prev}>
              <ChevronLeftIcon />
            </Button>
          )}
          {at < media.length - 1 && (
            <Button variant="ghost" size="icon-sm" className={cn(arrow, "right-2")} aria-label="Next photo" onClick={next}>
              <ChevronRightIcon />
            </Button>
          )}
        </>
      )}
    </div>
  );
}

/** The carousel's dots: the shown photo in the network's blue, at most five as Instagram keeps it short. */
function CarouselDots({ count, at }: { count: number; at: number }) {
  if (count < 2) return null;
  const start = Math.min(Math.max(at - 2, 0), Math.max(count - 5, 0));
  return (
    <span aria-hidden className="flex justify-center gap-1 pt-2.5">
      {Array.from({ length: Math.min(count, 5) }, (_, k) => start + k).map((k) => (
        <span key={k} className={cn("size-1.5 rounded-full", k === at ? "bg-info" : "bg-muted-foreground/40")} />
      ))}
    </span>
  );
}

/** Where the network would show a photo but the post has none yet. */
function EmptyMedia({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center justify-center bg-muted text-subtle-foreground", className)}>
      <ImageIcon className="size-6" aria-hidden />
    </div>
  );
}

const n = (v?: number) => (typeof v === "number" ? v.toLocaleString("en-US") : undefined);

/** A labelled action, as Facebook and LinkedIn print them. */
function LabelBar({
  items,
  divider,
  like,
  onComment,
  commentsOpen,
}: {
  items: [typeof HeartIcon, string][];
  divider: boolean;
  /** A live page: Like reacts as the page (with the reactions bar on hover). */
  like?: React.ReactNode;
  onComment?: () => void;
  commentsOpen?: boolean;
}) {
  return (
    <div className={cn("mx-3 flex items-center justify-around py-1 text-sm font-medium text-muted-foreground", divider && "border-t")}>
      {items.map(([Icon, label]) =>
        label === "Like" && like ? (
          <span key={label}>{like}</span>
        ) : // A live page: Comment opens the comments, as on the network (designer 2026-12-08).
        label === "Comment" && onComment ? (
          <CountButton key={label} className="gap-1.5 px-2 py-2 text-sm font-medium" aria-expanded={commentsOpen} onClick={onComment}>
            <Icon className="size-[18px]" aria-hidden />
            {label}
          </CountButton>
        ) : (
          <span key={label} className="flex items-center gap-1.5 px-2 py-2">
            <Icon className="size-[18px]" aria-hidden />
            {label}
          </span>
        )
      )}
    </div>
  );
}

/** The post as the network shows it, and its video full size in a modal on click (designer 2026-12-10: every network
 *  with a video). TikTok / Shorts: the phone itself, large; the small phone (review) opens it from anywhere on it. Other
 *  networks: the video alone, large, with its controls when it's an upload. */
export function PostPreview(props: React.ComponentProps<typeof PreviewBody>) {
  const [watch, setWatch] = useState<{ media: PreviewMedia | null } | null>(null);
  const vertical = VERTICAL.includes(props.network);
  const who = props.handle ? `@${props.handle}` : props.name;
  return (
    <>
      <PlayVideoContext.Provider value={props.large ? null : (m) => setWatch({ media: m })}>
        {props.compact && vertical ? (
          <div className="relative">
            <PreviewBody {...props} />
            <Hint label="Watch full size">
              <Button
                variant="ghost"
                aria-label={`Watch ${who}'s ${brand(props.network)} full size`}
                className="absolute inset-0 size-full rounded-xl p-0 hover:bg-foreground/5"
                onClick={() => setWatch({ media: props.media[0] ?? null })}
              />
            </Hint>
          </div>
        ) : (
          <PreviewBody {...props} />
        )}
      </PlayVideoContext.Provider>
      <Dialog open={watch !== null} onOpenChange={(o) => !o && setWatch(null)}>
        <DialogContent className="w-auto gap-3 sm:max-w-none">
          <DialogTitle className="pr-8 text-sm font-medium">
            {who} · {brand(props.network)}
          </DialogTitle>
          <PlayVideoContext.Provider value={null}>
            {vertical ? (
              <PreviewBody {...props} compact={false} large />
            ) : (
              watch?.media && (
                // At the video's own shape (16:9 when unknown), as big as the screen allows.
                <MediaTile
                  media={watch.media}
                  playing
                  className="rounded-lg"
                  style={(() => {
                    const r = watch.media.width && watch.media.height ? watch.media.width / watch.media.height : 16 / 9;
                    return { aspectRatio: r, width: `min(56rem, calc(100vw - 4rem), calc((100dvh - 8rem) * ${r}))` };
                  })()}
                />
              )
            )}
          </PlayVideoContext.Provider>
        </DialogContent>
      </Dialog>
    </>
  );
}

function PreviewBody({
  network,
  name,
  handle,
  text,
  media,
  metrics,
  people,
  ago,
  kind,
  aiLabel,
  compact,
  large,
}: {
  network: SocialNetwork;
  name: string;
  handle?: string | null;
  text: string;
  media: PreviewMedia[];
  /** Live numbers once the post is out; absent in the composer. */
  metrics?: Record<string, number> | null;
  /** A live page's comments and who reacted: the counts open them (post sheet only, designer 2026-12-08). */
  people?: PreviewPeople | null;
  /** "2h", "Just now". */
  ago?: string;
  /** The page's account kind: a LinkedIn member profile is round, a company page (default) square. */
  kind?: string | null;
  /** Media marked as made with AI: Instagram shows its "AI info" label under the name (PRD-12 AC-SOC-P-06). */
  aiLabel?: boolean;
  /** TikTok, Shorts: a small phone (New post › Review, ~168px wide beside the TikTok settings), smaller icons and text. */
  compact?: boolean;
  /** TikTok, Shorts: the full-size phone in a modal (New post › Review, click the small one), as tall as the screen allows. */
  large?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const slides = useCarousel(media.length);
  const { chars, lines } = FOLD[network];
  // The small phone (New post's review) is about half as wide: fold the caption shorter so it stays clear of the play button.
  const { shown, cut } = open ? { shown: text, cut: false } : fold(text, compact ? Math.round(chars * 0.5) : chars, lines);
  const m = metrics ?? {};
  const when = ago ?? "Just now";
  const user = handle ?? name;
  // The comments, opened from a count or the comment button; TikTok slides them up over the video.
  const [talk, setTalk] = useState(false);
  const talkRef = useRef<HTMLButtonElement>(null);
  const closeTalk = () => {
    setTalk(false);
    talkRef.current?.focus();
  };
  const page = { name, handle, kind };
  const total = m.comments ?? 0;
  const canTalk = !!people && total > 0;
  const comments = canTalk && (
    <PostComments network={network} comments={people.comments} total={total} page={page} inboxHref={people.inboxHref} />
  );
  // The page's own like or reaction on a live page (mock, nothing is sent): the count and who reacted include it.
  const [mine, setMine] = useState<string | null>(null);
  const likeTotal = (m.likes ?? 0) + (mine ? 1 : 0);
  const likers = people ? (mine ? [{ name, handle: user, headline: "" }, ...people.likers] : people.likers) : [];
  // Double-tap on the photo or video likes it (never un-likes), with the big heart (Instagram, TikTok).
  const [tap, setTap] = useState(0);
  const doubleLike = (e: React.MouseEvent) => {
    if (!people || (e.target as HTMLElement).closest("button")) return;
    if (!mine) setMine("like");
    setTap((t) => t + 1);
  };
  const heart = (className: string, iconClassName: string) => (
    <HeartToggle network={network} on={!!mine} onToggle={() => setMine(mine ? null : "like")} className={className} iconClassName={iconClassName} />
  );
  /** The like count, opening who reacted on a live page. */
  const likes = (content: React.ReactNode, className: string) =>
    people && likeTotal ? (
      <PeoplePopover network={network} people={likers} total={likeTotal}>
        <CountButton className={className}>{content}</CountButton>
      </PeoplePopover>
    ) : (
      <span className={cn(className, "mx-0")}>{content}</span>
    );

  const more = (label: string, className?: string) =>
    cut && (
      <>
        {"… "}
        <Button variant="link" className={cn("h-auto border-0 p-0 align-baseline text-muted-foreground hover:text-foreground hover:no-underline", className)} onClick={() => setOpen(true)}>
          {label}
        </Button>
      </>
    );

  // TikTok, Shorts: full-height video, caption over its foot, the action rail on the right. Always dark.
  if (VERTICAL.includes(network)) {
    const rail: [typeof HeartIcon, string | undefined, string][] =
      network === "youtube"
        ? [
            [ThumbsUpIcon, n(m.likes), "Like"],
            [ThumbsDownIcon, undefined, "Dislike"],
            [MessageSquareIcon, n(m.comments), "Comments"],
            [ForwardIcon, n(m.shares), "Share"],
          ]
        : [
            [HeartIcon, people ? n(likeTotal) : n(m.likes), "Like"],
            [MessageCircleIcon, n(m.comments), "Comments"],
            [BookmarkIcon, n(m.saves), "Save"],
            [ForwardIcon, n(m.shares), "Share"],
          ];
    return (
      <div className={cn("dark mx-auto", compact ? "w-42" : large ? "w-[min(24rem,calc((100dvh-8rem)*9/16))]" : "w-full max-w-72")}>
        <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-background text-foreground" onDoubleClick={doubleLike}>
          {media[0] ? <MediaTile media={media[0]} playing={large} className="absolute inset-0" /> : <div className="absolute inset-0 bg-muted" />}
          <LikeBurst network={network} tap={tap} />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-background/85 to-transparent" />
          <div className={cn("absolute right-2 flex flex-col items-center", compact ? "bottom-3 gap-2.5" : "bottom-4 gap-4")}>
            {network !== "youtube" && <AccountAvatar name={name} size={compact ? "sm" : "default"} className={compact ? "size-7" : "size-10"} />}
            {rail.map(([Icon, count, label]) => {
              const icon = (
                <Icon className={cn(compact ? "size-5" : "size-7", Icon !== ForwardIcon && "fill-current")} strokeWidth={Icon === ForwardIcon ? 2.25 : 1.5} aria-label={label} />
              );;
              // A live page: the heart likes it (TikTok doesn't list who liked a video, so the count stays a number);
              // the comment icon slides the comments up, as in the app.
              if (label === "Like" && people && network === "tiktok")
                return (
                  <span key={label} className="flex flex-col items-center gap-0.5 text-xs font-semibold drop-shadow">
                    {heart("size-auto rounded-lg p-1 hover:bg-foreground/15 [&_svg]:fill-current", "size-7")}
                    {count}
                  </span>
                );
              return label === "Comments" && canTalk ? (
                <CountButton
                  key={label}
                  ref={talkRef}
                  className="flex-col gap-0.5 rounded-lg p-1 text-xs font-semibold drop-shadow hover:bg-foreground/15"
                  aria-expanded={talk}
                  onClick={() => setTalk(true)}
                >
                  {icon}
                  {count}
                </CountButton>
              ) : (
                <span key={label} className="flex flex-col items-center gap-0.5 text-xs font-semibold drop-shadow">
                  {icon}
                  {count}
                </span>
              );
            })}
          </div>
          <div className={cn("absolute inset-x-0 bottom-0 flex flex-col gap-1 drop-shadow", compact ? "py-2.5 pr-10 pl-2.5" : "py-3 pr-14 pl-3")}>
            <span className={cn("font-semibold", compact ? "text-xs" : "text-[15px]")}>{network === "youtube" ? `@${user}` : user}</span>
            <p className={cn("leading-snug whitespace-pre-wrap break-words", compact ? "text-xs" : "text-sm")}>
              <Rich text={shown} />
              {more("more", "font-semibold text-foreground")}
            </p>
            {network !== "youtube" && (
              <span className="flex min-w-0 items-center gap-1.5 text-xs">
                <MusicIcon className="size-3 shrink-0" aria-hidden />
                <span className="truncate">Original sound · {user}</span>
              </span>
            )}
          </div>
          {canTalk && <TikTokComments open={talk} onClose={closeTalk} comments={people.comments} total={total} page={page} />}
        </div>
      </div>
    );
  }

  // Instagram: photo first (4:5), icon-only actions, likes, then the caption led by the handle; time last.
  if (network === "instagram") {
    return (
      <div className="mx-auto flex w-full max-w-[468px] flex-col overflow-hidden rounded-lg border bg-card">
        <div className="flex items-center gap-2.5 px-3 py-2.5">
          <span className="rounded-full p-0.5 ring-2 ring-primary/70">
            <AccountAvatar name={name} size="default" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold">{user}</span>
            {aiLabel && <span className="text-xs text-muted-foreground">AI info</span>}
          </span>
          <EllipsisIcon className="size-5" aria-hidden />
        </div>
        <div className="relative" onDoubleClick={doubleLike}>
          {media.length ? (
            <CarouselSlides media={media} {...slides} className="aspect-[4/5] w-full" />
          ) : (
            <EmptyMedia className="aspect-[4/5] w-full" />
          )}
          <LikeBurst network={network} tap={tap} />
        </div>
        <CarouselDots count={media.length} at={slides.at} />
        <div className={cn("flex items-center gap-4 px-3 pb-2", media.length > 1 ? "pt-1" : "pt-3")}>
          {people ? heart("-m-1 size-8 rounded-full", "size-6") : <HeartIcon className="size-6" aria-label="Like" />}
          {canTalk ? (
            <CountButton className="-m-1 size-8 rounded-full p-0" aria-label="Comments" aria-expanded={talk} onClick={() => setTalk(!talk)}>
              <MessageCircleIcon className="size-6 -scale-x-100" aria-hidden />
            </CountButton>
          ) : (
            <MessageCircleIcon className="size-6 -scale-x-100" aria-label="Comment" />
          )}
          <Repeat2Icon className="size-6" aria-label="Repost" />
          <SendIcon className="size-6" aria-label="Share" />
          <BookmarkIcon className="ml-auto size-6" aria-label="Save" />
        </div>
        <div className="flex flex-col gap-1 px-3 pb-3">
          {m.likes !== undefined && likes(`${n(likeTotal)} likes`, "-mx-1 w-fit text-sm font-semibold text-foreground")}
          <p className="text-sm whitespace-pre-wrap break-words">
            <span className="mr-1 font-semibold">{user}</span>
            <Rich text={shown} />
            {more("more")}
          </p>
          {canTalk && !talk && (
            <CountButton className="-mx-1 w-fit text-sm text-muted-foreground" aria-expanded={false} onClick={() => setTalk(true)}>
              {total === 1 ? "View 1 comment" : `View all ${n(total)} comments`}
            </CountButton>
          )}
          <span className="text-xs text-muted-foreground">{when}</span>
        </div>
        {talk && <div className="border-t pt-1">{comments}</div>}
      </div>
    );
  }

  // Threads: avatar, then name · time, text, media as a row of separately rounded tiles (a carousel past two), and
  // icon actions with counts beside. No thread line: that only joins replies in a chain.
  if (network === "threads") {
    return (
      <div className="mx-auto flex w-full max-w-[520px] gap-3 rounded-lg border bg-card px-4 pt-4 pb-3">
        <AccountAvatar name={name} size="default" className="size-9" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold">{user}</span>
            <span className="text-[15px] text-muted-foreground">{when}</span>
            <EllipsisIcon className="ml-auto size-5 text-muted-foreground" aria-hidden />
          </div>
          <p className="text-[15px] leading-snug whitespace-pre-wrap break-words">
            <Rich text={shown} />
            {more("more")}
          </p>
          {media.length > 0 && (
            // Every photo, side by side; past two the row scrolls sideways, as in the app (designer 2026-12-07).
            <div className="mt-1.5 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {media.map((x, i) => (
                <MediaTile
                  key={i}
                  media={x}
                  className={cn(
                    "shrink-0 rounded-lg",
                    media.length === 1 ? "aspect-[4/5] w-3/4" : media.length === 2 ? "aspect-[3/4] w-[calc(50%-3px)]" : "aspect-[3/4] w-[44%]"
                  )}
                />
              ))}
            </div>
          )}
          <div className="mt-1.5 -ml-1.5 flex items-center gap-4 text-sm text-muted-foreground">
            {(
              [
                [HeartIcon, n(m.likes), "Like"],
                [MessageCircleIcon, n(m.comments), "Reply"],
                // Threads reports reposts under their own name (MetricList); older numbers called them shares.
                [Repeat2Icon, n(m.reposts ?? m.shares), "Repost"],
                [SendIcon, undefined, "Share"],
              ] as const
            ).map(([Icon, count, label]) => {
              const content = (
                <>
                  <Icon className="size-5 text-foreground" aria-label={label} />
                  {count}
                </>
              );
              // A live page: the heart's count lists who liked it, the reply count opens the replies.
              // The heart likes it; its count lists who did.
              if (label === "Like" && people)
                return (
                  <span key={label} className="flex items-center">
                    {heart("size-8 text-foreground", "size-5")}
                    {!!likeTotal && likes(n(likeTotal), "-ml-1 px-1 py-1.5 text-sm")}
                  </span>
                );
              if (label === "Reply" && canTalk)
                return (
                  <CountButton key={label} className="gap-1 p-1.5 text-sm" aria-expanded={talk} onClick={() => setTalk(!talk)}>
                    {content}
                  </CountButton>
                );
              return (
                <span key={label} className="flex items-center gap-1 p-1.5">
                  {content}
                </span>
              );
            })}
          </div>
          {talk && comments}
        </div>
      </div>
    );
  }

  // Pinterest: the pin opened, as people meet it from the grid: tall rounded image, the action row with the red Save,
  // who posted it, the title, then the description (the grid alone would hide what Saella wrote).
  if (network === "pinterest") {
    const [title = "", ...rest] = text.split("\n");
    const desc = rest.join("\n").trim();
    return (
      <div className="mx-auto flex w-full max-w-[360px] flex-col gap-3">
        {media[0] ? <MediaTile media={media[0]} className="aspect-[2/3] w-full rounded-3xl" /> : <EmptyMedia className="aspect-[2/3] w-full rounded-3xl" />}
        <div className="flex items-center gap-4 px-1">
          <HeartIcon className="size-6" aria-label="React" />
          <MessageCircleIcon className="size-6" aria-label="Comment" />
          <Share2Icon className="size-6" aria-label="Share" />
          <EllipsisIcon className="size-6" aria-hidden />
          {/* Pinterest's own red, like the network marks: this is their button, not a Saella action. */}
          <span className="ml-auto rounded-full px-4 py-2.5 text-sm font-semibold text-primary-foreground dark:text-foreground" style={{ backgroundColor: FILL.pinterest }}>
            Save
          </span>
        </div>
        <div className="flex items-center gap-2 px-1">
          <AccountAvatar name={name} size="default" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
          {m.saves !== undefined && <span className="text-xs text-muted-foreground">{n(m.saves)} saves</span>}
        </div>
        <div className="flex flex-col gap-1.5 px-1">
          {title && <span className="text-xl leading-tight font-semibold break-words">{title}</span>}
          {desc && (
            <p className="text-sm whitespace-pre-wrap break-words">
              <Rich text={open ? desc : fold(desc, 160, 3).shown} />
              {!open && fold(desc, 160, 3).cut && (
                <>
                  {"… "}
                  <Button variant="link" className="h-auto border-0 p-0 align-baseline text-muted-foreground hover:text-foreground hover:no-underline" onClick={() => setOpen(true)}>
                    more
                  </Button>
                </>
              )}
            </p>
          )}
        </div>
      </div>
    );
  }

  // Facebook and LinkedIn: header, text, full-width media, counts, then the labelled action bar.
  const linkedin = network === "linkedin";
  // As the networks print them: reactions on the left, comments and shares on the right.
  const plural = (v: number, one: string) => `${n(v)} ${one}${v === 1 ? "" : "s"}`;
  const commentCount = m.comments ? plural(m.comments, "comment") : null;
  const shareCount = m.shares ? plural(m.shares, linkedin ? "repost" : "share") : null;
  const counts = likeTotal || commentCount || shareCount ? [likeTotal] : [];
  const reacted = reactionOf(network, mine);
  return (
    <div className={cn("mx-auto flex w-full flex-col overflow-hidden rounded-lg border bg-card", linkedin ? "max-w-[555px]" : "max-w-[500px]")}>
      <div className="flex items-start gap-2.5 px-4 pt-3 pb-2">
        <AccountAvatar name={name} size="default" className={linkedin ? cn("size-12", kind !== "linkedin_member" && SQUARE_AVATAR) : "size-10"} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-semibold">{name}</span>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            {when} · <EarthIcon className="size-3" aria-label="Public" />
          </span>
        </div>
        <EllipsisIcon className="size-5 text-muted-foreground" aria-hidden />
        {!linkedin && <XIcon className="size-5 text-muted-foreground" aria-hidden />}
      </div>
      <p className={cn("px-4 pb-3 whitespace-pre-wrap break-words", linkedin ? "text-sm" : "text-[15px]")}>
        <Rich text={shown} />
        {more(linkedin ? "see more" : "See more")}
      </p>
      <Collage media={media} ratio={linkedin ? "aspect-[4/3]" : "aspect-[4/5]"} />
      {counts.length > 0 && (
        <div className={cn("flex items-center gap-2 px-4 pt-2.5 pb-1.5 text-muted-foreground", linkedin ? "text-xs" : "text-sm")}>
          {!!likeTotal &&
            likes(
              <>
                {/* The network's own blue like mark, like the network marks elsewhere: theirs, not a Saella colour. With
                    the page's own reaction beside it once it reacts. */}
                <span className="flex -space-x-1">
                  {(!!m.likes || reacted?.key === "like") && <LikeMark network={network} />}
                  {reacted && reacted.key !== "like" && <ReactionIcon network={network} r={reacted} />}
                </span>
                {n(likeTotal)}
              </>,
              cn("-mx-1 flex items-center gap-1.5", linkedin ? "text-xs" : "text-sm")
            )}
          {(commentCount || shareCount) && (
            <span className="ml-auto flex items-center gap-1">
              {commentCount &&
                (canTalk ? (
                  <CountButton className={cn("-mr-1", linkedin ? "text-xs" : "text-sm")} aria-expanded={talk} onClick={() => setTalk(!talk)}>
                    {commentCount}
                  </CountButton>
                ) : (
                  <span>{commentCount}</span>
                ))}
              {commentCount && shareCount && <span aria-hidden>·</span>}
              {shareCount && <span>{shareCount}</span>}
            </span>
          )}
        </div>
      )}
      <div className="pt-1">
        {/* Facebook keeps the hairline over its buttons even with no reactions yet; LinkedIn draws it only under the
            counts (Mobbin, LinkedIn web 2026-12-03). */}
        <LabelBar
          like={
            people && (
              <Reactable network={linkedin ? "linkedin" : "facebook"} value={mine} onChange={setMine} className="gap-1.5 px-2 py-2 text-sm font-medium">
                {(cur) => (
                  <>
                    {cur && cur.key !== "like" ? (
                      <ReactionIcon network={network} r={cur} className="size-[18px]" />
                    ) : (
                      <ThumbsUpIcon className={cn("size-[18px]", cur && "fill-current")} aria-hidden />
                    )}
                    {cur?.label ?? "Like"}
                  </>
                )}
              </Reactable>
            )
          }
          onComment={canTalk ? () => setTalk(!talk) : undefined}
          commentsOpen={talk}
          divider={!linkedin || counts.length > 0}
          items={
            linkedin
              ? [
                  [ThumbsUpIcon, "Like"],
                  [MessageSquareIcon, "Comment"],
                  [Repeat2Icon, "Repost"],
                  [SendIcon, "Send"],
                ]
              : [
                  [ThumbsUpIcon, "Like"],
                  [MessageCircleIcon, "Comment"],
                  [Share2Icon, "Share"],
                ]
          }
        />
      </div>
      {talk && comments}
    </div>
  );
}

/** "2h" the way the networks print it, from when it went out. */
export function ago(iso: string | null | undefined, nowMs: number) {
  if (!iso) return undefined;
  const min = Math.floor((nowMs - Date.parse(iso)) / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min}m`;
  if (min < 1440) return `${Math.floor(min / 60)}h`;
  return `${Math.floor(min / 1440)}d`;
}
