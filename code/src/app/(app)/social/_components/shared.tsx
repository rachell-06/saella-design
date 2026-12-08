"use client";

import { BookmarkIcon, EyeIcon, HeartIcon, ImageIcon, MessageCircleIcon, MousePointerClickIcon, PlayIcon, Repeat2Icon, UsersRoundIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Hint } from "@/components/saella/hint";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/mock/campaigns";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { NOW } from "@/lib/mock/constants";
import type { SocialMedia, SocialNetwork } from "@/lib/mock/social";
import { NetworkIcon } from "./network-icon";
import { brand } from "./rules";

/** "Oct 20, 9:01 AM GMT+7": every time tied to an action carries the zone (PATTERNS.md §9.8). */
export const when = (iso: string) => `${formatDateTime(iso)} ${WORKSPACE_TZ_LABEL}`;
/** The mock world's "now" in ms (lib/mock/constants NOW). */
export const NOW_MS = Date.parse(NOW);

/** A post or page still on its way (being sent, or not shown by the network yet): a small moving mark, no words on
 *  screen (Design PRD 2026-12-08: never "Publishing…"); screen readers hear "Publishing". Still under reduced motion. */
/** The small moving mark (Design PRD: no words on screen). Its meaning on hover (designer 2026-12-08: "what is
 *  running?"): beside Published, the network is still showing the post; beside Scheduled, it is going out now. */
export function MovingMark({ published = false, className }: { published?: boolean; className?: string }) {
  const label = published ? "Posted. The network is still showing it" : "Going out now";
  return (
    <Hint label={label}>
      <span tabIndex={0} className="inline-flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Spinner aria-label={label} className={cn("size-3.5 shrink-0 text-muted-foreground motion-reduce:animate-none", className)} />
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

/** A photo or video. Mock media ("mock:…") has no file, so a neutral tile with its kind stands in; an upload shows itself. */
export function MediaTile({ media, className }: { media: SocialMedia & { preview?: string }; className?: string }) {
  const src = media.preview ?? (media.url.startsWith("mock:") ? null : media.url);
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden bg-muted text-muted-foreground", className)}>
      {src ? (
        media.kind === "video" ? (
          <video src={src} muted playsInline preload="metadata" className="size-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview (blob URL) of a file the user picked
          <img src={src} alt="" className="size-full object-cover" />
        )
      ) : media.kind === "video" ? null : (
        <ImageIcon className="size-6" aria-hidden />
      )}
      {media.kind === "video" && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-9 items-center justify-center rounded-full bg-foreground/60 text-background">
            <PlayIcon className="size-4 fill-current" aria-hidden />
          </span>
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
  douyin: ["views", "likes", "comments", "shares"],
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
 * The one headline number a list row shows per network, by the post's media type (designer 2026-12-08). PRD-12 lists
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
  douyin: () => "views",
};

const num = (v: number | null | "none") => (v === null ? "—" : v === "none" ? "Not provided" : v.toLocaleString("en-US"));

/** A network's headline number on a list row, picked by the post's media type (HEADLINE): network mark, metric icon,
 *  number; the metric's own name on hover. "—" while the network hasn't reported; left out entirely when the network
 *  doesn't give that number (the post sheet lists it as "Not provided"). */
export function NetworkNumbers({
  network,
  targets,
  type,
  className,
}: {
  network: SocialNetwork;
  targets: { metrics: Record<string, number> | null }[];
  type: MediaType;
  className?: string;
}) {
  const k = HEADLINE[network](type);
  const v = networkValue(targets, k);
  if (v === "none") return null;
  const Icon = METRIC_ICON[k];
  const label = `${metricLabel(network, k)} on ${brand(network)}`;
  return (
    <Hint label={label}>
      <span tabIndex={0} className={cn("inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
        <NetworkIcon network={network} size={16} />
        <Icon className="size-3.5" aria-hidden />
        {num(v)}
        <span className="sr-only">{label}</span>
      </span>
    </Hint>
  );
}

/** One page's numbers for the post sheet, as the DS KPI strip (one framed strip, hairline dividers): the first thing
 *  read on a published page (designer 2026-12-04). "–" until the network reports; "Not provided" for a number the
 *  network doesn't give (AC-SOC-M-01); never summed across networks. */
export function MetricList({
  network,
  metrics,
  type = "image",
  className,
}: {
  network: SocialNetwork;
  metrics: Record<string, number> | null;
  /** The post's media type: it picks the first number (HEADLINE), as on the list row. */
  type?: MediaType;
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
  const acts = ["likes", "comments", "shares", "saves"].filter((k) => keys.includes(k));
  const interactions = acts.reduce((t, k) => t + n(k), 0);
  const carry = ["shares", "saves"].filter((k) => keys.includes(k));
  const carryLabel = carry.map((k) => metricLabel(network, k)).join(" + ");
  // No extra line in any tile, so the three stay one height (designer 2026-12-08); counts behind a rate show on hover.
  const main: { label: string; value?: string; note?: string; detail?: string }[] = [
    { label: metricLabel(network, head), value: has(head) ? num(metrics![head]) : undefined, note: metrics && !has(head) ? "Not provided" : undefined },
    {
      label: "Engagement",
      value: metrics && base ? `${((interactions / base) * 100).toFixed(1)}%` : undefined,
      detail: metrics && base ? `${num(interactions)} interactions` : undefined,
    },
    ...(carry.length ? [{ label: carryLabel, value: metrics && carry.some(has) ? num(carry.reduce((t, k) => t + n(k), 0)) : undefined }] : []),
  ];
  const rest = keys.filter((k) => k !== head && !carry.includes(k));
  const value = (k: string) => (has(k) ? num(metrics![k]) : metrics ? "Not provided" : "—");
  // One card, two levels (designer 2026-12-08): the three numbers that matter, then the rest in the card's quiet foot.
  return (
    <div className={cn("overflow-hidden rounded-lg border bg-card", className)}>
      <dl className="grid grid-cols-3 divide-x">
        {main.map((m) => {
          const tile = (
            <div className="flex flex-col gap-1 px-4 py-3">
              <dt className="text-sm text-muted-foreground">{m.label}</dt>
              <dd className={cn("font-heading text-2xl font-semibold tabular-nums", !m.value && "text-subtle-foreground")}>{m.value ?? "—"}</dd>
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
      {rest.length > 0 && (
        <p className="border-t bg-muted/40 px-4 py-2 text-sm text-muted-foreground tabular-nums">
          {rest.map((k, i) => (
            <span key={k}>
              {i > 0 && <span aria-hidden> · </span>}
              {metricLabel(network, k)} <span className="font-medium text-foreground">{value(k)}</span>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
