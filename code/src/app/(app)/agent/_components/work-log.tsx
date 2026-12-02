"use client";

import { useEffect, useState } from "react";
import { CheckIcon, ChevronRightIcon, type LucideIcon, PenLineIcon, PlayIcon, SearchIcon, SendIcon, UnplugIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type Entry, type RunState, WORK_VERB, type WorkKey, liveLabel, workPhases, workTime, workTools } from "./run-model";

// The agent's work in the thread, as Grok Bot shows its thinking (designer 2026-12-02): while it runs, a muted header
// "Working for 4s" and the live steps under it, one row each; once done it folds to one muted line "Worked for 14s ›"
// with a hairline under it, then the answer. The line opens the steps in place (and closes them again). Pieces of work
// that run back to back without the user speaking share one line (one per agent turn).

type Work = Extract<Entry, { t: "work" }>;

/** The settled glyph of each kind of work: a finished step's small icon. */
const WORK_ICON: Record<WorkKey, LucideIcon> = { find: SearchIcon, write: PenLineIcon, send: SendIcon };

const workIsLive = (e: Work, s: RunState) => !e.result && s.work === e.key;
const doneLabel = (e: Work) => `${WORK_VERB[e.key]} for ${workTime((e.doneAt ?? e.at ?? 0) - (e.at ?? 0))}`;
/** A turn's pieces of work in one: "Searched for 8s" for one, "Worked for 12s" from the first start to the last end. */
const groupLabel = (es: Work[]) => {
  if (es.length === 1) return doneLabel(es[0]);
  const last = es.at(-1)!;
  return `Worked for ${workTime((last.doneAt ?? last.at ?? 0) - (es[0].at ?? 0))}`;
};

/** How long since `at`, ticking every second while `on`. */
function useElapsed(at: number | undefined, on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return workTime(Math.max(0, now - (at ?? now)));
}

/**
 * The agent's work in a turn (`es`: back to back, the last one maybe running). Running: the header and every step so
 * far (Stop is the composer's; Continue beside the header once stopped). Paused on an error (the mailbox demo), the
 * header says what broke, in the error tone. Done: the folded line; a click opens the steps under it.
 */
export function WorkLog({ es, s, onResume }: { es: Work[]; s: RunState; onResume: () => void }) {
  const [open, setOpen] = useState(false);
  const shown = es.filter((x) => x.result || workIsLive(x, s));
  const e = shown.at(-1);
  const live = !!e && workIsLive(e, s);
  const working = live && !s.stopped && !s.halt;
  const elapsed = useElapsed(shown[0]?.at, working);
  if (!e) return null;
  const broke = live && s.halt === "mailbox";
  const steps = (
    <div className="flex flex-col">
      {shown.map((w) => (
        <WorkSteps key={w.id} e={w} s={s} />
      ))}
    </div>
  );

  if (live)
    return (
      <div className="flex flex-col gap-1" aria-live="off">
        <div className="flex min-h-7 items-center gap-2 text-sm text-subtle-foreground tabular-nums">
          {broke ? (
            <span className="flex items-center gap-1.5 text-destructive-soft-foreground">
              <UnplugIcon aria-hidden className="size-3.5" />
              Mailbox disconnected · paused at {liveLabel(s).count}
            </span>
          ) : (
            <span>{working ? `Working for ${elapsed}` : s.halt ? "Paused" : "Stopped"}</span>
          )}
          {s.stopped && (
            <Button variant="outline" size="xs" onClick={onResume}>
              <PlayIcon data-icon="inline-start" />
              Continue
            </Button>
          )}
        </div>
        {steps}
      </div>
    );

  return (
    <div className="flex flex-col gap-1 border-b border-border/70 pb-2">
      <Button
        variant="ghost"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="-mx-1.5 h-auto min-w-0 gap-1 self-start rounded-md px-1.5 py-1 text-sm font-normal text-subtle-foreground tabular-nums hover:bg-foreground/5 hover:text-foreground dark:hover:bg-foreground/5"
      >
        <span className="truncate">{groupLabel(shown)}</span>
        <ChevronRightIcon aria-hidden className={cn("size-3.5 shrink-0 transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} />
      </Button>
      {open && <div className="animate-in fade-in duration-200 motion-reduce:animate-none">{steps}</div>}
    </div>
  );
}

/**
 * The steps of one piece of work (Grok's thinking): a row each, its small icon and text, a search with a tiny count of
 * its sources. Finished rows muted; the one running now has a small spinning ring and a shimmer. The result last.
 */
function WorkSteps({ e, s }: { e: Work; s: RunState }) {
  const live = workIsLive(e, s);
  const working = live && !s.stopped && !s.halt;
  const { phases, at } = workPhases(s, e.key);
  const done = live ? phases.slice(0, at) : phases;
  const count = live && e.key !== "write" ? liveLabel(s).count : undefined;
  const Icon = WORK_ICON[e.key];
  const sources = e.key === "find" ? workTools(s, e.key).length : 0;
  const tag = (i: number) => (sources > 0 && i === 0 ? <span className="ml-1.5 text-xs text-subtle-foreground">{sources} sources</span> : null);
  const rows: React.ReactNode[] = done.map((p, i) => (
    <>
      <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {p}
        {tag(i)}
      </span>
    </>
  ));
  if (live && phases[at])
    rows.push(
      <>
        {working ? (
          <span aria-hidden className="mt-0.5 size-3.5 shrink-0 animate-spin rounded-full border-[1.5px] border-border border-t-foreground [animation-duration:700ms] motion-reduce:animate-none" />
        ) : (
          <span aria-hidden className="mt-0.5 size-3.5 shrink-0 rounded-full border-[1.5px] border-border" />
        )}
        <span className="text-foreground">
          <span className={cn(working && "shimmer motion-reduce:shimmer-none")}>{phases[at]}</span>
          {count && <span className="text-subtle-foreground"> · {count}</span>}
          {tag(at)}
        </span>
      </>
    );
  if (live && s.halt === "mailbox")
    rows.push(
      <>
        <UnplugIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-destructive-soft-foreground" />
        <span className="text-destructive-soft-foreground">Mailbox disconnected · paused at {liveLabel(s).count}</span>
      </>
    );
  if (e.result)
    rows.push(
      <>
        <CheckIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={2.25} />
        <span className="sr-only">Done: </span>
        <span>{e.result}</span>
      </>
    );
  return (
    <ol className="flex flex-col text-sm text-subtle-foreground tabular-nums">
      {rows.map((r, i) => (
        <li key={i} className="flex min-h-7 items-start gap-2 py-1">
          {r}
        </li>
      ))}
    </ol>
  );
}
