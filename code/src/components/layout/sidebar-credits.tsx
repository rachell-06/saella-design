"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { formatDate } from "@/lib/mock/campaigns";
import { SIGNED_IN_NAME, cycleStart, useCreditStanding, useCycleSpend } from "@/lib/mock/credits";
import { useNextRenewal } from "@/lib/mock/pricing";
import { WORKSPACE } from "@/lib/mock/workspace";
import { cn } from "@/lib/utils";

// Workspace credits in the top bar (Apollo pill, designer 2026-11-27). The popover answers four questions at a glance
// (redesign 2026-12-01, refs: Klaviyo Composer usage, hilos usage, Unify plan credits on Mobbin):
// 1. How much is left: "820 credits left", the balance only (PATTERNS 9.7), with a bar for the share of this cycle's
//    credits used (drawn to the exact value; cycle = plan grant + carried over + packs, so never past 100%).
// 2. When more arrives: "+600 on Nov 12", the next monthly grant of the plan in use then (PRD-05 BILL-SEQ-002;
//    "Free from Nov 12" when it ends then, decisions.md "Settings"). Nothing expires while
//    subscribed (PRD-05: plan credits roll over, bought packs never expire), so that sits in a hint, not a line.
// 3. What it goes on: spent since the cycle began, by kind (live app api/credits/usage categories), largest first; a
//    member sees only their own spending, as on Billing › Usage. Shown only with two or more kinds (PATTERNS 9.15).
// 4. How to get more: Top up credits (the shared Top up dialog in place, PATTERNS 9.18; any signed-in member buys,
//    PRD-05 BILL-SEQ-003) and View usage (Billing › Usage, the full ledger).
// Running low (under 20% of the cycle, creditStanding: the same rule as Billing) or out: a destructive Alert on top
// says it and when the next grant lands; the balance, bar and pill turn red.
// Preview: ?credits=<n> on first load sets the balance (150 = low, 0 = out); ?role=member shows a member's view.

const fmt = (v: number) => v.toLocaleString("en-US");

/** "820 credits" in the top bar; opens the summary below. Red when running low (the same rule as Billing). */
export function TopbarCredits() {
  const { balance, low } = useCreditStanding();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="tabular-nums">
          <span className={cn("font-normal", low && "text-destructive")}>{fmt(balance)} credits</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 p-0"
        aria-label="Credits"
        // Focus the panel, not its first control: the ⓘ would open its tooltip by itself and take the first Esc.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        <CreditsSummary onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function CreditsSummary({ onNavigate }: { onNavigate: () => void }) {
  // Live balance: drops the moment a screen spends credits (unlock, export, agent).
  const { balance, share, low } = useCreditStanding();
  const { renewsOn } = WORKSPACE.credits;
  const renewal = useNextRenewal();
  // Mounts on each open, so the preview param is read fresh (client only: the content never server-renders).
  const [member] = useState(() => new URLSearchParams(window.location.search).get("role") === "member");
  const spend = useCycleSpend(member ? SIGNED_IN_NAME : undefined);
  const [topUp, setTopUp] = useState(false);
  const out = balance === 0;
  const next = renewal.credits > 0 ? `+${fmt(renewal.credits)} on ${formatDate(renewsOn)}` : renewal.changes ? `${renewal.plan} from ${formatDate(renewsOn)}` : "No monthly credits";
  const leftPct = Math.round(share * 100);

  return (
    <div className="flex flex-col gap-4 p-4">
      {low && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{out ? "You're out of credits" : "Running low on credits"}</AlertTitle>
          <AlertDescription>{renewal.credits > 0 ? `Top up, or wait for ${next}.` : `Top up to keep going. ${next}.`}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-2">
        <p className="flex items-baseline gap-1.5 tabular-nums">
          <span className={cn("text-2xl font-medium tracking-tight", low && "text-destructive")}>{fmt(balance)}</span>
          <span className="text-sm text-muted-foreground">credits left</span>
        </p>
        {/* What's left of this cycle, to the exact value (PATTERNS 9.7: a balance shows what remains; designer
            2026-12-01), beside "credits left"; red and short under 20%. */}
        <Progress
          value={leftPct}
          aria-label={`${leftPct}% of this cycle's credits left${low ? ", running low" : ""}`}
          className={cn("h-1.5", low && "[&>[data-slot=progress-indicator]]:bg-destructive")}
        />
        {/* The next grant. When low, the Alert already says it. */}
        {!low && (
          <div className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
            <span>{next}</span>
            <Hint
              label={
                renewal.changes
                  ? `Plan credits end ${formatDate(renewsOn)}. Bought credits never expire.`
                  : "Unused credits roll over. Bought credits never expire."
              }
            >
              <span tabIndex={0} aria-label="Do credits expire?" className="inline-flex rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <InfoIcon className="size-3.5" aria-hidden />
              </span>
            </Hint>
          </div>
        )}
      </div>

      {spend.length >= 2 && (
        <>
          <Separator />
          <section className="flex flex-col gap-2" aria-labelledby="credits-spent">
            <h3 id="credits-spent" className="text-xs font-semibold text-muted-foreground">
              {member ? "Your spending" : "Spent"} since {formatDate(cycleStart())}
            </h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {spend.slice(0, 3).map((s) => (
                <li key={s.kind} className="flex items-center justify-between gap-3">
                  <span>{s.label}</span>
                  <span className="tabular-nums">{fmt(s.credits)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" asChild>
          <Link href="/settings/billing?tab=usage" onClick={onNavigate}>
            View usage
          </Link>
        </Button>
        <Button onClick={() => setTopUp(true)}>Top up credits</Button>
      </div>
      {/* Inside the popover so the popover stays behind it and shows the new balance after paying. */}
      <TopUpDialog open={topUp} onOpenChange={setTopUp} />
    </div>
  );
}
