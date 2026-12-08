"use client";

// Get started steps (live app: Repo EmailOnboardingChecklist + guided-steps.ts, PRD Master v1.5.3/1.5.4, v1.6.3), as a
// modal over Overview (designer 2026-12-08, after Traveloka's "Khuyến mãi" popup): the checklist's rows as before, × to close
// when not needed, "Show setup steps" on the empty Overview to open it again. It opens by itself while steps are left,
// until the user closes it.
// - Six steps: Saella's "Company details" first, then the five of the shared guided list (the same list the agent's
//   guided start reads, lib/mock/setup-progress.ts, PRD AC-ORG-GS-08).
// - No hand tick (designer 2026-12-08; the live app has "Mark as done"): a step ticks itself when its work is done, by
//   the data or by the flow that did it (setup wizard, the agent's guided start).
// - Only the current step has the solid button; done steps say Done; steps to come stay readable, no button.
// - After the six, under "Social posting · New": Connect your social pages (beyond the PRD), only while Social is in the
//   app, not counted in "x / 6"; its button is an outline one.

import Link from "next/link";
import { AtSignIcon, CheckIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { openAgent } from "@/components/features/agent-chat/agent-chat-provider";
import { SOCIAL_IN_MENU } from "@/components/layout/app-sidebar";
import { REQUIRED_STEPS, type SetupStep, type SetupStepKey, shownSteps } from "@/lib/mock/setup-progress";
import { guideHref } from "@/components/saella/guide-hint";
import { cn } from "@/lib/utils";

export { type SetupStepKey } from "@/lib/mock/setup-progress";

export function SetupStepsDialog({
  open,
  onOpenChange,
  proven,
  marked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Steps the workspace data proves done. */
  proven: Set<SetupStepKey>;
  /** Steps a flow marked done (the setup wizard, the agent's guided start). */
  marked: Set<SetupStepKey>;
}) {
  const isDone = (k: SetupStepKey) => proven.has(k) || marked.has(k);
  const count = REQUIRED_STEPS.filter((s) => isDone(s.key)).length;
  const active = REQUIRED_STEPS.find((s) => !isDone(s.key))?.key;
  const optional = shownSteps(SOCIAL_IN_MENU).filter((s) => s.optional);
  /** Acting on a step closes the modal: the step's page or the agent takes over. */
  const close = () => onOpenChange(false);

  /** One step as a row, as the checklist was (designer 2026-12-08: "keep the old UI" inside the modal): its mark
   *  (number, tick, or icon), what it is, and on the right its button. */
  const card = (s: SetupStep, mark: React.ReactNode) => {
    const done = isDone(s.key);
    const isActive = s.key === active;
    const action = s.href ? (
      <Button size="sm" variant={isActive ? "default" : "outline"} asChild>
        <Link href={guideHref(s.key, s.href)} onClick={close}>
          {s.cta}
        </Link>
      </Button>
    ) : (
      <Button
        size="sm"
        variant={isActive ? "default" : "outline"}
        onClick={() => {
          close();
          openAgent({ prompt: s.prompt });
        }}
      >
        {s.cta}
      </Button>
    );
    return (
      <li
        key={s.key}
        className={cn(
          "flex items-center gap-3.5 rounded-card border px-3.5 py-3",
          // The current step: a darker frame; its solid button is the one orange mark.
          isActive && "border-foreground/30",
        )}
      >
        <span
          role={done ? "img" : undefined}
          aria-label={done ? `${s.label}: done` : undefined}
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full border text-sm tabular-nums [&_svg]:size-4",
            done
              ? "border-transparent bg-success text-success-foreground"
              : isActive
                ? "border-foreground/40 font-medium text-foreground"
                : "text-muted-foreground",
          )}
        >
          {done ? <CheckIcon /> : mark}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn("font-medium", !done && !isActive && !s.optional && "text-muted-foreground")}>{s.label}</span>
          <span className="text-sm text-muted-foreground">{s.desc}</span>
        </div>
        {!done && (isActive || s.optional) && action}
      </li>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[min(90vh,52rem)] flex-col gap-0 overflow-hidden p-0 outline-none sm:max-w-2xl"
        // Focus the dialog itself, not ×: no focus ring on a button nobody picked.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        tabIndex={-1}
      >
        {/* The head stays put (× in it, never under the scrollbar); only the steps scroll. */}
        <DialogHeader className="shrink-0 gap-3 border-b px-6 pt-5 pb-4">
          <div className="flex items-center gap-3">
            <DialogTitle className="flex-1 font-heading text-lg font-medium">Get started</DialogTitle>
            <DialogDescription className="text-sm tabular-nums">
              {count} / {REQUIRED_STEPS.length}
            </DialogDescription>
            <DialogClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mr-2 text-muted-foreground">
                <XIcon />
              </Button>
            </DialogClose>
          </div>
          <Progress
            value={(count / REQUIRED_STEPS.length) * 100}
            aria-label={`${count} of ${REQUIRED_STEPS.length} steps complete`}
            className="*:data-[slot=progress-indicator]:bg-brand"
          />
        </DialogHeader>

        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-6 pt-4 pb-6">
        <ol className="flex flex-col gap-2.5">{REQUIRED_STEPS.map((s, i) => card(s, i + 1))}</ol>

        {optional.length > 0 && (
          <div role="group" aria-labelledby="setup-optional" className="flex flex-col gap-3">
            <p id="setup-optional" className="flex items-center gap-2 font-heading text-base font-medium">
              Social posting
              <Badge variant="brand" className="h-4.5 px-1.5 text-[11px]">
                New
              </Badge>
            </p>
            <ul className="flex flex-col gap-2.5">{optional.map((s) => card(s, <AtSignIcon />))}</ul>
          </div>
        )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
