"use client";

import { useState } from "react";
import { CheckIcon, ChevronDownIcon, CircleDashedIcon, CirclePauseIcon, ClockIcon, MinusIcon, TriangleAlertIcon, UnplugIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { BOUNCES } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import type { AgentRun } from "./use-agent-run";
import { type RunState, type TaskKey, type WorkKey, liveLabel, n, needsYou, recipients, running, scopeOf, stats, taskSteps, unlockCost, unlockedNow } from "./run-model";
import { PixelLoader } from "./work-log";

// The task tracker above the composer, after Beautiful UI's TaskRows (MIT), "List" variant: closed, one quiet line
// says where the run is ("Waiting for your reply · Step 3 of 5"); open, the run's steps are rows under it (run-model
// taskSteps), each with its state mark (a filled check once done, a ring that spins while it runs, the step number
// while it waits; an amber mark for bounces, a red pause for an error, a clock for sends queued past the daily limit),
// the label, and on the right the step's real count ("214 with email", "40 of 214"), or for a paid step still to come,
// its cost as a hint. Closed by default: the thread already shows the work, this is for tracking.

type StepMark = "done" | "running" | "current" | "stopped" | "todo" | "skipped" | "paused" | "warn" | "waiting";
type Step = { label: string; mark: StepMark; amount?: string };

const WORK_OF: Record<TaskKey, WorkKey[]> = { find: ["find"], unlock: ["unlock"], write: ["write", "setup"], send: ["send", "retry"], follow: [] };

function steps(s: RunState): Step[] {
  const sc = scopeOf(s);
  const total = recipients(s);
  const notSent = s.gate === "draft" || s.gate === "schedule";
  const sendDone =
    s.gate === "now" && !s.work && !s.halt && s.bounce !== "ask" && !s.deferred && (s.sent >= total || s.rest === "no");
  const followDone = s.fu[4] !== null && s.fu[4] !== "ask" && s.fu[8] !== null && s.fu[8] !== "ask";
  const live = (keys: WorkKey[]) => (s.work && keys.includes(s.work) ? liveLabel(s).count : undefined);
  const x = stats(s);
  // Per step: done and its result, or a state of its own (paused, bounced, queued, not now).
  const state = (key: TaskKey): { done: boolean; amount?: string; mark?: StepMark } => {
    if (key === "find") return { done: s.unlock !== null || s.ask === "unlock", amount: `${n(sc.email)} with email` };
    if (key === "unlock")
      return { done: s.unlock !== null && s.work !== "unlock", amount: s.unlock === "all" ? `${n(unlockCost(s))} unlocked` : `${n(unlockedNow(s))} already unlocked` };
    if (key === "write") return { done: s.campaign, amount: s.seq === "one" ? "1 email" : "3 emails" };
    if (key === "send") {
      if (notSent) return { done: false, mark: "skipped", amount: s.gate === "schedule" ? "Scheduled for Monday" : "Kept as a draft" };
      if (s.halt) return { done: false, mark: "paused", amount: `Paused · ${n(s.sent)} of ${n(total)}` };
      if (s.bounce === "ask") return { done: false, mark: "warn", amount: `${n(total - BOUNCES.total)} of ${n(total)} · ${n(BOUNCES.total)} bounced` };
      if (s.deferred) return { done: false, mark: "waiting", amount: `${n(s.sent)} of ${n(total)} · rest tomorrow` };
      return { done: sendDone, amount: s.bounce ? `${n(x.delivered)} delivered · ${n(x.bounced)} bounced` : `${n(s.sent)} sent` };
    }
    if (notSent || s.deferred) return { done: false, mark: "skipped", amount: "After Day 1 goes out" };
    return { done: followDone };
  };
  let currentSet = false;
  return taskSteps(s).map((p) => {
    const st = state(p.key);
    if (st.mark) {
      if (st.mark !== "skipped") currentSet = true;
      return { label: p.label, mark: st.mark, amount: st.amount };
    }
    if (st.done) return { label: p.label, mark: "done", amount: st.amount };
    const sent = p.key === "send" && s.gate === "now" ? `${n(s.sent)} of ${n(total)}` : undefined;
    if (!currentSet) {
      currentSet = true;
      const mark: StepMark = running(s) ? "running" : s.stopped ? "stopped" : "current";
      return { label: p.label, mark, amount: live(WORK_OF[p.key]) ?? sent ?? (p.cost ? p.costText : undefined) };
    }
    return { label: p.label, mark: "todo", amount: p.cost ? p.costText : undefined };
  });
}

export function StepTracker({ run }: { run: AgentRun }) {
  const { s } = run;
  const [open, setOpen] = useState(false);
  // Only while the agent is executing the user's request (after the first answer).
  if (s.mode !== "run" || !s.job || !s.scope) return null;
  const list = steps(s);
  const at = list.findIndex((x) => x.mark !== "done" && x.mark !== "skipped" && x.mark !== "todo");
  const allDone = at === -1;
  const status = allDone
    ? { icon: <DoneMark />, text: "Done" }
    : s.halt
      ? { icon: <UnplugIcon className="size-3.5 text-destructive-soft-foreground" />, text: "Paused · mailbox disconnected" }
      : s.deferred
        ? { icon: <ClockIcon className="size-3.5" />, text: "Rest queued for tomorrow" }
        : running(s)
      ? { icon: <PixelLoader className="text-foreground" />, text: "Working" }
      : s.stopped
        ? { icon: <CirclePauseIcon className="size-3.5" />, text: "Stopped" }
        : needsYou(s)
          ? { icon: <CircleDashedIcon className="size-3.5" />, text: "Waiting for your reply" }
          : { icon: <CircleDashedIcon className="size-3.5" />, text: "Up next" };
  return (
    // Smaller than the composer under it (designer 2026-11-27): inset 1rem each side, 12px text, a slim row, so the
    // chat bar stays the main thing.
    <Collapsible open={open} onOpenChange={setOpen} className="mx-4 overflow-hidden rounded-lg border bg-card text-xs">
      <CollapsibleTrigger className="group/trk flex h-8 w-full items-center gap-2 px-2.5 text-left text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <span aria-hidden className="flex size-5 shrink-0 items-center justify-center">
          {status.icon}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {status.text}
          <span className="tabular-nums">
            {" "}
            · {allDone ? `${list.length} of ${list.length} steps` : `Step ${at + 1} of ${list.length}`}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className="size-3.5 shrink-0 transition-transform duration-300 ease-emphasized group-aria-expanded/trk:rotate-180 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="overflow-hidden duration-300 ease-emphasized [--radix-accordion-content-height:var(--radix-collapsible-content-height)] data-open:animate-accordion-down data-closed:animate-accordion-up motion-reduce:animate-none">
        <ol aria-label="Steps" className="border-t">
          {list.map((x, i) => (
            <li
              key={x.label}
              className="flex h-8 items-center gap-2 border-b px-2.5 last:border-b-0 animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <span className="flex size-5 shrink-0 items-center justify-center">
                <StepMarkIcon mark={x.mark} index={i + 1} />
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  ["running", "current", "stopped", "paused", "warn", "waiting"].includes(x.mark) ? "font-medium text-foreground" : "text-muted-foreground"
                )}
              >
                {x.label}
              </span>
              {x.amount && <span className="shrink-0 text-muted-foreground tabular-nums">{x.amount}</span>}
            </li>
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A filled check in the success tone: done. Pops in when a step turns done. */
function DoneMark() {
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-success text-success-foreground animate-in zoom-in-50 fade-in duration-300 ease-emphasized motion-reduce:animate-none">
      <CheckIcon className="size-3" strokeWidth={3.5} />
    </span>
  );
}

/** A thin ring around the step number; while the step runs, an arc spins on it (TaskRows' SpinnerRing). */
function NumberRing({ index, spin, strong }: { index: number; spin?: boolean; strong?: boolean }) {
  return (
    <span className="relative flex size-5 items-center justify-center">
      <svg viewBox="0 0 20 20" className={cn("absolute inset-0 size-5", spin && "animate-spin [animation-duration:1.1s] motion-reduce:animate-none")}>
        <circle cx="10" cy="10" r="9.25" fill="none" stroke="var(--border)" strokeWidth="1.5" />
        {spin && <circle cx="10" cy="10" r="9.25" fill="none" stroke="var(--muted-foreground)" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="16.3 41.8" />}
      </svg>
      <span className={cn("relative text-xs leading-none font-medium tabular-nums", strong ? "text-foreground" : "text-muted-foreground")}>{index}</span>
    </span>
  );
}

function StepMarkIcon({ mark, index }: { mark: StepMark; index: number }) {
  if (mark === "done")
    return (
      <>
        <DoneMark />
        <span className="sr-only">Done: </span>
      </>
    );
  if (mark === "running") return <NumberRing index={index} spin strong />;
  if (mark === "current") return <NumberRing index={index} strong />;
  if (mark === "stopped") return <CirclePauseIcon aria-label="Stopped" className="size-4 text-muted-foreground" />;
  if (mark === "paused") return <CirclePauseIcon aria-label="Paused on an error" className="size-4 text-destructive-soft-foreground" />;
  if (mark === "warn") return <TriangleAlertIcon aria-label="Needs a look" className="size-3.5 text-warning-soft-foreground" />;
  if (mark === "waiting") return <ClockIcon aria-label="Queued" className="size-3.5 text-muted-foreground" />;
  if (mark === "skipped") return <MinusIcon aria-label="Not now" className="size-3.5 text-muted-foreground" />;
  return <NumberRing index={index} />;
}
