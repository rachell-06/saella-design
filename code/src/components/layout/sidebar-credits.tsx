"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { formatDate } from "@/lib/mock/campaigns";
import { useCreditStanding } from "@/lib/mock/credits";
import { cn } from "@/lib/utils";
import { WORKSPACE } from "@/lib/mock/workspace";
import { TopUpDialog } from "@/components/features/top-up-dialog";

// Workspace credits in the top bar (Apollo, designer 2026-11-27): a pill with the balance that opens Apollo's credit
// usage card: "N of M credits used", a bar for the share used this cycle (PATTERNS 9.7: a real share, drawn to the
// exact value; M = plan grant + carried over + packs bought, so it never passes 100%), what is left, then View usage
// (Settings › Billing, the ledger) and Top up credits (the top-up dialog in place).
// Running low: under 20% left the bar and the balance turn red and the next grant shows. The rule is shared with
// Billing (creditStanding, lib/mock/credits).

/** "644 credits" in the top bar; opens the summary below. Red when running low (the same rule as Billing). */
export function TopbarCredits() {
  const { balance, low } = useCreditStanding();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="tabular-nums">
          <span className={cn("font-normal", low && "text-destructive")}>{balance.toLocaleString("en-US")} credits</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <CreditsSummary />
      </PopoverContent>
    </Popover>
  );
}

function CreditsSummary() {
  // Live balance: drops when a screen spends credits (Leads unlock).
  const { balance, cycleTotal, share, low } = useCreditStanding();
  const { monthlyGrant, renewsOn } = WORKSPACE.credits;
  const [topUp, setTopUp] = useState(false);
  const used = Math.max(0, cycleTotal - balance);
  const fmt = (v: number) => v.toLocaleString("en-US");
  return (
    <div className="flex flex-col gap-4 p-4">
      <h2 className="text-base font-semibold">Credit usage</h2>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium tabular-nums">
          {fmt(used)} of {fmt(cycleTotal)} credits used
        </p>
        {/* Used this cycle, drawn to the exact share (PATTERNS 9.7); red under 20% left, the same rule as Billing. */}
        <Progress
          value={(1 - share) * 100}
          aria-label={`${fmt(used)} of ${fmt(cycleTotal)} credits used${low ? ", running low" : ""}`}
          className={cn("h-1.5", low && "[&>[data-slot=progress-indicator]]:bg-destructive")}
        />
        <div className="flex items-center justify-between gap-2 text-sm tabular-nums">
          {/* The next grant only when running low: then "wait or top up?" is the question. */}
          <span className="text-muted-foreground">{low && `+${fmt(monthlyGrant)} on ${formatDate(renewsOn)}`}</span>
          <span className={cn("text-muted-foreground", low && "font-medium text-destructive")}>{fmt(balance)} credits left</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" asChild>
          <Link href="/settings/billing">View usage</Link>
        </Button>
        <Button onClick={() => setTopUp(true)}>Top up credits</Button>
      </div>
      <TopUpDialog open={topUp} onOpenChange={setTopUp} />
    </div>
  );
}
