"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

// The cards that need the user's word, after Beautiful UI's ApprovalCard and RecommendationCard (MIT): the question
// (or the proposal) is the heading, the options are compact rows under one highlight that glides with the pointer,
// "Something else…" is a row you type into, and the footer is a step count on the left with the actions on the right,
// the main one last and the only orange thing. Saella keeps its own rules on top: Recommended + one "Why:" line (no
// confidence meter, PATTERNS 9.7), keys 1/2/3 + Enter, × to answer in the chat instead, flat cards (no shadow).

export type ChoiceOption = {
  value: string;
  title: string;
  detail: React.ReactNode;
  recommended?: boolean;
  /** The recommended option's reason, one line in the agent's voice from real facts (not a confidence meter: PATTERNS
   *  9.7 allows no invented scores). Shown after "Why:", hidden while the option is blocked. */
  why?: React.ReactNode;
  /** Set when the option can't be picked now: the line that says why and what to do, shown under the detail. */
  blocked?: React.ReactNode;
};

/**
 * The one thing to act on now (the top tier of the thread, PATTERNS 9.19 "Thứ bậc"): the questions, the send
 * approvals, the Quy Nhon offer, the follow-ups and the reply draft. One flat surface (hairline, no shadow: only cards
 * that open something carry one), the heading in 14px medium. A question folds to its heading with the chevron in the
 * corner (designer 2026-11-27, like Claude's permission prompt; was × "answer in the chat instead"). The footer has no rule above it: `lead`
 * sits on the left (the step count, the live-send tick, the cost), the actions on the right with the main one last.
 * `drawer` is a section that slides open between the body and the footer (the follow-up's editor). `dashed` marks a
 * draft the agent wrote (the reply).
 */
export function ActionCard({
  title,
  label,
  dashed = false,
  lead,
  footer,
  drawer,
  children,
  className,
  bodyClassName,
  folded,
  onFold,
}: {
  title: React.ReactNode;
  /** The accessible name, when the title isn't plain text. */
  label?: string;
  dashed?: boolean;
  /** The footer's left side. */
  lead?: React.ReactNode;
  /** The actions, right-aligned; the main one last. */
  footer?: React.ReactNode;
  drawer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Folded to its heading: the body, drawer and footer hide. */
  folded?: boolean;
  /** Shows the chevron in the corner (and makes the heading a toggle). */
  onFold?: () => void;
}) {
  return (
    <section
      data-tier="action"
      aria-label={label ?? (typeof title === "string" ? title : undefined)}
      className={cn("relative flex flex-col rounded-lg border bg-card", dashed && "border-dashed", className)}
    >
      {onFold && (
        <Hint label={folded ? "Show options" : "Hide options"}>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute top-2 right-2 z-10 text-muted-foreground"
            aria-label={folded ? "Show options" : "Hide options"}
            aria-expanded={!folded}
            onClick={onFold}
          >
            <ChevronDownIcon className={cn("transition-transform duration-200 motion-reduce:transition-none", folded && "rotate-180")} />
          </Button>
        </Hint>
      )}
      <div className={cn("flex flex-col gap-3 p-3", bodyClassName, folded && "pb-3")}>
        <h2 className={cn("text-sm font-medium text-pretty tabular-nums", onFold && "pr-8")}>{title}</h2>
        {!folded && children}
      </div>
      {!folded && drawer}
      {!folded && (lead || footer) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 pb-3">
          {lead && <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground tabular-nums">{lead}</div>}
          {footer && <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">{footer}</div>}
        </div>
      )}
    </section>
  );
}

/**
 * A section that slides open inside a card, after Beautiful UI's RecommendationCard drawer (MIT): rows animate from 0
 * to their height, the content fades in. Closed, it can't be tabbed into.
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
        <div className="border-t px-3 py-3">{children}</div>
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
 * One highlight behind a list of rows that glides to the row under the pointer or with focus, after Beautiful UI's
 * GlideMenu (MIT). Rows mark themselves with `data-row`. Reduced motion: it jumps instead of gliding.
 */
export function GlideRows({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; height: number; glide: boolean } | null>(null);
  const [shown, setShown] = useState(false);
  const moveTo = (target: EventTarget | null) => {
    const wrap = ref.current;
    if (!(target instanceof Element) || !wrap) return;
    const row = target.closest("[data-row]");
    if (!(row instanceof HTMLElement) || !wrap.contains(row) || row.dataset.row === "off") return;
    setBox((b) => ({ top: row.offsetTop, height: row.offsetHeight, glide: !!b && shown }));
    setShown(true);
  };
  return (
    <div
      ref={ref}
      onMouseOver={(e) => moveTo(e.target)}
      onMouseLeave={() => {
        if (!ref.current?.contains(document.activeElement)) setShown(false);
      }}
      onFocusCapture={(e) => moveTo(e.target)}
      onBlurCapture={(e) => {
        if (!ref.current?.contains(e.relatedTarget as Node | null)) setShown(false);
      }}
      className={cn("relative", className)}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 rounded-md bg-muted transition-opacity duration-150",
          box?.glide && "transition-[top,height,opacity] duration-200 ease-emphasized motion-reduce:transition-none"
        )}
        style={{ top: box?.top ?? 0, height: box?.height ?? 0, opacity: box && shown ? 1 : 0 }}
      />
      {children}
    </div>
  );
}

/**
 * "2 / 3": where this question sits in the run's known questions, after Beautiful UI's ApprovalCard counter (MIT).
 * The card is new for each question (the work in between unmounts it), so the number rolls up from the last one as
 * the card comes in, like the odometer moving on. Reduced motion: it just shows.
 */
export function StepCount({ at, of }: { at: number; of: number }) {
  const [rolled, setRolled] = useState(at === 1);
  useEffect(() => {
    if (rolled) return;
    let f2 = 0;
    const f1 = requestAnimationFrame(() => (f2 = requestAnimationFrame(() => setRolled(true))));
    return () => {
      cancelAnimationFrame(f1);
      cancelAnimationFrame(f2);
    };
  }, [rolled]);
  return (
    <span aria-label={`Question ${at} of ${of}`} className="inline-flex items-center text-xs font-medium leading-none text-muted-foreground tabular-nums">
      <span aria-hidden className="relative inline-flex h-[1em] flex-col overflow-hidden">
        <span
          className={cn(
            "flex flex-col transition-transform duration-350 ease-emphasized motion-reduce:transition-none",
            at > 1 && !rolled ? "translate-y-0" : at > 1 ? "-translate-y-1/2" : ""
          )}
        >
          {at > 1 && <span className="h-[1em]">{at - 1}</span>}
          <span className="h-[1em]">{at}</span>
        </span>
      </span>
      <span aria-hidden>&nbsp;/ {of}</span>
    </span>
  );
}

/**
 * Keys while the card is live (not while typing): 1, 2… select an option, Enter continues. Enter on another focused
 * button or link is left to it. `onTab`: Tab in the empty composer takes the recommended option (designer 2026-11-30,
 * as the start page's grey example); Tab anywhere else still moves focus.
 */
export function useChoiceKeys(active: boolean, onKey: (index: number) => void, onEnter?: () => void, onTab?: () => void) {
  useEffect(() => {
    if (!active) return;
    const handler = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (onTab && ev.key === "Tab" && !ev.shiftKey && el instanceof HTMLTextAreaElement && !el.value.trim()) {
        ev.preventDefault();
        onTab();
        return;
      }
      if (el?.closest("input, textarea, [contenteditable=true], [role=dialog]") || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key === "Enter") {
        if (!onEnter || el?.closest("a, button:not([role=radio])")) return;
        ev.preventDefault();
        onEnter();
        return;
      }
      const i = Number(ev.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i <= 8) {
        ev.preventDefault();
        onKey(i);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [active, onKey, onEnter, onTab]);
}

/**
 * One option row: the radio, the title (+ Recommended), a muted line, and on the recommended one the agent's reason
 * after "Why:" (RecommendationCard's reason, in words). A blocked option isn't a label: it holds its own action (Top
 * up), and a label can't hold a second control.
 */
export function ChoiceRow({
  id,
  value,
  title,
  detail,
  recommended,
  why,
  blocked,
}: {
  id: string;
  value: string;
  title: React.ReactNode;
  detail?: React.ReactNode;
  recommended?: boolean;
  why?: React.ReactNode;
  blocked?: React.ReactNode;
}) {
  const item = <RadioGroupItem value={value} id={id} disabled={!!blocked} className="mt-0.5" />;
  const head = (
    <span className="flex flex-wrap items-center gap-2 font-medium">
      {title}
      {/* A soft pill in the success tone ("a positive fact, not a status", badge.meta), so the one orange thing on
          the card stays the main button. */}
      {recommended && <Badge variant="success">Recommended</Badge>}
    </span>
  );
  const row = "relative flex items-start gap-2.5 rounded-md px-2 py-2 text-sm";
  const lines = "flex min-w-0 flex-1 flex-col gap-0.5";
  if (blocked)
    return (
      <div data-row="off" className={row}>
        {item}
        <span className={lines}>
          <span className="text-muted-foreground">{head}</span>
          {detail && <span className="text-muted-foreground tabular-nums">{detail}</span>}
          {blocked}
        </span>
      </div>
    );
  return (
    <label data-row htmlFor={id} className={cn(row, "cursor-pointer")}>
      {item}
      <span className={lines}>
        {head}
        {detail && <span className="text-muted-foreground tabular-nums">{detail}</span>}
        {recommended && why && (
          <span className="text-pretty text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">Why:</span> {why}
          </span>
        )}
      </span>
    </label>
  );
}

/** The value while the answer is in the user's own words. */
const OTHER = "__other";

export function ChoiceShell({
  title,
  options,
  step,
  onPick,
  onOther,
  className,
}: {
  title: string;
  options: ChoiceOption[];
  /** Where this question sits among the run's questions ("2 / 3"). */
  step?: { at: number; of: number };
  onPick: (o: ChoiceOption) => void;
  /** An answer in the user's own words, from "Something else…". */
  onOther: (text: string) => void;
  className?: string;
}) {
  const [value, setValue] = useState("");
  const [folded, setFolded] = useState(false);
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const picked = options.find((o) => o.value === value && !o.blocked);
  const submit = () => {
    if (value === OTHER && text.trim()) onOther(text.trim());
    else if (picked) onPick(picked);
  };
  // No Continue (designer 2026-11-30, as Claude's question card): a click on an option, its number key, or Tab in the
  // empty composer for the recommended one answers at once. The arrow keys only move between options (Enter answers),
  // so walking the list doesn't send the first one it lands on.
  const arrowing = useRef(false);
  const pickValue = (v: string) => {
    const o = options.find((x) => x.value === v && !x.blocked);
    if (o) onPick(o);
  };
  const choose = (v: string) => {
    setText("");
    if (arrowing.current) {
      arrowing.current = false;
      setValue(v);
    } else pickValue(v);
  };
  const recommended = options.find((o) => o.recommended && !o.blocked);
  // 1, 2 answer with an option (not a blocked one); the next number goes to "Something else…". Enter answers.
  useChoiceKeys(
    !folded,
    (i) => {
      if (i < options.length && !options[i].blocked) pickValue(options[i].value);
      if (i === options.length) field.current?.focus();
    },
    submit,
    recommended ? () => onPick(recommended) : undefined
  );
  return (
    <ActionCard
      title={title}
      folded={folded}
      onFold={() => setFolded((f) => !f)}
      className={className}
      bodyClassName="gap-1.5 pb-1.5"
      lead={step && <StepCount at={step.at} of={step.of} />}
    >
      <GlideRows className="-mx-1">
        <RadioGroup
          aria-label={title}
          value={value === OTHER ? "" : value}
          onValueChange={choose}
          onKeyDown={(e) => {
            if (e.key.startsWith("Arrow")) arrowing.current = true;
            if (e.key === "Enter") submit();
          }}
          className="gap-0"
        >
          {options.map((o, i) => (
            <ChoiceRow key={o.value} id={`${id}-${i}`} {...o} />
          ))}
        </RadioGroup>
        {/* "Something else…" is a row you type into: typing makes it the answer, Enter sends it. */}
        <div data-row className="relative">
          <Input
            ref={field}
            aria-label="Your own answer"
            placeholder="Something else…"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setValue(e.target.value.trim() ? OTHER : "");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            className="h-9 border-0 bg-transparent px-2 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
        </div>
      </GlideRows>
    </ActionCard>
  );
}
