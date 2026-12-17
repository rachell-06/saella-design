"use client";

import { createContext, useContext } from "react";
import {
  BookmarkIcon,
  EyeIcon,
  HeartIcon,
  ImageIcon,
  MessageCircleIcon,
  MousePointerClickIcon,
  PlayIcon,
  Repeat2Icon,
  UsersRoundIcon,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/saella/hint";
import { StatusBadge } from "@/components/saella/status-badge";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/mock/campaigns";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { NOW } from "@/lib/mock/constants";
import type { SocialMedia, SocialNetwork } from "@/lib/mock/social";

/** "Oct 20, 9:01 AM GMT+7": every time tied to an action carries the zone (PATTERNS.md §9.8). */
export const when = (iso: string) => `${formatDateTime(iso)} ${WORKSPACE_TZ_LABEL}`;
/** The mock world's "now" in ms (lib/mock/constants NOW). */
export const NOW_MS = Date.parse(NOW);

/** Beside the word Sending only, and only while a page really moves (`pageMoving`): a small turning mark, no words on
 *  screen (Design PRD 2026-12-08: never "Publishing…"); "Going out now" on hover and for screen readers. Still under
 *  reduced motion. Never for a page the network holds back (it waits) nor beside Published or Failed (designer
 *  2026-12-09). */
export function MovingMark({ className }: { className?: string }) {
  const label = "Going out now";
  return (
    <Hint label={label}>
      <span tabIndex={0} className="inline-flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Spinner aria-label={label} className={cn("size-3.5 shrink-0 text-warning-soft-foreground motion-reduce:animate-none", className)} />
      </span>
    </Hint>
  );
}

// Tints from the chart palette (tokens.css): the hue only tells accounts apart, ink text keeps the contrast.
const AVATAR_TINTS = ["bg-chart-1/20", "bg-chart-2/20", "bg-chart-3/20", "bg-chart-4/20", "bg-chart-6/20", "bg-chart-5/25"];
/** Same name, same tint: a small stable hash of the account's name. */
const tintOf = (name: string) => AVATAR_TINTS[Array.from(name).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATAR_TINTS.length];
/** "Northwind Studio Café" → "NS"; one word → its first letter. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0]?.toUpperCase() ?? "")
    .join("");

/** Account picture: the page/profile image when there is one, else its initials on a tint derived from the name. */
/** Square for a LinkedIn company page, like LinkedIn draws company logos (designer 2026-12-04); round for people. */
export const SQUARE_AVATAR = "rounded-md after:rounded-md *:rounded-md";
export const isCompanyPage = (kind?: string | null) => kind === "linkedin_org";

export function AccountAvatar({
  name,
  src,
  size = "sm",
  kind,
  className,
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "default";
  /** The account kind; a LinkedIn company page ("linkedin_org") gets the square shape. */
  kind?: string | null;
  className?: string;
}) {
  return (
    <Avatar size={size} className={cn(isCompanyPage(kind) && SQUARE_AVATAR, className)}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className={cn("font-medium text-foreground", tintOf(name))}>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

/** Opens a video full size (designer 2026-12-10: any network's video can be clicked to watch it big). Set by
 *  PostPreview; where it's set, a video tile's play mark is a button that calls it. Elsewhere (thumbnails) it stays a mark. */
export const PlayVideoContext = createContext<((media: SocialMedia & { preview?: string }) => void) | null>(null);

/** A photo or video. Mock media ("mock:…") has no file, so a neutral tile with its kind stands in; an upload shows itself.
 *  `playing`: the full-size modal, so an uploaded video plays with its controls. */
export function MediaTile({
  media,
  className,
  style,
  playing,
}: {
  media: SocialMedia & { preview?: string };
  className?: string;
  style?: React.CSSProperties;
  playing?: boolean;
}) {
  const src = media.preview ?? (media.url.startsWith("mock:") ? null : media.url);
  const play = useContext(PlayVideoContext);
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden bg-muted text-muted-foreground", className)} style={style}>
      {src ? (
        media.kind === "video" ? (
          playing ? (
            <video src={src} controls autoPlay playsInline className="size-full bg-black object-contain" />
          ) : (
            <video src={src} muted playsInline preload="metadata" className="size-full object-cover" />
          )
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview (blob URL) of a file the user picked
          <img src={src} alt="" className={cn("size-full", playing ? "object-contain" : "object-cover")} />
        )
      ) : media.kind === "video" ? null : (
        <ImageIcon className="size-6" aria-hidden />
      )}
      {media.kind === "video" && !(playing && src) && (
        <span className="absolute inset-0 flex items-center justify-center">
          {play && !playing ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Watch video"
              className="size-11 rounded-full bg-foreground/60 text-background hover:scale-105 hover:bg-foreground/75 hover:text-background"
              onClick={() => play(media)}
            >
              <PlayIcon className="size-5 fill-current" aria-hidden />
            </Button>
          ) : (
            <span className={cn("flex items-center justify-center rounded-full bg-foreground/60 text-background", playing ? "size-14" : "size-9")}>
              <PlayIcon className={cn("fill-current", playing ? "size-6" : "size-4")} aria-hidden />
            </span>
          )}
        </span>
      )}
    </div>
  );
}

/** The numbers each network reports for a post, in the order Saella shows them: PRD-12's Networks table (Facebook
 *  like · comment · share · reach · impression; Instagram like · comment · share · save · view · reach; LinkedIn
 *  impression · reaction · comment · share · click; TikTok like · comment · share · view). */
export const METRIC_KEYS: Record<SocialNetwork, string[]> = {
  facebook: ["reach", "impressions", "likes", "comments", "shares"],
  instagram: ["views", "reach", "likes", "comments", "shares", "saves"],
  threads: ["views", "likes", "comments", "reposts"],
  linkedin: ["impressions", "likes", "comments", "shares", "clicks"],
  tiktok: ["views", "likes", "comments", "shares"],
  youtube: ["views", "likes", "comments"],
  pinterest: ["impressions", "saves", "clicks"],
};
export const METRIC_LABEL: Record<string, string> = {
  reach: "Reach",
  impressions: "Impressions",
  views: "Views",
  likes: "Likes",
  comments: "Comments",
  shares: "Shares",
  saves: "Saves",
  reposts: "Reposts",
  clicks: "Clicks",
};
/** Each network's own name for a number (AC-SOC-M-03): LinkedIn calls likes "Reactions". */
export const metricLabel = (n: SocialNetwork, k: string) => (n === "linkedin" && k === "likes" ? "Reactions" : METRIC_LABEL[k]);
const METRIC_ICON: Record<string, typeof EyeIcon> = {
  reach: UsersRoundIcon,
  impressions: EyeIcon,
  views: EyeIcon,
  likes: HeartIcon,
  comments: MessageCircleIcon,
  shares: Repeat2Icon,
  reposts: Repeat2Icon,
  saves: BookmarkIcon,
  clicks: MousePointerClickIcon,
};

/** One number across the pages of one network: their sum only when every page reported it; null ("—") while a page
 *  hasn't reported yet; "none" when the network doesn't report that number at all (PRD-12 AC-SOC-M-01). Never added
 *  across networks (AC-SOC-M-03). */
export function networkValue(targets: { metrics: Record<string, number> | null }[], key: string): number | null | "none" {
  let sum = 0;
  for (const t of targets) {
    if (t.metrics && typeof t.metrics[key] !== "number") return "none";
    const v = t.metrics?.[key];
    if (typeof v !== "number") return null;
    sum += v;
  }
  return targets.length ? sum : null;
}

/** What a post carries: one video, photos only, or photos and video together ("mixed"); text when it has no media. */
export type MediaType = "video" | "image" | "mixed" | "text";
export function mediaTypeOf(media: readonly SocialMedia[]): MediaType {
  const v = media.some((m) => m.kind === "video");
  const i = media.some((m) => m.kind === "image");
  return v && i ? "mixed" : v ? "video" : i ? "image" : "text";
}

/**
 * The first number of a page's Results card, by the post's media type (designer 2026-12-08). PRD-12 lists
 * each network's numbers but not which one leads per type, so this pick is assumed: views where the network counts
 * views of a video (Instagram, TikTok), else its reach or impressions. One number, never summed across networks.
 */
const HEADLINE: Record<SocialNetwork, (t: MediaType) => string> = {
  facebook: () => "reach",
  instagram: (t) => (t === "video" ? "views" : "reach"),
  threads: () => "views",
  linkedin: () => "impressions",
  tiktok: () => "views",
  youtube: () => "views",
  pinterest: () => "impressions",
};

const num = (v: number | null | "none") => (v === null ? "—" : v === "none" ? "Not provided" : v.toLocaleString("en-US"));


/** A published page's Likes and Comments in the post sheet's rail (designer 2026-12-08): icon + number, muted, no
 *  words on screen (read out to screen readers), so pages compare at a glance. Nothing until the network reports (a
 *  row of "♡ — 💬 —" under a page just out read as broken, designer 2026-12-09; the ✓ mark already says it went out);
 *  a number the network doesn't give is left out. */
export function PageStats({ network, metrics }: { network: SocialNetwork; metrics: Record<string, number> | null }) {
  if (!metrics) return null;
  const keys = (["likes", "comments"] as const).filter((k) => METRIC_KEYS[network].includes(k) && typeof metrics[k] === "number");
  if (!keys.length) return null;
  return (
    <span className="flex items-center gap-3 text-sm text-muted-foreground tabular-nums">
      {keys.map((k) => {
        const Icon = METRIC_ICON[k];
        return (
          <span key={k} className="inline-flex items-center gap-1">
            <Icon className="size-3.5" aria-hidden />
            {num(metrics[k])}
            <span className="sr-only"> {metricLabel(network, k)}</span>
          </span>
        );
      })}
    </span>
  );
}

/** The numbers that say how many saw the post. */
const SEEN = ["reach", "impressions", "views"];
const ACT_COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5" };

/** One page's numbers for the post sheet, as the DS KPI strip (one framed strip, hairline dividers): the first thing
 *  read on a published page (designer 2026-12-04). "–" until the network reports; "Not provided" for a number the
 *  network doesn't give (AC-SOC-M-01); never summed across networks. */
export function MetricList({
  network,
  metrics,
  type = "image",
  header,
  className,
}: {
  network: SocialNetwork;
  metrics: Record<string, number> | null;
  /** The post's media type: it picks the first number (HEADLINE). */
  type?: MediaType;
  /** The card's title row ("Results", the way to the live post). */
  header?: React.ReactNode;
  className?: string;
}) {
  // Marketing order (designer 2026-12-08; PRD doesn't rank them, decisions.md asks the PO): who saw it (the headline for
  // this type: reach, or views for a video), did they care (engagement rate), did it carry (shares + saves). Every
  // other number in one small grey line (AC-SOC-M-01 keeps them all). Per network only, never summed across networks.
  const keys = METRIC_KEYS[network];
  const has = (k: string) => typeof metrics?.[k] === "number";
  const n = (k: string) => (has(k) ? metrics![k] : 0);
  const head = HEADLINE[network](type);
  const base = has(head) ? n(head) : 0;
  const acts = ["likes", "comments", "shares", "reposts", "saves"].filter((k) => keys.includes(k));
  const interactions = acts.reduce((t, k) => t + n(k), 0);
  // Four or more numbers in the row: each tile needs a wider card before icon and word fit side by side.
  const wide = acts.length >= 4;
  // No extra line in any tile, so both stay one height (designer 2026-12-08); counts behind a rate show on hover.
  // Every "who saw it" number sits in the big row (designer 2026-12-09, option B: Reach · Impressions · Engagement):
  // the headline first, then the network's other reach-type numbers, then the rate (still on the headline).
  const seen = [head, ...keys.filter((k) => k !== head && SEEN.includes(k))];
  const main: { label: string; value?: string; note?: string; detail?: string }[] = [
    ...seen.map((k) => ({ label: metricLabel(network, k), value: has(k) ? num(metrics![k]) : undefined, note: metrics && !has(k) ? "Not provided" : undefined })),
    {
      label: "Engagement",
      value: metrics && base ? `${((interactions / base) * 100).toFixed(1)}%` : undefined,
      detail: metrics && base ? `${num(interactions)} interactions` : undefined,
    },
  ];
  const rest = keys.filter((k) => !seen.includes(k) && !acts.includes(k));
  const value = (k: string) => (has(k) ? num(metrics![k]) : metrics ? "Not provided" : "—");
  // One card, four levels (designer 2026-12-08): its title row; who saw it and did they care (big); what people did
  // (likes, comments, shares…: icon, word, number in ink, so they read at a glance; they sat unseen in the grey foot);
  // then any other number in the quiet foot. It takes the preview's width: on a narrow one (TikTok) numbers step down.
  return (
    <section className={cn("@container overflow-hidden rounded-lg border bg-card", className)}>
      {header && <div className="flex min-h-11 items-center justify-between gap-3 border-b px-4 py-1.5">{header}</div>}
      <dl className={cn("grid divide-x", main.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {main.map((m) => {
          const tile = (
            <div className="flex flex-col gap-1.5 px-3 py-4 @md:px-4">
              <dt className="truncate text-sm text-muted-foreground">{m.label}</dt>
              <dd className={cn("font-heading text-xl font-semibold tabular-nums @md:text-2xl", !m.value && "text-subtle-foreground")}>{m.value ?? "—"}</dd>
              {m.note && <dd className="text-xs text-muted-foreground">{m.note}</dd>}
            </div>
          );
          return m.detail ? (
            // Hover only, not a tab stop (it took the sheet's first focus and sat grey); the count is read out too.
            <Hint key={m.label} label={m.detail}>
              <div>
                {tile}
                <span className="sr-only">{m.detail}</span>
              </div>
            </Hint>
          ) : (
            <div key={m.label}>{tile}</div>
          );
        })}
      </dl>
      {acts.length > 0 && (
        <dl className={cn("grid divide-x border-t", ACT_COLS[acts.length])}>
          {acts.map((k) => {
            const Icon = METRIC_ICON[k];
            return (
              <div key={k} className="flex min-w-0 flex-col gap-1 px-2.5 py-3 @sm:px-3 @md:px-4">
                {/* A narrow tile (TikTok's card, or four numbers on Instagram's) has no room for icon + word ("Com…", QA
                    2026-12-08): the icon moves beside the number so the word reads in full. */}
                <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Icon className={cn("hidden size-4 shrink-0", wide ? "@2xl:block" : "@sm:block")} aria-hidden />
                  <span className="truncate">{metricLabel(network, k)}</span>
                </dt>
                <dd className={cn("flex items-center gap-1.5 font-heading text-lg font-semibold tabular-nums", !has(k) && "text-subtle-foreground")}>
                  <Icon className={cn("size-3.5 shrink-0 text-muted-foreground", wide ? "@2xl:hidden" : "@sm:hidden")} aria-hidden />
                  {has(k) ? num(metrics![k]) : "—"}
                </dd>
                {metrics && !has(k) && <dd className="text-xs text-muted-foreground">Not provided</dd>}
              </div>
            );
          })}
        </dl>
      )}
      {rest.length > 0 && (
        <p className="border-t bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground tabular-nums">
          {rest.map((k, i) => (
            <span key={k}>
              {i > 0 && <span aria-hidden> · </span>}
              {metricLabel(network, k)} <span className="font-medium text-foreground">{value(k)}</span>
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

/**
 * The post's tag on List and Week: the house status badge, a dot + a word on a soft fill (designer 2026-12-09, was an
 * outline tag with an icon). Two words only (designer 2026-12-08): Draft, and Sending (the post's word, `postStatus`)
 * in the yellow of its page mark. Scheduled, Published and Failed read on the page marks beside it.
 */
/** Where focus goes when what opened a dialog is gone too (a deleted post or collection): the screen's open tab. */
export const activeTab = () => document.querySelector<HTMLElement>("main [role=tab][data-state=active]");

export function PostStatusTag({ label, className }: { label: "Draft" | "Sending"; className?: string }) {
  return <StatusBadge status={label === "Draft" ? "draft" : "post-sending"} className={className} />;
}
