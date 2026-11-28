"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BuildingIcon,
  CheckIcon,
  ChevronDownIcon,
  CoinsIcon,
  DatabaseIcon,
  InboxIcon,
  LockOpenIcon,
  type LucideIcon,
  MailCheckIcon,
  MailIcon,
  PenLineIcon,
  PlayIcon,
  RotateCcwIcon,
  ScrollTextIcon,
  SearchIcon,
  SendIcon,
  Settings2Icon,
  SquareIcon,
  UnplugIcon,
} from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { type Entry, type RunState, WORK_VERB, type WorkKey, liveLabel, workPhases, workTime, workTools } from "./run-model";

// The agent's work in the thread: the live loader, the folded work log and the tools it used.

/** The wave across the 3×3 grid: each cell lights up 90ms after its neighbour, a chevron front driving right. */
const WAVE = Array.from({ length: 9 }, (_, i) => ((i % 3) + Math.abs(Math.floor(i / 3) - 1)) * 90);

/**
 * The live "working" mark, after Beautiful UI's LoadingState "Dots" (MIT): a 3×3 grid of dots with a light wave
 * running through it, in the colour of the text beside it. Calmer than a spinner, and it reads as work, not waiting.
 * Reduced motion: the grid stays still at half strength (the elapsed time beside it still ticks).
 */
export function PixelLoader({ className }: { className?: string }) {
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
const WORK_ICON: Record<WorkKey, LucideIcon> = { find: SearchIcon, unlock: LockOpenIcon, write: PenLineIcon, setup: Settings2Icon, send: SendIcon, retry: RotateCcwIcon };

/** The Saella sources and settings a piece of work drew on (run-model workTools), each with its icon. */
const TOOL_ICON: Record<string, LucideIcon> = {
  "Company registry": DatabaseIcon,
  "Email check": MailCheckIcon,
  "Email unlock": LockOpenIcon,
  Credits: CoinsIcon,
  "Company settings": BuildingIcon,
  "Agent instructions": ScrollTextIcon,
  Campaigns: MailIcon,
  "Sending settings": Settings2Icon,
  "Sender mailbox": InboxIcon,
};

/** Rows land one after another: 90ms apart, the first few only, so a long log doesn't trickle. */
const stagger = (i: number) => ({ animationDelay: `${Math.min(i, 4) * 90}ms` });
const ROW = "flex min-h-7 items-start gap-2 py-1 animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none";

/** How long the log stays open after the work is done, so the result line is seen landing before it folds away. */
const SETTLE_MS = 1200;

/**
 * The agent's work, folded into one quiet line, after Beautiful UI's Thinking "Steps" (MIT). While it runs: the dot
 * loader, "Working" in a shimmer and the seconds, the log open, its notes landing one by one behind a thin timeline
 * that grows with them, the one running now with a small spinning ring. Once done the loader becomes the work's icon,
 * the label settles to "Searched for 7s", and the log folds closed after a beat; the user can reopen it. Stop and
 * Continue stay at the right of the line. Inside, once done: the tools it used, as compact chips.
 */
export function WorkLog({ e, s, onStop, onResume }: { e: Extract<Entry, { t: "work" }>; s: RunState; onStop: () => void; onResume: () => void }) {
  const live = !e.result && s.work === e.key;
  if (!e.result && !live) return null;
  return <WorkFold e={e} s={s} live={live} onStop={onStop} onResume={onResume} />;
}

function WorkFold({
  e,
  s,
  live,
  onStop,
  onResume,
}: {
  e: Extract<Entry, { t: "work" }>;
  s: RunState;
  live: boolean;
  onStop: () => void;
  onResume: () => void;
}) {
  // Open while it runs and for a beat after, then closed, unless the user opened or closed it themselves.
  const [manual, setManual] = useState<boolean | null>(null);
  const [settling, setSettling] = useState(false);
  const [wasLive, setWasLive] = useState(live);
  if (wasLive !== live) {
    setWasLive(live);
    if (!live) setSettling(true);
  }
  useEffect(() => {
    if (!settling) return;
    const id = window.setTimeout(() => setSettling(false), SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [settling]);
  const open = manual ?? (live || settling);
  // Reopening replays the rows' entrance; the first open counts too.
  const [opens, setOpens] = useState(0);

  const { phases, at } = workPhases(s, e.key);
  const tools = workTools(s, e.key);
  const done = live ? phases.slice(0, at) : phases;
  const count = live && e.key !== "write" ? liveLabel(s).count : undefined;
  const working = live && !s.stopped && !s.halt;
  const elapsed = useElapsed(e.at, working);
  const Icon = WORK_ICON[e.key];

  // The timeline grows to the rows' height with a soft ease, instead of jumping with each new row.
  const traceRef = useRef<HTMLDivElement>(null);
  const [lineH, setLineH] = useState(0);
  useLayoutEffect(() => {
    const el = traceRef.current;
    if (!el) return;
    const sync = () => setLineH(el.offsetHeight);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const rows: React.ReactNode[] = done.map((p) => (
    <>
      <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={2.25} />
      <span className="text-muted-foreground">{p}</span>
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
          {count && <span className="text-muted-foreground"> · {count}</span>}
        </span>
      </>
    );
  // Paused on an error (mailbox demo): the row says what broke and where, in the error tone.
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
        <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={2.25} />
        <span className="sr-only">Done: </span>
        <span>{e.result}</span>
      </>
    );

  return (
    <Collapsible
      open={open}
      onOpenChange={(o) => {
        setManual(o);
        if (o) setOpens((k) => k + 1);
      }}
      className="flex flex-col"
    >
      <div className="flex min-h-8 items-center gap-2" aria-live="off">
        <Hint label={open ? "Collapse" : "Expand"}>
          <CollapsibleTrigger className="group/fold -mx-1.5 flex w-fit items-center gap-2 rounded-md px-1.5 py-1 text-sm text-muted-foreground transition-colors duration-150 ease-standard outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring tabular-nums motion-reduce:transition-none">
            {working ? <PixelLoader className="text-foreground" /> : <Icon aria-hidden className="size-4 shrink-0" />}
            {working ? (
              <span className="flex items-baseline gap-1.5">
                {/* The shimmer says it's alive, the seconds say for how long. */}
                <span className="shimmer font-medium text-foreground motion-reduce:shimmer-none">Working</span>
                {elapsed !== undefined && <span>{workTime(elapsed)}</span>}
              </span>
            ) : (
              <span key={live ? "stopped" : "done"} className="animate-in fade-in duration-300 motion-reduce:animate-none">
                {live ? (s.halt ? "Paused" : "Stopped") : `${WORK_VERB[e.key]} for ${workTime((e.doneAt ?? e.at ?? 0) - (e.at ?? 0))}`}
              </span>
            )}
            <ChevronDownIcon
              aria-hidden
              className="size-3.5 shrink-0 transition-transform duration-300 ease-emphasized group-aria-expanded/fold:rotate-180 motion-reduce:transition-none"
            />
          </CollapsibleTrigger>
        </Hint>
        {/* The unlock is one purchase, all or nothing: no Stop. */}
        {live && !s.stopped && !s.halt && e.key !== "unlock" && (
          <Button variant="ghost" size="sm" className="ml-auto text-muted-foreground" onClick={onStop}>
            <SquareIcon data-icon="inline-start" />
            Stop
          </Button>
        )}
        {live && s.stopped && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={onResume}>
            <PlayIcon data-icon="inline-start" />
            Continue
          </Button>
        )}
      </div>
      <CollapsibleContent className="min-w-0 overflow-hidden duration-300 ease-emphasized [--radix-accordion-content-height:var(--radix-collapsible-content-height)] data-open:animate-accordion-down data-closed:animate-accordion-up motion-reduce:animate-none">
        <div className="relative ml-2 pl-4">
          {/* The timeline, under the header's glyph. */}
          <span
            aria-hidden
            className="absolute top-0 left-0 w-px bg-border transition-[height] duration-500 ease-emphasized motion-reduce:transition-none"
            style={{ height: Math.max(0, lineH - 6) }}
          />
          <div ref={traceRef} key={opens} className="flex flex-col py-0.5 text-sm tabular-nums">
            {rows.map((r, i) => (
              <p key={i === rows.length - 1 && e.result ? "result" : i} className={ROW} style={stagger(i)}>
                {r}
              </p>
            ))}
            {/* What it drew on, only once done, so the live log stays about the work. */}
            {e.result && tools.length > 0 && <ToolChips tools={tools} />}
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * The Saella sources and settings a piece of work used, after Beautiful UI's ToolChips (MIT): compact neutral chips,
 * each with its icon, popping in one after another. Not the notes again: what they came from.
 */
function ToolChips({ tools }: { tools: string[] }) {
  return (
    <div className="mt-1 mb-1 flex flex-wrap items-center gap-1.5 pl-6">
      <span className="sr-only">Used: </span>
      {tools.map((t, i) => {
        const Icon = TOOL_ICON[t];
        return (
          <span
            key={t}
            className="inline-flex h-6 items-center gap-1 rounded-md bg-card px-1.5 text-xs text-muted-foreground ring-1 ring-border animate-in fade-in zoom-in-95 fill-mode-backwards duration-200 ease-emphasized motion-reduce:animate-none"
            style={{ animationDelay: `${120 + i * 80}ms` }}
          >
            {Icon && <Icon aria-hidden className="size-3.5 shrink-0" />}
            {t}
          </span>
        );
      })}
    </div>
  );
}
