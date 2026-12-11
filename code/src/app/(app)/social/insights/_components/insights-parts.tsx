"use client";

import { PlugIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/saella/hint";
import type { InsightNetwork } from "@/lib/mock/social-insights";
import type { SocialNetwork } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { accountProblem, reconnectLogin } from "../../_components/reconnect";
import { brand } from "../../_components/rules";
import { AccountAvatar } from "../../_components/shared";
import type { Page } from "./insights-model";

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

/** Off right now: sign-in broken or turned off (Accounts says "Disconnected" for both, designer 2026-12-10). */
export const isOff = (p: Page) => !!accountProblem(p.account) || p.account.status === "disabled";

/** A number the network never gives: grey "Not provided", the reason on hover (DESIGN.md §2 "Tables"). */
export function NotProvided({ network, why, className }: { network: SocialNetwork; why?: string; className?: string }) {
  return (
    <Hint label={why ?? `${brand(network)} doesn't share this number`}>
      <span tabIndex={0} className={cn("rounded-sm text-subtle-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50", className)}>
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

/** The page's picture with its network in the corner. */
export function PageAvatar({ page }: { page: Page }) {
  return (
    <span className="relative shrink-0">
      <AccountAvatar name={page.account.name} kind={page.account.kind} size="default" />
      <NetworkIcon network={page.network} size={16} className="absolute -right-1 -bottom-1 rounded-full ring-2 ring-background" />
    </span>
  );
}

/** The plug that connects a page again, as on Accounts. */
export function ConnectButton({ page }: { page: Page }) {
  return (
    <Hint label="Connect">
      <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label={`Connect ${page.account.name}`} onClick={() => reconnectLogin(page.account)}>
        <PlugIcon />
      </Button>
    </Hint>
  );
}
