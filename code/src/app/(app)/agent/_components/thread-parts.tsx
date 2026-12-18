"use client";

// The thread parts every task type shares (designer 2026-12-04: one agent for every Saella feature). Each task runs the
// same shape: one short sentence + the Plan → Start → the step log (one row per step, "Details" opens a modal) → the
// Review, the only gate before anything external happens (send, publish, reply, merge) → progress per item, failures
// with Retry only on the failed ones → a result line that opens the Results modal. Email outreach (run-model.ts) feeds
// the same atoms (its WorkLog, its send progress); social, inbox and leads feed the task cards below (tasks/*).
//
// Grok-clean rules, for every task type:
// - Each Saella turn = one short sentence + at most one card. One solid orange (primary) button per card.
// - No pills inside cards; changes are typed in the composer, whose hint says what can be typed. Quick-reply pills only
//   for a clarifying question.
// - Heavy info (lists, full posts, previews, results) opens in the result modal (modal-page.tsx), never in the chat.
// - Decided cards fold into a compact one-line box (gate-card DecidedBox).
// - Tooltips ≤ 10 words (lint saella/short-hint).
import { useEffect, useState } from "react";
import { CheckIcon, ChevronRightIcon, CircleAlertIcon, CircleCheckIcon, EyeIcon, FileTextIcon, ListIcon, MapIcon, PlayIcon, RotateCwIcon, XIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { openAgentDetail } from "@/lib/mock/agent-status";
import { useCreditBalance } from "@/lib/mock/credits";
import { cn } from "@/lib/utils";
import { CHIP_LINK, DecidedBox, Details, OkCard, ShortOfCredits } from "./gate-card";
import { type Entry, workTime } from "./run-model";
import { taskDef } from "./tasks";
import type { TaskDraft } from "./tasks/types";

// ---------- atoms: the step log and the progress line ----------

/** How long since `at`, ticking every second while `on`. */
export function useElapsed(at: number | undefined, on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on]);
  return workTime(Math.max(0, now - (at ?? now)));
}

/** The small spinning ring of the step running now. */
export const SPIN =
  "size-3.5 shrink-0 animate-spin rounded-full border-[1.5px] border-border border-t-foreground [animation-duration:700ms] motion-reduce:animate-none";
/** A step's row; `center` when a Details chip or a fix button sits on it. */
export const STEP_ROW = "flex min-h-7 items-start gap-2 py-1";
const STEP_ROW_CENTER = "flex min-h-7 items-center gap-2 py-0.5";

/** The rows of a step log: muted, one per step, the running one in full ink. */
export function StepList({ rows, label, center = false }: { rows: React.ReactNode[]; label?: string; center?: boolean }) {
  return (
    <ol aria-label={label} className="flex flex-col text-sm text-subtle-foreground tabular-nums">
      {rows.map((r, i) => (
        <li key={i} className={center ? STEP_ROW_CENTER : STEP_ROW}>
          {r}
        </li>
      ))}
    </ol>
  );
}

/** Picks up what Stop paused, at no new charge. */
function ContinueButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="xs" onClick={onClick}>
      <PlayIcon data-icon="inline-start" />
      Continue
    </Button>
  );
}

/** The muted header over a running log: "Working for 4s", or "Stopped" with Continue. */
export function LiveHeader({ children, onResume }: { children: React.ReactNode; onResume?: () => void }) {
  return (
    <div className="flex min-h-7 items-center gap-2 text-sm text-subtle-foreground tabular-nums">
      {children}
      {onResume && <ContinueButton onClick={onResume} />}
    </div>
  );
}

/** A finished log folded to one muted line ("Worked for 14s ›") with a hairline under it; a click opens the steps.
 *  `action`: the line is a result worth seeing (a send that went out): ink, a green check, and its link beside it. */
export function FoldedLog({ label, action, children }: { label: string; action?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1 border-b border-border/70 pb-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          variant="ghost"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "-mx-1.5 h-auto min-w-0 gap-1 self-start rounded-md px-1.5 py-1 text-sm font-normal text-subtle-foreground tabular-nums hover:bg-foreground/5 hover:text-foreground dark:hover:bg-foreground/5",
            action && "font-medium text-foreground"
          )}
        >
          {action && <CircleCheckIcon aria-hidden className="mr-0.5 size-4 shrink-0 text-success" />}
          <span className="truncate">{label}</span>
          <ChevronRightIcon aria-hidden className={cn("size-3.5 shrink-0 text-subtle-foreground transition-transform duration-150 motion-reduce:transition-none", open && "rotate-90")} />
        </Button>
        {action}
      </div>
      {open && <div className="animate-in fade-in duration-200 motion-reduce:animate-none">{children}</div>}
    </div>
  );
}

/** A finished step: the check and its words. */
export const Done = ({ children }: { children: React.ReactNode }) => (
  <>
    <CheckIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={2.25} />
    <span className="sr-only">Done: </span>
    {children}
  </>
);

/** The step running now: the ring (still once stopped) and its shimmering words. */
export const Running = ({ children, working }: { children: React.ReactNode; working: boolean }) => (
  <>
    <span aria-hidden className={cn(SPIN, !working && "animate-none border-t-border")} />
    <span className="text-foreground">
      <span className={cn(working && "shimmer motion-reduce:shimmer-none")}>{children}</span>
    </span>
  </>
);

/** "Details ›" on a finished step: opens its result in the modal. A quiet text link in the row's grey, no frame
 *  (designer 2026-12-07: a framed chip on every row made the log heavy). */
export function DetailsChip({ label = "Details", onClick }: { label?: string; icon?: typeof EyeIcon; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-my-0.5 h-6 gap-0.5 rounded-md px-1.5 text-sm font-normal text-subtle-foreground hover:bg-foreground/5 hover:text-foreground dark:hover:bg-foreground/5"
      onClick={onClick}
    >
      {label}
      <ChevronRightIcon data-icon="inline-end" className="size-3.5" />
    </Button>
  );
}

/**
 * The work going out, as one quiet line ("Sending · 20 of 50 · ~18 min") in the work line's grey and a short thin bar
 * after it; why it takes time on hover. The bar's length is the exact count (DESIGN.md §2 "Metrics"). `onResume`: it was
 * stopped; Continue stands beside it (2026-12-16: a stopped send had no way back).
 */
export function ProgressLine({
  verb,
  done,
  total,
  eta,
  hint,
  label,
  onResume,
}: {
  verb: string;
  done: number;
  total: number;
  eta?: string;
  hint: string;
  /** The bar's name, read out ("Emails sent"). */
  label: string;
  onResume?: () => void;
}) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const line = (
    <Hint label={hint}>
      <div role="status" aria-live="polite" tabIndex={0} className="flex min-h-7 w-fit items-center gap-3 rounded-sm text-sm text-subtle-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className={cn(verb !== "Paused" && "shimmer motion-reduce:shimmer-none")}>
          {verb} · {done.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
          {eta && ` · ${eta}`}
        </span>
        <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-1 w-24 overflow-hidden rounded-full bg-muted">
          <div className="size-full rounded-full bg-primary transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateX(${pct - 100}%)` }} />
        </div>
      </div>
    </Hint>
  );
  if (!onResume) return line;
  return (
    <div className="flex items-center gap-3">
      {line}
      <ContinueButton onClick={onResume} />
    </div>
  );
}

// ---------- the task cards (social, inbox, leads): fed by each type's TaskDef ----------

type T<K extends Entry["t"]> = Extract<Entry, { t: K }>;
/** Opens a view of the task in the result modal; `entry` is the card it came from (its draft as it was then). */
export const openTaskView = (view: string, entry: number) => openAgentDetail(`task:${view}:${entry}`);

/** Reading the ask before the Plan: live, "Working for 2s" and a row per step; done, one folded line. */
export function TaskThink({ e, onResume }: { e: T<"tthink">; onResume: () => void }) {
  const live = !e.doneAt && !e.stopped;
  const elapsed = useElapsed(e.at, live);
  const rows = e.steps.slice(0, live || e.stopped ? e.step + 1 : e.step).map((x, i) =>
    (live || e.stopped) && i === e.step ? (
      <Running key={x} working={live}>
        {x}
      </Running>
    ) : (
      <Done key={x}>
        <span>{x}</span>
      </Done>
    )
  );
  if (live || e.stopped)
    return (
      <div className="flex flex-col gap-1" aria-live="off">
        <LiveHeader onResume={e.stopped ? onResume : undefined}>{e.stopped ? "Stopped" : `Working for ${elapsed}`}</LiveHeader>
        <StepList rows={rows} />
      </div>
    );
  return (
    <FoldedLog label={`Worked for ${workTime((e.doneAt ?? 0) - (e.at ?? 0))}`}>
      <StepList rows={[...rows, <Done key="r">{<span>{e.result}</span>}</Done>]} />
    </FoldedLog>
  );
}

/** The Plan: the type's rows, one button (Start). Changes are typed. Decided, it folds to its box, which opens in place
 *  to the rows as they were. */
export function TaskPlanCard({ e, open, onStart }: { e: T<"tplan">; open: boolean; onStart: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const def = taskDef(e.snap.kind);
  const balance = useCreditBalance();
  const cost = def.cost?.(e.snap) ?? 0;
  const short = def.canStart(e.snap) && cost > balance;
  const rows = (
    <Details
      rows={def.planRows(e.snap).map((r) => [
        r.k,
        r.open ? (
          <span key={r.k} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {r.v}
            <Button variant="outline" size="sm" className={CHIP_LINK} onClick={() => openTaskView(r.open!, e.id)}>
              <ListIcon data-icon="inline-start" />
              See list
            </Button>
          </span>
        ) : (
          r.v
        ),
      ])}
    />
  );
  if (e.outcome)
    return (
      <DecidedBox icon={MapIcon} title="Plan" meta={def.planMeta(e.snap)} expanded={expanded} onClick={() => setExpanded((v) => !v)}>
        {rows}
      </DecidedBox>
    );
  if (!open) return null;
  return (
    <OkCard
      label="Plan"
      title="Plan"
      actions={
        <OffHint off={!def.canStart(e.snap)} why={def.blocked.start}>
          <Button size="sm" disabled={!def.canStart(e.snap) || short} onClick={onStart}>
            Start
          </Button>
        </OffHint>
      }
      notes={short && <ShortOfCredits cost={cost} balance={balance} />}
    >
      {rows}
    </OkCard>
  );
}

/** The steps after Start, one row each; a finished step keeps its Details, a step that found something keeps its fix. */
export function TaskSteps({
  e,
  d,
  onResume,
  update,
}: {
  e: T<"tsteps">;
  d: TaskDraft;
  onResume: () => void;
  update: (f: (d: TaskDraft) => TaskDraft) => void;
}) {
  const def = taskDef(d.kind);
  const live = !e.doneAt && !e.stopped;
  const elapsed = useElapsed(e.at, live);
  const steps = def.steps(d, { live: !e.snap, update });
  const rows: React.ReactNode[] = [];
  steps.forEach((x, i) => {
    if (i < e.step) {
      rows.push(
        <Done key={`d${i}`}>
          <span>{x.done}</span>
          {x.open && <DetailsChip onClick={() => openTaskView(x.open!, e.id)} />}
        </Done>
      );
      for (const w of x.warns ?? [])
        rows.push(
          <>
            <CircleAlertIcon aria-hidden className="size-3.5 shrink-0 text-warning-soft-foreground" />
            <span className="text-warning-soft-foreground">{w.text}</span>
            {w.fix}
          </>
        );
    } else if (i === e.step && (live || e.stopped))
      rows.push(
        <Running key={`r${i}`} working={live}>
          {x.run}
        </Running>
      );
  });
  // Done, and nothing in it waits on the user (no warning with a fix): fold to one line, as the email work log does
  // ("Worked for 2s ›"; designer 2026-12-07: the finished steps took the chat's room). The Review under it has Preview.
  const warned = steps.slice(0, e.step).some((x) => x.warns?.length);
  if (e.doneAt && !live && !e.stopped && !warned)
    return (
      <FoldedLog label={`Worked for ${workTime(e.doneAt - (e.at ?? e.doneAt))}`}>
        <StepList label="Steps" rows={rows} center />
      </FoldedLog>
    );
  return (
    <div className="flex flex-col gap-1" aria-live="off">
      {(live || e.stopped) && <LiveHeader onResume={e.stopped ? onResume : undefined}>{e.stopped ? "Stopped" : `Working for ${elapsed}`}</LiveHeader>}
      <StepList label="Steps" rows={rows} center />
    </div>
  );
}

/** The Review, the only gate: how much goes out and when, the one button, and Preview (the modal, where items can be
 *  left out or edited). Decided, it folds to its box, which opens the preview as it went. */
export function TaskReviewCard({ e, exec, d, open, onGo }: { e: T<"treview">; /** What came of it, once sent. */ exec?: T<"texec">; d: TaskDraft; open: boolean; onGo: () => void }) {
  const def = taskDef(d.kind);
  const done = exec ? exec.items.filter((x) => exec.states[x.id] === "done").length : 0;
  if (e.outcome === "changed") return <DecidedBox icon={FileTextIcon} title={def.sentTitle} meta="earlier version" muted />;
  if (e.outcome === "sent")
    return <DecidedBox icon={def.sentIcon} title={def.sentTitle} meta={def.sentMeta(d, done, exec?.items.length ?? 0)} label="Open preview" onClick={() => openTaskView("preview", e.id)} />;
  if (!open) return null;
  return (
    <OkCard
      label="Review"
      title="Review"
      meta={def.reviewMeta(d)}
      actions={
        <>
          <OffHint off={!def.canGo(d)} why={def.blocked.go}>
            <Button size="sm" disabled={!def.canGo(d)} onClick={onGo}>
              {def.goLabel(d)}
            </Button>
          </OffHint>
          <Button size="sm" variant="outline" onClick={() => openTaskView("preview", e.id)}>
            {def.previewLabel ?? "Preview"}
          </Button>
          {def.ReviewExtra && <def.ReviewExtra d={d} />}
        </>
      }
    />
  );
}

/** A disabled button says why on hover and Tab: the span takes the pointer and focus the disabled button can't (PATTERNS 9.12). */
function OffHint({ off, why, children }: { off: boolean; why: string; children: React.ReactNode }) {
  if (!off) return children;
  return (
    <Hint label={why}>
      <span tabIndex={0} className="inline-flex rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        {children}
      </span>
    </Hint>
  );
}

/** After the click: one quiet progress line while the items go out; then a row per failed item with Retry, and the
 *  result line with Results. A scheduled task has one "Scheduled" line. */
export function TaskProgress({ e, stopped, onRetry, onResume }: { e: T<"texec">; stopped: boolean; onRetry: (item: string) => void; onResume: () => void }) {
  const def = taskDef(e.snap.kind);
  const total = e.items.length;
  const ok = e.items.filter((x) => e.states[x.id] === "done").length;
  const failed = e.items.filter((x) => e.states[x.id] === "failed");
  const settled = ok + failed.length;
  const results = <DetailsChip label={e.when ? "Details" : "Results"} icon={EyeIcon} onClick={() => openTaskView("results", e.id)} />;
  // Stopped in the middle of a retry too: paused, with Continue.
  if (!e.when && settled < total && (stopped || !e.retrying.length))
    return (
      <ProgressLine
        verb={stopped ? "Paused" : def.execVerb}
        done={settled}
        total={total}
        hint={def.execHint}
        label={def.execVerb}
        onResume={stopped ? onResume : undefined}
      />
    );
  const rows: React.ReactNode[] = [];
  if (e.when)
    rows.push(
      <Done key="w">
        <span>{e.when}</span>
        {results}
      </Done>
    );
  else {
    for (const x of failed)
      rows.push(
        <>
          <XIcon aria-hidden className="size-3.5 shrink-0 text-destructive-soft-foreground" strokeWidth={2.25} />
          <span>
            <span className="text-destructive-soft-foreground">{x.name} didn&apos;t go through</span> · {def.failWhy(x)}
          </span>
          <Button variant="outline" size="xs" className="-my-0.5 text-foreground" onClick={() => onRetry(x.id)}>
            <RotateCwIcon data-icon="inline-start" />
            Retry
          </Button>
        </>
      );
    for (const id of e.retrying)
      rows.push(
        <Running key={id} working>
          Retrying {e.items.find((x) => x.id === id)?.name}
        </Running>
      );
    rows.push(
      <Done key="r">
        <span>{def.result(ok, total, e.snap)}</span>
        {results}
      </Done>
    );
  }
  return (
    <div aria-live="polite">
      <StepList label="Progress" rows={rows} center />
    </div>
  );
}
