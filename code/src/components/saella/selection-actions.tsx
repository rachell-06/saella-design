"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BriefcaseBusinessIcon,
  CheckIcon,
  ChevronRightIcon,
  type LucideIcon,
  ScissorsIcon,
  SmileIcon,
  SpellCheckIcon,
  WandSparklesIcon,
} from "lucide-react";
import { SaellaAvatar } from "@/components/saella/saella-avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { RewriteAction } from "@/lib/mock/rewrite";
import { cn } from "@/lib/utils";

// The small toolbar on selected words of an email, after Beautiful UI's SelectionActions (MIT): Improve and Shorten up
// front, › opens the rest (Friendlier, More formal, Fix grammar), and Ask agent hands the words to the agent. A rewrite
// goes thinking (the words marked and pulsing, "Making it more formal…") → streaming → Replace / Keep original, or
// "Nothing to change here" when no rule applies. This file holds the pill and the steps; where it sits and how the
// words are marked and swapped belong to the host: the agent's Emails panel (agent/_components/selection-actions.tsx,
// plain text) and the template Letter editor (templates/_components/editor/letter-selection.tsx, TipTap).

export type RewriteAct = { id: RewriteAction; label: string; busy: string; icon: LucideIcon };
export const REWRITE_PRIMARY: RewriteAct[] = [
  { id: "improve", label: "Improve", busy: "Improving", icon: WandSparklesIcon },
  { id: "shorten", label: "Shorten", busy: "Shortening", icon: ScissorsIcon },
];
export const REWRITE_MORE: RewriteAct[] = [
  { id: "friendlier", label: "Friendlier", busy: "Making it friendlier", icon: SmileIcon },
  { id: "formal", label: "More formal", busy: "Making it more formal", icon: BriefcaseBusinessIcon },
  { id: "grammar", label: "Fix grammar", busy: "Checking grammar", icon: SpellCheckIcon },
];

export type SelectionMode = "idle" | "thinking" | "streaming" | "result" | "same";

export const SELECTION_EASE = "cubic-bezier(0.23,1,0.32,1)";
const THINK_MS = 650;
export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The marked words while a rewrite runs (the host puts it on the selection, then on the rewrite). */
export const SELECTION_MARK = "box-decoration-clone rounded-[3px] bg-peach text-foreground";

/**
 * The steps of one rewrite. `start(act, changes)`: thinking for a beat, then streaming when the rewrite differs
 * (`changes`) or "same" when it doesn't; the host calls `streamed()` once the stream has shown everything.
 */
export function useSelectionRewrite() {
  const [mode, setMode] = useState<SelectionMode>("idle");
  const [act, setAct] = useState<RewriteAct>(REWRITE_PRIMARY[0]);
  const [at, setAt] = useState(0);
  const changes = useRef(false);

  const start = useCallback((a: RewriteAct, differs: boolean) => {
    changes.current = differs;
    setAct(a);
    setMode("thinking");
  }, []);
  useEffect(() => {
    if (mode !== "thinking") return;
    const id = window.setTimeout(
      () => {
        if (!changes.current) return setMode("same");
        setAt(Date.now());
        setMode("streaming");
      },
      prefersReducedMotion() ? 0 : THINK_MS
    );
    return () => window.clearTimeout(id);
  }, [mode]);
  const streamed = useCallback(() => setMode("result"), []);
  const reset = useCallback(() => setMode("idle"), []);
  return { mode, act, at, start, streamed, reset };
}

/**
 * The pill: a 36px bar around 28px controls at a 4px inset (Beautiful UI). Mouse-down on it keeps the selection.
 * `selectionKey` changes with each new selection, which folds › back. Between steps the bar eases from its last width
 * to the new one (Beautiful UI's WAAPI width morph).
 */
export function SelectionActionsBar({
  mode,
  act,
  selectionKey,
  onRun,
  onAsk,
  onReplace,
  onKeep,
  barRef,
  className,
}: {
  mode: SelectionMode;
  act: RewriteAct;
  selectionKey?: string;
  onRun: (a: RewriteAct) => void;
  onAsk: () => void;
  onReplace: () => void;
  /** Keep original, and OK after "Nothing to change here". */
  onKeep: () => void;
  barRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
}) {
  const own = useRef<HTMLDivElement>(null);
  const ref = barRef ?? own;
  const [more, setMore] = useState(false);
  const [seen, setSeen] = useState(selectionKey);
  if (seen !== selectionKey) {
    setSeen(selectionKey);
    setMore(false);
  }

  const lastWidth = useRef(0);
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const next = bar.offsetWidth;
    const prev = lastWidth.current;
    lastWidth.current = next;
    if (prev && Math.abs(prev - next) > 1 && !prefersReducedMotion())
      bar.animate([{ width: `${prev}px` }, { width: `${next}px` }], { duration: 320, easing: SELECTION_EASE });
  }, [mode, ref]);

  const busy = mode === "thinking" || mode === "streaming";
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Edit the selected words"
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        "flex h-9 w-fit items-center gap-0.5 overflow-hidden rounded-full border bg-popover p-1 whitespace-nowrap text-popover-foreground shadow-card animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none",
        className
      )}
    >
      {mode === "idle" && (
        <>
          {/* › swaps the front actions for the rest instead of adding them, so the bar keeps about its width and never
              spills past a narrow editor column. */}
          <div
            className="flex items-center gap-0.5 overflow-hidden transition-[max-width,opacity] duration-300 motion-reduce:transition-none"
            style={{ maxWidth: more ? 0 : 360, opacity: more ? 0 : 1, transitionTimingFunction: SELECTION_EASE }}
            inert={more}
          >
            {REWRITE_PRIMARY.map((a) => (
              <BarButton key={a.id} act={a} onClick={() => onRun(a)} />
            ))}
          </div>
          <div
            className="flex items-center gap-0.5 overflow-hidden transition-[max-width,opacity] duration-300 motion-reduce:transition-none"
            style={{ maxWidth: more ? 360 : 0, opacity: more ? 1 : 0, transitionTimingFunction: SELECTION_EASE }}
            inert={!more}
          >
            {REWRITE_MORE.map((a) => (
              <BarButton key={a.id} act={a} onClick={() => onRun(a)} />
            ))}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full text-muted-foreground"
            aria-label={more ? "Fewer actions" : "More actions"}
            aria-expanded={more}
            onClick={() => setMore((v) => !v)}
          >
            <ChevronRightIcon className={cn("transition-transform duration-300 motion-reduce:transition-none", more && "rotate-180")} />
          </Button>
          <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          <Button variant="ghost" size="sm" className="rounded-full px-2.5 font-normal" onClick={onAsk}>
            <SaellaAvatar variant="nav" size={18} className="-my-px" />
            Ask agent
          </Button>
        </>
      )}
      {busy && (
        <span role="status" className="inline-flex h-7 items-center gap-1.5 px-2.5 text-sm text-muted-foreground">
          <Spinner aria-hidden role={undefined} aria-label={undefined} className="size-3.5 motion-reduce:animate-none" />
          {act.busy}…
        </span>
      )}
      {mode === "result" && (
        <>
          <Button size="sm" className="rounded-full" onClick={onReplace} autoFocus>
            <CheckIcon />
            Replace
          </Button>
          <Button variant="ghost" size="sm" className="rounded-full font-normal" onClick={onKeep}>
            Keep original
          </Button>
        </>
      )}
      {mode === "same" && (
        <>
          <span role="status" className="inline-flex h-7 items-center gap-1.5 pr-1 pl-2.5 text-sm text-muted-foreground">
            <CheckIcon className="size-3.5" aria-hidden />
            Nothing to change here
          </span>
          <Button variant="ghost" size="sm" className="rounded-full font-normal" onClick={onKeep} autoFocus>
            OK
          </Button>
        </>
      )}
    </div>
  );
}

function BarButton({ act, onClick }: { act: RewriteAct; onClick: () => void }) {
  const Icon = act.icon;
  return (
    <Button variant="ghost" size="sm" className="shrink-0 rounded-full px-2.5 font-normal" onClick={onClick}>
      <Icon aria-hidden />
      {act.label}
    </Button>
  );
}
