"use client";

import { BookmarkIcon, EyeIcon, HeartIcon, MessageCircleIcon, PlugIcon, Share2Icon, UsersIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { InsightNetwork } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { accountProblem, reconnectLogin } from "../../_components/reconnect";
import { AccountAvatar } from "../../_components/shared";
import { type Chg, type KpiMetric, type Page, type Pill, NET_NAME } from "./insights-model";

/** One colour per network on every Insights chart (DESIGN.md §4.3: chart tokens only). */
export const NETWORK_COLOR: Record<InsightNetwork, string> = {
  facebook: "var(--chart-3)",
  instagram: "var(--chart-6)",
  threads: "var(--chart-4)",
  linkedin: "var(--chart-2)",
  tiktok: "var(--chart-1)",
};
/** Pages of one network, one line each. */
export const PAGE_COLORS = ["var(--chart-3)", "var(--chart-6)", "var(--chart-2)", "var(--chart-4)"];

/** The KPI cards' icons, also on the sheets' cards and the metric menus. */
export const METRIC_ICON: Record<KpiMetric | "saves", typeof EyeIcon> = {
  views: EyeIcon,
  likes: HeartIcon,
  comments: MessageCircleIcon,
  shares: Share2Icon,
  followers: UsersIcon,
  saves: BookmarkIcon,
};

/** Off right now: sign-in broken or turned off (Accounts says "Disconnected" for both). */
export const isOff = (p: Page) => !!accountProblem(p.account) || p.account.status === "disabled";

/** Why a network gives no numbers: a LinkedIn profile never does; TikTok needs its permission again. */
export const npWhy = (p: Pick<Page, "network" | "profile">) => (p.profile ? "LinkedIn doesn't share profile stats" : `${NET_NAME[p.network]} isn't sharing stats`);

/** A number the network never gives: grey "Not provided", the reason on hover (DESIGN.md §2 "Tables"). */
export function NotProvided({ why, className }: { why?: string; className?: string }) {
  return (
    <Hint label={why}>
      <span tabIndex={why ? 0 : undefined} className={cn("rounded-sm font-normal text-subtle-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50", className)}>
        Not provided
      </span>
    </Hint>
  );
}

/** Grey text with its reason on hover: "Too few to judge yet", "New", "Stopped Oct 12". */
export function GreyNote({ text, tip, className }: { text: string; tip?: string; className?: string }) {
  return (
    <Hint label={tip}>
      <span tabIndex={tip ? 0 : undefined} className={cn("rounded-sm text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50", className)}>
        {text}
      </span>
    </Hint>
  );
}

/** A change as plain coloured text (cards, tables): up green, down red, under 1% grey. */
export function ChangeText({ chg, tip, className }: { chg: Chg; tip?: string; className?: string }) {
  return (
    <Hint label={tip}>
      <span
        tabIndex={tip ? 0 : undefined}
        className={cn(
          "rounded-sm whitespace-nowrap tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
          chg.tone === "up" ? "text-success-soft-foreground" : chg.tone === "down" ? "text-destructive-soft-foreground" : "text-muted-foreground",
          className
        )}
      >
        {chg.text}
      </span>
    </Hint>
  );
}

/** The KPI cards' pill (Studio Admin metric cards): a change, or a grey word. */
export function PillBadge({ pill }: { pill: Pill }) {
  const isChg = "chg" in pill;
  const variant = !isChg ? "secondary" : pill.chg.tone === "up" ? "success" : pill.chg.tone === "down" ? "destructive" : "secondary";
  return (
    <Hint label={pill.tip}>
      <Badge variant={variant} tabIndex={pill.tip ? 0 : undefined} className="h-auto max-w-full whitespace-normal tabular-nums">
        {isChg ? pill.chg.text : pill.note}
      </Badge>
    </Hint>
  );
}

/** The page's picture with its network in the corner. */
export function PageAvatar({ page, size = "default" }: { page: Page; size?: "default" | "lg" }) {
  return (
    <span className="relative shrink-0">
      <AccountAvatar name={page.account.name} kind={page.account.kind} size="default" className={size === "lg" ? "size-12" : undefined} />
      <NetworkIcon network={page.network} size={size === "lg" ? 18 : 16} className="absolute -right-1 -bottom-1 rounded-full ring-2 ring-background" />
    </span>
  );
}

/** The plug that connects a page again, as on Accounts. */
export function ConnectButton({ page, label = "Connect" }: { page: Page; label?: string }) {
  return (
    <Hint label={label}>
      <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label={`${label}: ${page.account.name}`} onClick={() => reconnectLogin(page.account)}>
        <PlugIcon />
      </Button>
    </Hint>
  );
}

/** The icon tile of a KPI card (Studio Admin metric cards): white, hairline, muted icon. */
export function IconTile({ metric, small }: { metric: KpiMetric; small?: boolean }) {
  const Icon = METRIC_ICON[metric];
  return (
    <span aria-hidden className={cn("flex items-center justify-center rounded-lg border bg-card text-muted-foreground", small ? "size-7" : "size-8")}>
      <Icon className="size-4" />
    </span>
  );
}
