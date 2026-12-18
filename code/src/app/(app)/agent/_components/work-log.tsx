"use client";

import { useEffect, useState } from "react";
import { CheckIcon, type LucideIcon, PenLineIcon, SearchIcon, SendIcon, Undo2Icon, UnplugIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PageLink } from "./leads-cards";
import { type Entry, type RunState, UNDO_MS, WORK_VERB, type WorkKey, batchSize, liveLabel, n, sentBefore, sentTitle, target, workPhases, workTime, workTools } from "./run-model";
import { reportHref } from "./run-records";
import { FoldedLog, LiveHeader, ProgressLine, SPIN, StepList, useElapsed } from "./thread-parts";

// The agent's work in the thread, as Grok Bot shows its thinking (designer 2026-12-02): while it runs, a muted header
// "Working for 4s" and the live steps under it, one row each; once done it folds to one muted line "Worked for 14s ›"
// with a hairline under it, then the answer. The line opens the steps in place (and closes them again). Pieces of work
// that run back to back without the user speaking share one line (one per agent turn). The log's atoms are the ones
// every task type shares (thread-parts.tsx).

type Work = Extract<Entry, { t: "work" }>;

/** The settled glyph of each kind of work: a finished step's small icon. */
const WORK_ICON: Record<WorkKey, LucideIcon> = { find: SearchIcon, write: PenLineIcon, send: SendIcon };

const workIsLive = (e: Work, s: RunState) => !e.result && s.work === e.key;
const doneLabel = (e: Work) => (e.sent ? sentTitle(e.sent) : `${WORK_VERB[e.key]} for ${workTime((e.doneAt ?? e.at ?? 0) - (e.at ?? 0))}`);
/** A turn's pieces of work in one: "Searched for 8s" for one, "Worked for 12s" from the first start to the last end. */
const groupLabel = (es: Work[]) => {
  if (es.length === 1) return doneLabel(es[0]);
  const last = es.at(-1)!;
  return `Worked for ${workTime((last.doneAt ?? last.at ?? 0) - (es[0].at ?? 0))}`;
};

/** Minutes the real send would take per email (paced sending; the mock runs it in seconds). */
const MIN_PER_EMAIL = 0.6;

/** The send in progress, as one quiet line (designer 2026-12-02: simpler): "Sending · 20 of 50 · ~18 min" in the work
 *  line's grey, a short thin bar after it; why it's slow on hover. */
function SendProgress({ s, onResume }: { s: RunState; onResume: () => void }) {
  const total = batchSize(s);
  const done = Math.min(total, Math.max(0, s.sent - sentBefore(s)));
  const left = Math.max(1, Math.round((total - done) * MIN_PER_EMAIL));
  const paused = s.stopped || !!s.halt;
  return (
    <ProgressLine
      verb={paused ? "Paused" : "Sending"}
      done={done}
      total={total}
      eta={paused ? undefined : `~${left} min`}
      hint="Paced to protect your sending. You can leave this page."
      label="Emails sent"
      onResume={s.stopped ? onResume : undefined}
    />
  );
}

/** Whole seconds left until `until`, ticking while shown. */
function useSecondsLeft(until: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

/**
 * Send's Undo window (designer 2026-12-15): "Sending to 50 hotels in 28s" in the work line's grey and Undo beside it,
 * like the line's Continue. Nothing has gone out yet; Undo takes it all back, credits too. Read out once, not each second.
 */
function PendingSend({ s, onUndo }: { s: RunState; onUndo: () => void }) {
  const left = useSecondsLeft((s.pending?.at ?? 0) + UNDO_MS);
  const who = `${n(batchSize(s))} ${target(s)}`;
  return (
    <div className="flex min-h-7 items-center gap-2 text-sm text-subtle-foreground tabular-nums">
      <SendIcon aria-hidden className="size-3.5 shrink-0" />
      <span aria-hidden className="shimmer motion-reduce:shimmer-none">
        Sending to {who} in {left}s
      </span>
      <span role="status" className="sr-only">
        Sending to {who} in {UNDO_MS / 1000} seconds. You can undo it.
      </span>
      <Button variant="outline" size="xs" onClick={onUndo}>
        <Undo2Icon data-icon="inline-start" />
        Undo
      </Button>
    </div>
  );
}

/**
 * The agent's work in a turn (`es`: back to back, the last one maybe running). Running: the header and every step so
 * far (Stop is the composer's; Continue beside the header once stopped). Paused on an error (the mailbox demo), the
 * header says what broke, in the error tone. Done: the folded line; a click opens the steps under it. A send that went
 * out says so, with the way to its report (designer 2026-12-17: "Sent email 1" in grey was easy to miss).
 */
export function WorkLog({ es, s, onResume, onUndo }: { es: Work[]; s: RunState; onResume: () => void; onUndo: () => void }) {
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

  // Sending takes long for real (paced to protect the sender's reputation): a progress line instead of the steps
  // (designer 2026-12-02), so the user sees how far along it is and that they needn't wait here.
  if (live && e.key === "send" && s.pending) return <PendingSend s={s} onUndo={onUndo} />;
  if (live && e.key === "send" && !broke) return <SendProgress s={s} onResume={onResume} />;

  if (live)
    return (
      <div className="flex flex-col gap-1" aria-live="off">
        <LiveHeader onResume={s.stopped ? onResume : undefined}>
          {broke ? (
            <span className="flex items-center gap-1.5 text-destructive-soft-foreground">
              <UnplugIcon aria-hidden className="size-3.5" />
              Mailbox disconnected · paused at {liveLabel(s).count}
            </span>
          ) : (
            <span>{working ? `Working for ${elapsed}` : s.halt ? "Paused" : "Stopped"}</span>
          )}
        </LiveHeader>
        {steps}
      </div>
    );

  const report = shown.length === 1 && e.sent && reportHref(s, e.sent.batch);
  return (
    <FoldedLog label={groupLabel(shown)} action={report ? <PageLink href={report} className="text-sm">View report</PageLink> : undefined}>
      {steps}
    </FoldedLog>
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
  const tag = (i: number) => (sources > 0 && i === 0 ? <span className="text-subtle-foreground"> · {sources} sources</span> : null);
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
          <span aria-hidden className={cn(SPIN, "mt-0.5")} />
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
  return <StepList rows={rows} />;
}
