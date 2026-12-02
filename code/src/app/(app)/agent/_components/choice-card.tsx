"use client";

import { useEffect } from "react";
import { CornerDownRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// What the agent asks the user, Grok style (boss feedback 2026-12-02: the chat showed too much): the question is the last
// sentence of the agent's words, its options are light ↳ rows right under them (ChoiceRows), and the composer takes any
// other answer. The cards that still need the user's word on something they wrote or proposed (the reply draft, the
// Quy Nhon offer, the bounces, the mailbox, a Leads unlock or clean-up) keep the flat ActionCard.

export type ChoiceOption = {
  value: string;
  title: string;
  /** The short consequence after the title, muted, on the same line ("176 credits", "free"). */
  hint?: React.ReactNode;
  recommended?: boolean;
  /** Set when the option can't be picked now: the line under it that says why and what to do (Top up). */
  blocked?: React.ReactNode;
  /** A warning under the option that can still be picked ("After this you'll have 4 credits…"). */
  note?: React.ReactNode;
};

/**
 * A card that needs the user's word on something the agent made or proposed (PATTERNS 9.19 "Thứ bậc"): one flat surface
 * (hairline, no shadow), the heading in 14px medium, the actions bottom right with the main one last. `dashed` marks a
 * draft the agent wrote (the reply).
 */
export function ActionCard({
  title,
  label,
  dashed = false,
  lead,
  footer,
  children,
  className,
}: {
  title: React.ReactNode;
  /** The accessible name, when the title isn't plain text. */
  label?: string;
  dashed?: boolean;
  /** The footer's left side. */
  lead?: React.ReactNode;
  /** The actions, right-aligned; the main one last. */
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      data-tier="action"
      aria-label={label ?? (typeof title === "string" ? title : undefined)}
      className={cn("relative flex flex-col rounded-lg border bg-card", dashed && "border-dashed", className)}
    >
      <div className="flex flex-col gap-3 p-3">
        <h2 className="text-sm font-medium text-pretty tabular-nums">{title}</h2>
        {children}
      </div>
      {(lead || footer) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 pb-3">
          {lead && <div className="flex min-w-0 items-center gap-2 text-sm text-subtle-foreground tabular-nums">{lead}</div>}
          {footer && <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">{footer}</div>}
        </div>
      )}
    </section>
  );
}

/**
 * A section that slides open (Beautiful UI's RecommendationCard drawer, MIT): it grows from 0 to its height, the content
 * fades in. Closed, it can't be tabbed into.
 */
export function CardDrawer({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-300 ease-emphasized motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      )}
    >
      <div className="min-h-0 overflow-hidden" inert={!open}>
        {children}
      </div>
    </div>
  );
}

/** A value set off in the agent's sentence (a count, a date), after Beautiful UI's ValuePill (MIT): neutral, no dot. */
export function ValuePill({ children }: { children: React.ReactNode }) {
  return (
    <span className="mx-0.5 inline-flex items-center rounded-full bg-card px-2 leading-normal font-medium text-foreground tabular-nums ring-1 ring-border">
      {children}
    </span>
  );
}

/**
 * Keys while a question is open (not while typing): 1, 2… pick that option. `onTab`: Tab in the empty composer takes
 * the recommended option (designer 2026-11-30, as the start page's grey example); Tab anywhere else still moves focus.
 */
function useChoiceKeys(onKey: (index: number) => void, onTab?: () => void) {
  useEffect(() => {
    const handler = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (onTab && ev.key === "Tab" && !ev.shiftKey && el instanceof HTMLTextAreaElement && !el.value.trim()) {
        ev.preventDefault();
        onTab();
        return;
      }
      if (el?.closest("input, textarea, [contenteditable=true], [role=dialog]") || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const i = Number(ev.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i <= 8) {
        ev.preventDefault();
        onKey(i);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onKey, onTab]);
}

/** A ↳ row's look, shared with the follow-ups under the agent's latest words (thread-view FollowUps), after Mobbin's
 *  agent (designer 2026-12-02): roomy rows between hairlines (SUGGEST_LIST), a light arrow. The arrow stays on the first
 *  line when the text wraps (the dock). */
export const SUGGEST_ROW =
  "group/row h-auto min-h-11 w-full items-start justify-start gap-3 rounded-none px-2 py-3 text-left text-[15px] font-normal whitespace-normal hover:bg-foreground/[0.03] dark:hover:bg-foreground/5 [&>svg]:mt-0.5 [&>svg]:text-subtle-foreground/70";
/** The list the rows sit in: a hairline above the first and between each. */
export const SUGGEST_LIST = "-mx-2 flex flex-col divide-y divide-border/70 border-t border-border/70";
/** Rows fade up one after another once the words above them have landed. */
export const SUGGEST_RISE = "animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none";

/**
 * The options of the agent's question, right under its words (Grok's follow-up suggestions): a ↳ row each, the title
 * and at most a short muted consequence on one line, the recommended one first with a green "Recommended" badge. A
 * click or its number key answers at once; the composer takes any other answer. A blocked option stays, disabled, with
 * the reason and its way out under it.
 */
export function ChoiceRows({ label, options, onPick }: { label: string; options: ChoiceOption[]; onPick: (o: ChoiceOption) => void }) {
  const sorted = [...options].sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended));
  const recommended = sorted.find((o) => o.recommended && !o.blocked);
  useChoiceKeys(
    (i) => {
      const o = sorted[i];
      if (o && !o.blocked) onPick(o);
    },
    recommended ? () => onPick(recommended) : undefined
  );
  return (
    <ul aria-label={label} className={SUGGEST_LIST}>
      {sorted.map((o, i) => (
        <li key={o.value} className={SUGGEST_RISE} style={{ animationDelay: `${i * 90}ms` }}>
          <Button variant="ghost" className={SUGGEST_ROW} disabled={!!o.blocked} aria-keyshortcuts={String(i + 1)} onClick={() => onPick(o)}>
            <CornerDownRightIcon aria-hidden />
            <span className="min-w-0 flex-1 tabular-nums">
              <span>{o.title}</span>
              {o.hint && <span> · {o.hint}</span>}
              {/* Green, right after the words (designer 2026-12-02): the one to pick stands out from the muted rows. */}
              {o.recommended && !o.blocked && (
                <Badge variant="success" className="ml-2 align-[0.1em]">
                  Recommended
                </Badge>
              )}
            </span>
          </Button>
          {o.blocked && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 pl-8 text-sm text-subtle-foreground tabular-nums">{o.blocked}</div>}
          {o.note && !o.blocked && <p className="pb-1 pl-8 text-sm text-pretty text-warning-soft-foreground tabular-nums">{o.note}</p>}
        </li>
      ))}
    </ul>
  );
}
