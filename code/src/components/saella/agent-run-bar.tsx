"use client";

import { ChevronRightIcon, CircleAlertIcon, CircleCheckIcon, CircleDashedIcon, SquareIcon } from "lucide-react";
import type { AgentStep } from "@/components/saella/agent-steps";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

// An agent run started from a table's selection (PATTERNS 9.20, Leads: "Email these", "Find more like these"). It takes
// the selection bar's place under the table, so the run sits where the user clicked: the steps in one row (spinner
// while running, tick when done, one after another) with Stop, and under them one row for what the run needs from
// the user (an OK with the cost) or how it ended. No chat, no second panel.
// Same frame as SelectionBar: popover surface, hairline, shadow-card, fade + short slide (off under reduced motion).

function StepIcon({ status }: { status: AgentStep["status"] }) {
  if (status === "running") return <Spinner className="size-4 text-brand" />;
  if (status === "error") return <CircleAlertIcon className="size-4 text-destructive-soft-foreground" />;
  if (status === "pending") return <CircleDashedIcon className="size-4 text-muted-foreground" />;
  return <CircleCheckIcon className="size-4 text-success-soft-foreground" />;
}

export function AgentRunBar({
  label,
  steps,
  onStop,
  children,
}: {
  /** Accessible name, e.g. "Agent: email these companies". */
  label: string;
  steps: AgentStep[];
  /** Shown while a step runs. */
  onStop?: () => void;
  /** The row under the steps: the ask (cost + OK) or the outcome with its next action. */
  children?: React.ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="flex max-w-full shrink-0 flex-col self-center rounded-card border bg-popover text-sm shadow-card animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
    >
      <div className={cn("flex min-h-11 items-center gap-3 py-1.5 pl-4", onStop ? "pr-1.5" : "pr-4")}>
        <ol className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1" aria-live="polite">
          {steps.map((s, i) => (
            <li key={s.title} className="flex items-center gap-2">
              {i > 0 && <ChevronRightIcon aria-hidden className="size-3.5 text-muted-foreground" />}
              <StepIcon status={s.status} />
              <span className={cn("whitespace-nowrap", s.status === "pending" ? "text-muted-foreground" : "text-foreground", s.status === "running" && "font-medium")}>
                {s.title}
                <span className="sr-only">
                  {s.status === "done" ? " (done)" : s.status === "running" ? " (running)" : s.status === "error" ? " (failed)" : ""}
                </span>
              </span>
            </li>
          ))}
        </ol>
        {onStop && (
          <Button variant="outline" size="sm" className="ml-auto shrink-0" onClick={onStop}>
            <SquareIcon data-icon="inline-start" className="fill-current" />
            Stop
          </Button>
        )}
      </div>
      {/* empty:hidden: the row's content may render nothing while the run just runs. */}
      {children && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t py-1.5 pr-1.5 pl-4 empty:hidden">{children}</div>}
    </section>
  );
}
