"use client";

import { useEffect } from "react";
import { PlayIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// What the agent asks the user, Grok style (boss feedback 2026-12-02: the chat showed too much): the question is the last
// sentence of the agent's words, its options are light ↳ rows right under them (ChoiceRows), and the composer takes any
// other answer. The cards that still need the user's word on something they wrote or proposed (the reply draft, the
// mailbox, a Leads unlock or clean-up) keep the flat ActionCard.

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

/** Rows fade up one after another once the words above them have landed. */
export const SUGGEST_RISE = "animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none";

// Bubbles, Grok style (boss feedback 2026-12-02: who said what must read at a glance; PATTERNS 9.19 "Bong bóng"). One
// radius for both speakers, 20px (outside the DS scale, like the composer's pill), 12px × 16px padding, 16px text.
/** The agent's words as one left-aligned light-grey bubble (a plain element: one paragraph, e.g. a page answer's lead). */
export const AGENT_BUBBLE = "w-fit max-w-[85%] rounded-[1.25rem] bg-muted px-4 py-3 text-[15px] leading-[1.6] wrap-break-word";
/**
 * One agent turn in one bubble (Grok Bot, designer 2026-12-02: "one area"): its paragraphs 12px apart, then what belongs
 * to it as sections (BUBBLE_SECTION: a Plan, the review, a reply draft, the ↳ options). Grows to 90% of the column when it
 * holds a section (`data-wide`). Relative: the hover actions sit at its right.
 */
export const AGENT_MSG = `${AGENT_BUBBLE} relative flex flex-col gap-3 has-[[data-wide]]:w-full has-[[data-wide]]:max-w-[90%]`;
/** A part of the bubble under its words (a card to OK, a reply draft): no frame or rule of its own, 12px between its
 *  title, rows and buttons (designer 2026-12-02: the buttons already say a decision is needed). */
export const BUBBLE_SECTION = "flex flex-col gap-3 pt-1";
/**
 * A system row (Grok's "Message from …"): small, muted, centred across the column. The agent's work line, a decision
 * once made ("Plan approved"), the time of an update ("Tue 5:00 PM").
 */
export function SystemRow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-7 w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-xs text-subtle-foreground tabular-nums", className)}>
      {children}
    </div>
  );
}
/** The user's words: solid ink, white text; dark mode a mid grey (muted lifted 15% toward the text, ~10:1). */
export const USER_BUBBLE =
  "max-w-[85%] *:data-[slot=bubble-content]:rounded-[1.25rem] *:data-[slot=bubble-content]:bg-foreground *:data-[slot=bubble-content]:px-4 *:data-[slot=bubble-content]:py-3 *:data-[slot=bubble-content]:text-background dark:*:data-[slot=bubble-content]:bg-[color-mix(in_oklch,var(--muted),var(--foreground)_15%)] dark:*:data-[slot=bubble-content]:text-foreground";

/**
 * Quick replies, pills with a hairline, white, muted words; on hover a light grey fill, the words in full ink and a
 * small brand ▶ at the left. Left-aligned under the agent's words, as Claude lists them (designer 2026-12-07; was on the
 * right, Grok's, 2026-12-02); the one the agent would pick carries a "Recommended" tag (RecommendedTag).
 */
export const PILL_LIST = "flex flex-col items-start gap-2";
export const PILL_ITEM = "group/pill flex max-w-[85%] items-center gap-2";
export const PILL =
  "h-auto min-h-10 min-w-0 shrink rounded-full border-border bg-background px-4 py-2 text-left text-[15px] font-normal whitespace-normal text-muted-foreground shadow-none hover:bg-muted hover:text-foreground aria-[current=true]:bg-muted aria-[current=true]:text-foreground dark:bg-transparent dark:hover:bg-muted";
/** The ▶ at a pill's left: shown on hover (`on`: always, for a pill that is already the answer, e.g. a lone "Yes"). */
/** "Recommended" on the option the agent would pick, as Claude marks it: at the pill's right end, centred on its height
 *  even when the words wrap (designer 2026-12-07). A sibling of the words inside the pill, not part of them. */
export function RecommendedTag() {
  return (
    <Badge variant="brand" className="ml-auto shrink-0 font-medium">
      Recommended
    </Badge>
  );
}

export function PillCue({ on = false }: { on?: boolean }) {
  return (
    <PlayIcon
      aria-hidden
      className={cn("size-3 shrink-0 fill-primary text-primary opacity-0 transition-opacity group-hover/pill:opacity-100 motion-reduce:transition-none", on && "opacity-100")}
    />
  );
}

/**
 * The options of the agent's question as quick-reply pills (PILL, left-aligned under the turn): the title and at most a
 * short muted consequence; the recommended one first, with its "Recommended" tag. A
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
    <ul aria-label={label} className={PILL_LIST}>
      {sorted.map((o, i) => {
        const rec = !!o.recommended && !o.blocked;
        return (
          <li key={o.value} className={cn("flex max-w-[85%] flex-col items-start gap-1", SUGGEST_RISE)} style={{ animationDelay: `${i * 90}ms` }}>
            <span className={cn(PILL_ITEM, "max-w-full")}>
              <PillCue />
              <Button
                variant="outline"
                className={PILL}
                disabled={!!o.blocked}
                aria-keyshortcuts={String(i + 1)}
                onClick={() => onPick(o)}
              >
                <span className="min-w-0 tabular-nums">
                  {o.title}
                  {o.hint && <span className="text-subtle-foreground"> · {o.hint}</span>}
                </span>
                {rec && <RecommendedTag />}
              </Button>
            </span>
            {o.blocked && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-subtle-foreground tabular-nums">{o.blocked}</div>}
            {o.note && !o.blocked && <p className="max-w-[85%] text-sm text-pretty text-warning-soft-foreground tabular-nums">{o.note}</p>}
          </li>
        );
      })}
    </ul>
  );
}
