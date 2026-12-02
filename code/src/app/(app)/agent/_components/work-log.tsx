"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  CheckIcon,
  ChevronRightIcon,
  LockOpenIcon,
  type LucideIcon,
  PenLineIcon,
  PlayIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  Settings2Icon,
  UnplugIcon,
} from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { closeAgentDetail, openWorkDetail, useAgentDetail, useWorkFocus } from "@/lib/mock/agent-status";
import { cn } from "@/lib/utils";
import { useShowDetail } from "./gate-card";
import { type Entry, type RunState, WORK_VERB, type WorkKey, liveLabel, workPhases, workTime } from "./run-model";

// The agent's work in the thread: one quiet line per piece of work (Grok, designer 2026-12-02). Its steps and the
// sources it used open in the detail panel beside the chat (work-panel.tsx), never inline: "Searched for 8s ›".

/** The wave across the 3×3 grid: each cell lights up 90ms after its neighbour, a chevron front driving right. */
const WAVE = Array.from({ length: 9 }, (_, i) => ((i % 3) + Math.abs(Math.floor(i / 3) - 1)) * 90);

/**
 * The live "working" mark, after Beautiful UI's LoadingState "Dots" (MIT): a 3×3 grid of dots with a light wave
 * running through it, in the colour of the text beside it. Calmer than a spinner, and it reads as work, not waiting.
 * Reduced motion: the grid stays still at half strength (the elapsed time beside it still ticks).
 */
function PixelLoader({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-3.5 shrink-0 grid-cols-3 place-content-center gap-px", className)}>
      {WAVE.map((delay, i) => (
        <span
          key={i}
          className="size-1 rounded-full bg-current opacity-15 animate-[pixel-on_650ms_ease-in-out_infinite] motion-reduce:animate-none motion-reduce:opacity-50"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

/** Seconds since `from`, ticking each second while `on`. */
function useElapsed(from: number | undefined, on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return from === undefined ? undefined : Math.max(0, now - from);
}

/** The settled glyph of each kind of work: what it was, at a glance, once the loader stops. */
export const WORK_ICON: Record<WorkKey, LucideIcon> = { find: SearchIcon, unlock: LockOpenIcon, write: PenLineIcon, setup: Settings2Icon, send: SendIcon, retry: RotateCcwIcon };

/** "Searched for 8s", or what it's doing now. */
export const workIsLive = (e: Extract<Entry, { t: "work" }>, s: RunState) => !e.result && s.work === e.key;
export const doneLabel = (e: Extract<Entry, { t: "work" }>) => `${WORK_VERB[e.key]} for ${workTime((e.doneAt ?? e.at ?? 0) - (e.at ?? 0))}`;

/** The panel shows these pieces of work now (on /agent): their line and sources button read as pressed. */
function useShown(ids: number[], section?: "sources") {
  const onAgentPage = usePathname() === "/agent";
  const detail = useAgentDetail();
  const focus = useWorkFocus();
  return onAgentPage && detail === "work" && ids.some((id) => focus.ids.includes(id)) && (!section || focus.section === section);
}

/**
 * The agent's work, one quiet line. While it runs: the dot loader, the step it's on in a shimmer and the seconds (Stop
 * is the composer's). Continue at the right once stopped. Once done the loader becomes the work's icon and the line settles to "Searched for 7s ›". A click opens
 * the steps in the detail panel (a second click closes it). Paused on an error (the mailbox demo), the line itself says
 * what broke, in the error tone, so nothing needs opening.
 */
export function WorkLog({ e, s, onResume }: { e: Extract<Entry, { t: "work" }>; s: RunState; onResume: () => void }) {
  const live = workIsLive(e, s);
  const working = live && !s.stopped && !s.halt;
  const elapsed = useElapsed(e.at, working);
  const show = useShowDetail();
  const pressed = useShown([e.id]);
  if (!e.result && !live) return null;
  const { phases, at } = workPhases(s, e.key);
  const Icon = WORK_ICON[e.key];
  const broke = live && s.halt === "mailbox";

  return (
    <div className="flex min-h-8 items-center gap-2" aria-live="off">
      <Hint label={pressed ? "Hide steps" : "Show steps"}>
        <Button
          variant="ghost"
          aria-pressed={pressed}
          onClick={() => (pressed ? closeAgentDetail() : show(() => openWorkDetail([e.id], "steps")))}
          className={cn(
            "group/fold -mx-1.5 h-auto min-w-0 gap-2 rounded-md px-1.5 py-1 text-sm font-normal text-subtle-foreground tabular-nums hover:bg-foreground/5 hover:text-foreground aria-pressed:bg-foreground/5 aria-pressed:text-foreground dark:hover:bg-foreground/5",
            broke && "text-destructive-soft-foreground hover:text-destructive-soft-foreground"
          )}
        >
          {working ? <PixelLoader className="text-subtle-foreground" /> : broke ? <UnplugIcon aria-hidden /> : <Icon aria-hidden />}
          {working ? (
            <span className="flex min-w-0 items-baseline gap-1.5">
              {/* The step it's on, in a shimmer (it's alive), light grey as Grok's "Thought for 15s" (designer 2026-12-02). */}
              <span className="shimmer truncate text-subtle-foreground motion-reduce:shimmer-none">{phases[at] ?? "Working"}</span>
              {elapsed !== undefined && <span>{workTime(elapsed)}</span>}
            </span>
          ) : (
            <span key={live ? "stopped" : "done"} className="truncate animate-in fade-in duration-300 motion-reduce:animate-none">
              {broke ? `Mailbox disconnected · paused at ${liveLabel(s).count}` : live ? (s.halt ? "Paused" : "Stopped") : doneLabel(e)}
            </span>
          )}
          <ChevronRightIcon aria-hidden className="size-3.5 shrink-0" />
        </Button>
      </Hint>
      {/* Stop is on the composer (its Send turns into ■ while the agent works; Grok, designer 2026-12-02). */}
      {live && s.stopped && (
        <Button variant="outline" size="sm" className="ml-auto" onClick={onResume}>
          <PlayIcon data-icon="inline-start" />
          Continue
        </Button>
      )}
    </div>
  );
}

/**
 * The steps of one piece of work, in the detail panel (Grok's "Thoughts" panel): the notes, each with its check, the one
 * running now with a small spinning ring, a paused error in the error tone, then the result line.
 * Live while the work runs.
 */
export function WorkSteps({ e, s }: { e: Extract<Entry, { t: "work" }>; s: RunState }) {
  const live = workIsLive(e, s);
  const working = live && !s.stopped && !s.halt;
  const { phases, at } = workPhases(s, e.key);
  const done = live ? phases.slice(0, at) : phases;
  const count = live && e.key !== "write" ? liveLabel(s).count : undefined;
  const rows: React.ReactNode[] = done.map((p) => (
    <>
      <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle-foreground" strokeWidth={2.25} />
      <span>{p}</span>
    </>
  ));
  if (live && phases[at])
    rows.push(
      <>
        {working ? (
          <span aria-hidden className="mt-1 ml-0.5 size-3 shrink-0 animate-spin rounded-full border-[1.5px] border-border border-t-foreground [animation-duration:700ms] motion-reduce:animate-none" />
        ) : (
          <span aria-hidden className="mt-1 ml-0.5 size-3 shrink-0 rounded-full border-[1.5px] border-border" />
        )}
        <span>
          <span className={cn(working && "shimmer motion-reduce:shimmer-none")}>{phases[at]}</span>
          {count && <span className="text-subtle-foreground"> · {count}</span>}
        </span>
      </>
    );
  if (live && s.halt === "mailbox")
    rows.push(
      <>
        <UnplugIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive-soft-foreground" />
        <span className="text-destructive-soft-foreground">Mailbox disconnected · paused at {liveLabel(s).count}</span>
      </>
    );
  if (e.result)
    rows.push(
      <>
        <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle-foreground" strokeWidth={2.25} />
        <span className="sr-only">Done: </span>
        <span>{e.result}</span>
      </>
    );
  return (
    <ol className="flex flex-col text-sm tabular-nums">
      {rows.map((r, i) => (
        <li key={i} className="flex min-h-7 items-start gap-2 py-1">
          {r}
        </li>
      ))}
    </ol>
  );
}

