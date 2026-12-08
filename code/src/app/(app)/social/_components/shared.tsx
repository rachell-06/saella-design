"use client";

import { BookmarkIcon, EyeIcon, HeartIcon, ImageIcon, MessageCircleIcon, MousePointerClickIcon, PlayIcon, Repeat2Icon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Hint } from "@/components/saella/hint";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/mock/campaigns";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { NOW } from "@/lib/mock/constants";
import type { SocialMedia, SocialNetwork } from "@/lib/mock/social";
import { NetworkIcon } from "./network-icon";

/** "Oct 20, 9:01 AM GMT+7": every time tied to an action carries the zone (PATTERNS.md §9.8). */
export const when = (iso: string) => `${formatDateTime(iso)} ${WORKSPACE_TZ_LABEL}`;
/** The mock world's "now" in ms (lib/mock/constants NOW). */
export const NOW_MS = Date.parse(NOW);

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

/** The numbers each network reports for a post, in the order Saella shows them (PRD-12 metrics). */
export const METRIC_KEYS: Record<SocialNetwork, string[]> = {
  facebook: ["impressions", "likes", "comments", "shares"],
  instagram: ["views", "likes", "comments", "saves"],
  threads: ["views", "likes", "comments", "reposts"],
  linkedin: ["impressions", "likes", "comments", "shares"],
  tiktok: ["views", "likes", "comments", "shares"],
  youtube: ["views", "likes", "comments"],
  pinterest: ["impressions", "saves", "clicks"],
  douyin: ["views", "likes", "comments", "shares"],
};
export const METRIC_LABEL: Record<string, string> = {
  impressions: "Impressions",
  views: "Views",
  likes: "Likes",
  comments: "Comments",
  shares: "Shares",
  saves: "Saves",
  reposts: "Reposts",
  clicks: "Clicks",
};
const METRIC_ICON: Record<string, typeof EyeIcon> = {
  impressions: EyeIcon,
  views: EyeIcon,
  likes: HeartIcon,
  comments: MessageCircleIcon,
  shares: Repeat2Icon,
  reposts: Repeat2Icon,
  saves: BookmarkIcon,
  clicks: MousePointerClickIcon,
};

/** One number across the pages of one network: their sum only when every page reported it, else null ("—"). Never
 *  added across networks (PRD-12 AC-SOC-M-03). */
export function networkValue(targets: { metrics: Record<string, number> | null }[], key: string): number | null {
  let sum = 0;
  for (const t of targets) {
    const v = t.metrics?.[key];
    if (typeof v !== "number") return null;
    sum += v;
  }
  return targets.length ? sum : null;
}

const num = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-US"));

/** A network's two key numbers on a list row (reach, likes): icon + number, the name on hover; "—" when not reported.
 *  Two, not more, so three networks still fit one line beside the post. */
export function NetworkNumbers({
  network,
  targets,
  className,
}: {
  network: SocialNetwork;
  targets: { metrics: Record<string, number> | null }[];
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-sm text-muted-foreground tabular-nums", className)}>
      <NetworkIcon network={network} size={16} />
      {METRIC_KEYS[network].slice(0, 2).map((k) => {
        const Icon = METRIC_ICON[k];
        const v = networkValue(targets, k);
        return (
          <Hint key={k} label={METRIC_LABEL[k]}>
            <span className="inline-flex items-center gap-1">
              <Icon className="size-3.5" aria-hidden />
              {num(v)}
              <span className="sr-only">{METRIC_LABEL[k]}</span>
            </span>
          </Hint>
        );
      })}
    </span>
  );
}

/** One page's numbers for the post sheet, as the DS KPI strip (one framed strip, hairline dividers): the first thing
 *  read on a published page (designer 2026-12-04). "—" until the network reports it; never summed across networks. */
export function MetricList({ network, metrics, className }: { network: SocialNetwork; metrics: Record<string, number> | null; className?: string }) {
  return (
    <KpiStrip className={className}>
      {METRIC_KEYS[network].map((k) => (
        <KpiStripItem key={k} label={METRIC_LABEL[k]} value={typeof metrics?.[k] === "number" ? num(metrics[k]) : undefined} />
      ))}
    </KpiStrip>
  );
}
