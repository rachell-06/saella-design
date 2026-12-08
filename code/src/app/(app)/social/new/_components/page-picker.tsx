"use client";

import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ChipRemove } from "@/components/saella/chip-remove";
import { SUPPORTED_NETWORKS, type SocialAccount } from "@/lib/mock/social";
import { SCROLL_POPOVER_LIST } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { blockedReason } from "../../_components/adapt";
import { NetworkIcon } from "../../_components/network-icon";
import { brand } from "../../_components/rules";
import { AccountAvatar } from "../../_components/shared";

/** How a page reads on its chip: the @handle where the network has one, else the page name. */
const chipName = (a: SocialAccount) => (a.handle ? `@${a.handle}` : a.name);

// "To:" at the top of the composer (designer 2026-12-04, PATTERNS.md 9.24): who first, then what. The picked pages are
// chips; "Add pages" opens every connected page grouped by network, with Turn on / Reconnect for the ones that can't
// take a post right now.
export function PagePicker({
  accounts,
  picked,
  open,
  onOpenChange,
  onToggle,
  onFix,
  invalid,
}: {
  accounts: readonly SocialAccount[];
  /** Picked pages that can take a post (blocked ones never show as a chip). */
  picked: SocialAccount[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (id: number, on: boolean) => void;
  onFix: (id: number) => void;
  /** The user tried to send with no page: ring the row and say what's missing. */
  invalid?: boolean;
}) {
  const ids = picked.map((a) => a.id);
  return (
    <div
      role="group"
      aria-labelledby="np-to"
      data-invalid={invalid || undefined}
      aria-describedby={invalid ? "np-to-error" : undefined}
      className={cn(
        "flex flex-wrap items-center gap-1.5 rounded-t-card border-b px-3 py-2",
        invalid && "ring-1 ring-destructive ring-inset dark:ring-destructive/50"
      )}
    >
      <span id="np-to" className="mr-1 text-sm text-muted-foreground">
        To
      </span>
      {picked.map((a) => (
        <span key={a.id} data-chip={a.id} className="inline-flex h-7 max-w-64 items-center gap-1.5 rounded-md border bg-background pr-0.5 pl-1 text-sm">
          <NetworkIcon network={a.network} size={18} />
          <span className="truncate" title={chipName(a)}>
            {chipName(a)}
          </span>
          <ChipRemove label={`Remove ${chipName(a)} on ${brand(a.network)}`} onClick={() => onToggle(a.id, false)} />
        </span>
      ))}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" aria-expanded={open}>
            <PlusIcon data-icon="inline-start" />
            Add pages
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 gap-0 p-0">
          <div className={cn("flex flex-col gap-1 p-2", SCROLL_POPOVER_LIST)}>
            {SUPPORTED_NETWORKS.filter((n) => accounts.some((a) => a.network === n)).map((n) => (
              <div key={n} role="group" aria-label={brand(n)} className="flex flex-col">
                <div className="flex items-center gap-2 px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
                  <NetworkIcon network={n} size={16} />
                  {brand(n)}
                </div>
                <ul className="flex flex-col">
                  {accounts
                    .filter((a) => a.network === n)
                    .map((a) => {
                      const blocked = blockedReason(a);
                      const id = `np-acc-${a.id}`;
                      const sub =
                        blocked?.text ??
                        ([a.handle ? `@${a.handle}` : a.kind === "linkedin_member" ? "Profile" : null, a.approval ? "Needs approval" : null].filter(Boolean).join(" · ") ||
                          null);
                      return (
                        <li key={a.id} data-account={a.id} className={cn("flex items-center gap-3 rounded-md px-2 py-1.5", !blocked && "hover:bg-accent")}>
                          <Checkbox id={id} checked={!blocked && ids.includes(a.id)} disabled={!!blocked} onCheckedChange={(v) => onToggle(a.id, v === true)} />
                          <Label htmlFor={id} className={cn("flex min-w-0 flex-1 items-center gap-2 font-normal", blocked && "opacity-60")}>
                            <AccountAvatar name={a.name} kind={a.kind} />
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-sm">{a.name}</span>
                              {sub && <span className={cn("truncate text-xs", blocked ? "text-warning-soft-foreground" : "text-muted-foreground")}>{sub}</span>}
                            </span>
                          </Label>
                          {blocked && (
                            <Button variant="outline" size="xs" onClick={() => onFix(a.id)}>
                              {blocked.fix}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
          <div className="border-t px-4 py-2.5">
            <Button asChild variant="link" className="h-auto border-0 p-0 text-sm">
              <Link href="/social/accounts">Manage accounts</Link>
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {invalid && (
        <p id="np-to-error" role="alert" className="text-sm text-destructive-soft-foreground">
          Pick at least one page.
        </p>
      )}
    </div>
  );
}
