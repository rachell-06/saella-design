"use client";

// Get started checklist, as the live app builds it (Repo EmailOnboardingChecklist + guided-steps.ts, PRD Master
// v1.5.3/1.5.4, v1.6.3). Until every step is done (by the data, or ticked by the user) Overview shows this instead of
// the numbers. Six steps: Saella's "Company details" first (onboarding no longer asks for the company, and "Saella
// shows your data" needs its countries and industries), then the five of the
// shared guided list. Only the current step has a button, later steps are dimmed.
// A step can be ticked by hand after a confirm; a hand tick can be undone, a step the data proves done cannot.
// Ticking "Create a campaign" also ticks "Design your email" (live app `implies`).
// After the six, set apart under "Optional": Connect your social pages (designer 2026-12-07, beyond the PRD), only while
// Social is in the app. It is not counted in "x / 6" or the bar, and its button is an outline one, always there while
// it isn't done, so the current step keeps the page's one solid orange button.

import { useState } from "react";
import Link from "next/link";
import { AtSignIcon, CheckIcon } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { openAgent } from "@/components/features/agent-chat/agent-chat-provider";
import { Hint } from "@/components/saella/hint";
import { SOCIAL_IN_MENU } from "@/components/layout/app-sidebar";
import { REQUIRED_STEPS, STEPS, type SetupStep, type SetupStepKey, shownSteps } from "@/lib/mock/setup-progress";
import { cn } from "@/lib/utils";

// The steps are the one list the agent's guided start reads too (lib/mock/setup-progress.ts, PRD AC-ORG-GS-08).
export { type SetupStepKey } from "@/lib/mock/setup-progress";

export function SetupGuide({
  proven,
  marked,
  onMark,
}: {
  /** Steps the workspace data proves done. */
  proven: Set<SetupStepKey>;
  /** Steps the user ticked by hand. */
  marked: Set<SetupStepKey>;
  onMark: (keys: SetupStepKey[], on: boolean) => void;
}) {
  const [confirm, setConfirm] = useState<(typeof STEPS)[number] | null>(null);
  const isDone = (k: SetupStepKey) => proven.has(k) || marked.has(k);
  const count = REQUIRED_STEPS.filter((s) => isDone(s.key)).length;
  const active = REQUIRED_STEPS.find((s) => !isDone(s.key))?.key;
  const optional = shownSteps(SOCIAL_IN_MENU).filter((s) => s.optional);
  const also = confirm?.implies
    ?.filter((k) => !isDone(k))
    .map((k) => STEPS.find((s) => s.key === k)!.label);

  /** One step: the tick (its number, or the optional step's icon), what it is, and its button. */
  const row = (s: SetupStep, mark: React.ReactNode) => {
    const done = isDone(s.key);
    const handTicked = done && !proven.has(s.key);
    const isActive = s.key === active;
    return (
      <li
        key={s.key}
        className={cn(
          "flex items-center gap-3.5 rounded-card border px-3.5 py-3",
          isActive && "border-primary bg-primary-subtle",
        )}
      >
        {/* The number is the tick, as in the live app. Done reads as an achievement (green tick, full strength), not as
            disabled; a data-proven step can't be undone, so its tick is a plain mark, not a dimmed disabled button.
            Steps still to come stay readable (people prepare from them) with a neutral number; only the current step
            carries the brand colour and the button (designer 2026-12-07). */}
        {done && !handTicked ? (
          <span
            role="img"
            aria-label={`${s.label}: done`}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground [&_svg]:size-4"
          >
            <CheckIcon />
          </span>
        ) : (
        <Hint
          label={
            done && !handTicked
              ? undefined
              : handTicked
                ? "Undo"
                : "Mark as done"
          }
        >
          <Button
            variant="outline"
            size="icon-sm"
            className={cn(
              "shrink-0 rounded-full tabular-nums",
              done
                ? "border-transparent bg-success text-success-foreground hover:bg-success/90 hover:text-success-foreground"
                : isActive
                  ? "border-primary text-primary-soft-foreground"
                  : "text-muted-foreground",
            )}
            aria-label={
              handTicked
                ? `Undo “${s.label}”`
                : done
                  ? `${s.label}: done`
                  : `Mark “${s.label}” as done`
            }
            onClick={() =>
              handTicked ? onMark([s.key], false) : setConfirm(s)
            }
          >
            {done ? <CheckIcon /> : mark}
          </Button>
        </Hint>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn("flex items-center gap-2 font-medium", !done && !isActive && !s.optional && "text-muted-foreground")}>
            {s.label}
          </span>
          <span className="text-sm text-muted-foreground">
            {s.desc}
          </span>
        </div>
        {s.optional && !done && s.href && (
          <Button size="sm" variant="outline" asChild>
            <Link href={s.href}>{s.cta}</Link>
          </Button>
        )}
        {isActive &&
          (s.href ? (
            <Button size="sm" asChild>
              <Link href={s.href}>{s.cta}</Link>
            </Button>
          ) : (
            <Button size="sm" onClick={() => openAgent({ prompt: s.prompt })}>
              {s.cta}
            </Button>
          ))}
      </li>
    );
  };

  return (
    // While the floating agent is open (guided start), the guide makes room for it so the current step's button is
    // never under the chat: right padding = the window's inset minus the page's own 24px padding.
    <div className="pr-[max(0px,calc(var(--agent-float-inset,0px)-1.5rem))] transition-[padding] duration-150 motion-reduce:transition-none">
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pt-2">
      <div className="flex flex-col gap-1">
        {/* Says the goal, not a second welcome (the onboarding welcome screen says "Welcome to Saella"). */}
        <h2 className="font-heading text-2xl font-normal tracking-tight">Set up your first campaign</h2>
        <p className="text-sm text-muted-foreground">Your results show here after you send.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-base font-medium">
            Get started
          </CardTitle>
          <CardAction>
            <span className="text-sm text-muted-foreground tabular-nums">
              {count} / {REQUIRED_STEPS.length}
            </span>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* The count sits in the header; the bar alone shows the progress. */}
          <Progress
            value={(count / REQUIRED_STEPS.length) * 100}
            aria-label={`${count} of ${REQUIRED_STEPS.length} steps complete`}
            className="*:data-[slot=progress-indicator]:bg-brand"
          />

          <ol className="flex flex-col gap-2.5">{REQUIRED_STEPS.map((s, i) => row(s, i + 1))}</ol>

          {optional.length > 0 && (
            <div role="group" aria-labelledby="setup-optional" className="flex flex-col gap-2">
              <span id="setup-optional" className="text-xs font-medium text-muted-foreground">
                Optional
              </span>
              <ul className="flex flex-col gap-2.5">{optional.map((s) => row(s, <AtSignIcon />))}</ul>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark “{confirm?.label}” as done?</AlertDialogTitle>
            <AlertDialogDescription>
              Saella won&apos;t guide you through this step.
              {also && also.length > 0 && ` It also marks: ${also.join(", ")}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                confirm && onMark([confirm.key, ...(confirm.implies ?? [])], true)
              }
            >
              Mark as done
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </div>
  );
}
