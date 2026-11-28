"use client";

import { CornerDownLeftIcon } from "lucide-react";
import { AnimatedSparkles } from "@/components/saella/animated-sparkles";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import type { Described } from "@/lib/mock/lead-agent";

// Find companies › describe instead of filter (PATTERNS 9.20, after Apollo's "describe your audience"): under the
// search box, the filters the agent read from the text and how many companies they find, before anything changes.
// Enter or a click sets them; the plain keyword search keeps running meanwhile, so there is no mode to switch.
// The sparkles are this touchpoint's one agent mark. What couldn't be used is said in one line under it.

export function DescribeOffer({
  described,
  count,
  onApply,
}: {
  described: Described;
  /** Companies the filters would list on this tab. */
  count: number;
  onApply: () => void;
}) {
  return (
    <div className="flex flex-col p-1">
      {described.mapped ? (
        <Button
          variant="ghost"
          className="h-auto w-full items-start justify-start gap-3 px-3 py-2 text-left font-normal whitespace-normal"
          onClick={onApply}
        >
          <AnimatedSparkles className="mt-0.5 text-primary-soft-foreground" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-medium">Set filters: {described.summary}</span>
            <span className="text-muted-foreground tabular-nums">
              {count.toLocaleString("en-US")} {count === 1 ? "company" : "companies"}
            </span>
          </span>
          <Kbd aria-hidden className="mt-0.5">
            <CornerDownLeftIcon />
          </Kbd>
        </Button>
      ) : (
        <p className="flex items-start gap-3 px-3 py-2 text-sm font-medium">
          <AnimatedSparkles className="mt-0.5 text-primary-soft-foreground" />
          No matching filters
        </p>
      )}
      {described.notes.length > 0 && (
        <p className="px-3 pb-2 pl-10 text-sm text-muted-foreground">{described.notes.join(" · ")}</p>
      )}
    </div>
  );
}
