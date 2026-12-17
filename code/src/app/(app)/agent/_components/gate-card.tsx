"use client";

import { useState } from "react";
import { ArrowRightIcon, CheckIcon, ChevronRightIcon, ListIcon, MailIcon, MapIcon, RotateCwIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { Button } from "@/components/ui/button";
import { openAgentDetail } from "@/lib/mock/agent-status";
import { useCreditBalance } from "@/lib/mock/credits";
import { RHYTHM } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { BUBBLE_SECTION, SystemRow } from "./choice-card";
import { type CardKind, type PlanEdit, type RunState, batchCost, batchSize, n, nextWho, planRows, sendAt, sentBefore, target } from "./run-model";
import { useListEdits } from "./list-edits";

// The cards that need the user's OK (PATTERNS 9.19, storyboard 2026-12-02), as Grok Bot's approvals: the agent says in
// one or two sentences what it proposes and why, and in the same bubble, under them, one section: a bold title (the Plan
// with its goal at the right), a few rows, one solid button and one outline. No "Needs your OK" label: the buttons say
// it. Three of them in the whole flow: the Plan (step 2), the review of email 1 (step 3, the only gate before anything goes out) and the next batch
// (step 5). Credits are named once before sending (the Plan's Cost row) and charged at Send, all or nothing (PATTERNS
// 9.18); short of credits the review card says so and opens Top up in place. Anything else is typed in the composer.
// After a decision (boss review 2026-12-02: reading back, the thread must keep what happened) the card collapses, where it
// was, into one compact box (DecidedBox): the Plan and the next batch expand in place to their rows, the review opens
// the emails. The click itself is the user's bubble with the button's words (use-agent-run); no centred system row.

export function Details({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-subtle-foreground">{k}</dt>
          <dd className="min-w-0 tabular-nums wrap-break-word">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A button that opens Top up in place with the shortfall picked (PATTERNS 9.18). */
function TopUpButton({ need, ...props }: { need: number } & React.ComponentProps<typeof Button>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...props} onClick={() => setOpen(true)} />
      <TopUpDialog open={open} onOpenChange={setOpen} need={need} />
    </>
  );
}

/** "Not enough credits…" + Top up in place (PATTERNS 9.18). Disappears by itself once the balance covers it. */
export function ShortOfCredits({ cost, balance }: { cost: number; balance: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-warning-soft px-3 py-2 text-[15px] text-warning-soft-foreground">
      <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
      <span className="tabular-nums">Not enough credits. You have {n(balance)}.</span>
      <TopUpButton need={cost - balance} variant="link" className="-mx-1 h-auto rounded-sm border-0 px-1 py-0 font-medium text-warning-soft-foreground hover:bg-foreground/5">
        Top up credits
      </TopUpButton>
    </div>
  );
}

export const plural = (k: number, one: string) => `${n(k)} ${one}${k === 1 ? "" : "s"}`;
/** The cost of a spend the user approves, in credits only: no dollar amount in the chat (designer 2026-12-02). */
export const creditsCost = (k: number) => plural(k, "credit");

/**
 * A batch's Cost row, saying what the credits buy (designer 2026-12-15): "50 credits · to unlock 50 emails"; with some
 * already unlocked (free, PATTERNS 9.18) "46 credits · to unlock 46 of the 50 emails". The number is batchCost, the
 * one Send takes.
 */
export function costLine(s: RunState, b: number, fixed?: number) {
  const size = batchSize(s, b);
  // A decided card keeps the cost it was decided at (later unlocks in the list don't rewrite it).
  const cost = fixed ?? batchCost(s, b);
  if (!cost) return `No credits · all ${n(size)} emails are unlocked`;
  return `${creditsCost(cost)} · to unlock ${cost === size ? plural(cost, "email") : `${n(cost)} of the ${n(size)} emails`}`;
}

/** A small pill that opens a result in the modal ("See list", "Details"), Grok's source chip (designer 2026-12-02):
 *  outlined, an icon and a word, muted until hovered. */
export const CHIP_LINK =
  "h-7 gap-1.5 rounded-full bg-background px-2.5 text-sm font-normal text-muted-foreground hover:bg-card hover:text-foreground [&_svg]:size-3.5";

/** A text link in the thread: the results are part of the agent's message, so their way in
 *  reads as words, not a button (Grok, designer 2026-12-02). Neutral, not orange (PATTERNS 9.19 "Màu"). */
export const TEXT_LINK =
  "-mx-1 h-auto shrink-0 gap-1 rounded-sm border-0 px-1 py-0 text-[15px] font-medium text-foreground hover:bg-muted aria-pressed:bg-muted [&_svg]:text-subtle-foreground";
/** The same link inside a sentence: the sentence's size, ink + medium, a light background on hover, never underlined. */
export const INLINE_LINK =
  "-mx-0.5 h-auto rounded-sm border-0 px-0.5 py-0 align-baseline text-[length:inherit] font-medium text-foreground hover:bg-muted";

/** "Open list →": shows the object in full in the result modal over the whole app (result-modal.tsx). */
export function OpenLink({ card, children, className }: { card: CardKind; children: React.ReactNode; className?: string }) {
  const show = useShowCard();
  return (
    <Button variant="link" className={cn(TEXT_LINK, className)} onClick={() => show(card)}>
      {children}
      <ArrowRightIcon aria-hidden data-icon="inline-end" />
    </Button>
  );
}

/** Shows something in the result modal (the open call: openAgentDetail). The modal covers the app
 *  wherever the user is, so there is nowhere to go first. */
export function useShowDetail() {
  return (open: () => void) => open();
}

/** Shows an object in the result modal. */
export function useShowCard() {
  const show = useShowDetail();
  return (card: CardKind) => show(() => openAgentDetail(card));
}

/**
 * The decision once made: a centred system row (Grok's "Messaged …"), a check + what happened, or a quiet × for "not
 * now", all muted (only Saella orange is an accent, storyboard 2026-12-02). `open` links to the object the decision
 * made or changed.
 */
export function Decided({ ok, children, open }: { ok: boolean; children: React.ReactNode; open?: { card: CardKind; label: string } }) {
  return (
    <SystemRow>
      {ok ? <CheckIcon aria-hidden className="size-3.5 shrink-0" /> : <XIcon aria-hidden className="size-3.5 shrink-0" />}
      <span>{children}</span>
      {open && (
        <>
          <span aria-hidden>·</span>
          <OpenLink card={open.card} className="text-xs">
            {open.label}
          </OpenLink>
        </>
      )}
    </SystemRow>
  );
}

/**
 * A decided card, collapsed (PATTERNS 9.19 "Sau khi quyết"): one line on the bubble, a small muted icon, the bold
 * `title` and a muted "· meta". With `onClick` the whole line is a button with "›" at its right: it opens something, or
 * with `expanded` set it expands in place (the chevron turns down, `children` show under the line). `muted`: declined.
 */
export function DecidedBox({
  icon: Icon,
  title,
  meta,
  label,
  onClick,
  expanded,
  muted = false,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  meta: string;
  /** The button's accessible name, when it opens something. */
  label?: string;
  onClick?: () => void;
  expanded?: boolean;
  muted?: boolean;
  children?: React.ReactNode;
}) {
  const line = (
    <>
      <Icon aria-hidden className="size-4 shrink-0 text-subtle-foreground" />
      <span className="min-w-0 flex-1 truncate text-left tabular-nums">
        <span className="font-semibold">{title}</span>
        <span className="text-subtle-foreground"> · {meta}</span>
      </span>
      {onClick && (
        <ChevronRightIcon
          aria-hidden
          className={cn("size-4 shrink-0 text-subtle-foreground transition-transform duration-150 motion-reduce:transition-none", expanded && "rotate-90")}
        />
      )}
    </>
  );
  return (
    <div className={cn("flex flex-col overflow-hidden rounded-xl border bg-background text-[15px]", muted && "text-subtle-foreground")}>
      {onClick ? (
        <Button
          variant="ghost"
          aria-label={label}
          aria-expanded={expanded}
          className="h-auto w-full justify-start gap-2.5 rounded-none px-3.5 py-2.5 text-[15px] font-normal hover:bg-foreground/[0.03] dark:hover:bg-foreground/5"
          onClick={onClick}
        >
          {line}
        </Button>
      ) : (
        <div className="flex items-center gap-2.5 px-3.5 py-2.5">{line}</div>
      )}
      {expanded && children && <div className="border-t px-3.5 py-3 animate-in fade-in duration-200 motion-reduce:animate-none">{children}</div>}
    </div>
  );
}

/**
 * A card to OK (Grok Bot's approval): a section of the agent's bubble (BUBBLE_SECTION). The bold `title` with a muted
 * `meta` at its right, then `children` (rows, a preview), the actions (the main button solid and first, one outline)
 * and `notes` under them (short of credits). `data-wide` widens the bubble.
 */
export function OkCard({
  label,
  title,
  meta,
  actions,
  notes,
  children,
}: {
  label: string;
  title: React.ReactNode;
  meta?: React.ReactNode;
  actions: React.ReactNode;
  notes?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section role="group" aria-label={label} data-wide className={BUBBLE_SECTION}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 text-[15px] font-semibold text-pretty tabular-nums">{title}</h3>
        {meta && <div className="text-[15px] text-subtle-foreground tabular-nums">{meta}</div>}
      </div>
      {children}
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
      {notes}
    </section>
  );
}

/**
 * Step 2, the Plan: who (with "See list", the full list in the modal), where to start, the pitch, the rhythm and the
 * cost of the first batch, the only place credits are named before sending. "Write the emails" approves it (its only
 * button, designer 2026-12-02); changes are typed in the composer, whose hint says what can be typed. A typed change brings a new Plan under
 * the agent's answer. Decided (approved or replaced), it collapses to its box, which opens in place to the rows as they
 * were then (`edit`).
 */
export function PlanCard({
  s,
  outcome,
  edit,
  cost,
  onApprove,
}: {
  s: RunState;
  outcome?: "ok" | "changed";
  edit?: PlanEdit;
  /** The cost when it was decided. */
  cost?: number;
  onApprove: () => void;
}) {
  // Rows unlocked or removed by hand in the list change the counts.
  useListEdits(s.startedAt);
  const show = useShowCard();
  const [open, setOpen] = useState(false);
  const p = edit ? { ...s, edit } : s;
  const r = planRows(p);
  const rows = (
    <Details
      rows={[
        [
          "Who",
          <span key="who" className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {r.who}
            <Button variant="outline" size="sm" className={CHIP_LINK} onClick={() => show("list")}>
              <ListIcon data-icon="inline-start" />
              See list
            </Button>
          </span>,
        ],
        ["Start", r.start],
        ["Pitch", r.pitch],
        ["Rhythm", RHYTHM],
        ["Cost", costLine(p, 1, outcome ? cost : undefined)],
      ]}
    />
  );
  if (outcome)
    return (
      <DecidedBox icon={MapIcon} title="Plan" meta={`${r.first} · ${RHYTHM.split(",")[0]}`} expanded={open} onClick={() => setOpen((v) => !v)}>
        {rows}
      </DecidedBox>
    );
  if (s.step !== "plan") return null;
  return (
    <OkCard
      label="Plan"
      title="Plan"
      actions={
        <Button size="sm" onClick={onApprove}>
          Write the emails
        </Button>
      }
    >
      {rows}
    </OkCard>
  );
}

/** The review's Send, with who and how many (designer 2026-12-15): "Send to 50 hotels". No credits on it: they are said
 *  once, on the Plan (PATTERNS 9.18). The user's bubble repeats it. */
export const sendLabel = (s: RunState, b = s.batch) => `Send to ${n(batchSize(s, b))} ${target(s)}`;

/**
 * Step 3, the only gate (designer 2026-12-02: the chat shows the agent's answer, details are a click away): the bubble
 * says who gets email 1, that each is personal and when it goes; under it only Send and Preview. Preview opens the
 * emails in the modal, to read them as any recipient gets them and edit them. Send unlocks the batch's emails and
 * charges them, all or nothing, then Undo stays open for 30s on the work line before anything goes out (designer
 * 2026-12-15); emails 2 and 3 follow on the plan's rhythm with no further OK. Sent, it collapses to its box; undone, to a
 * muted "not sent" box, with a new review under the agent's answer.
 */
export function ReviewCard({
  s,
  batch,
  outcome,
  onSend,
  onEdit,
}: {
  s: RunState;
  batch: number;
  outcome?: "sent" | "undone";
  onSend: (said: string) => void;
  onEdit: () => void;
}) {
  const balance = useCreditBalance();
  const show = useShowCard();
  if (outcome === "undone") return <DecidedBox icon={MailIcon} title="Email 1" meta="not sent" muted />;
  // Sent: one box with who got it and when; it opens the emails, as Preview did. Stopped, or still going: how many.
  const part = s.batch === batch && ((s.work === "send" && !s.pending) || s.deferred > 0);
  const out = s.sent - sentBefore(s);
  if (outcome === "sent")
    return (
      <DecidedBox
        icon={MailIcon}
        title="Email 1"
        meta={part ? `${n(out)} of ${n(batchSize(s, batch))} sent` : `${n(batchSize(s, batch))} ${target(s)} · ${sendAt(batch)}`}
        label="Open emails"
        onClick={() => show("emails")}
      />
    );
  if (s.step !== "review" || s.batch !== batch) return null;
  const cost = batchCost(s, batch);
  const short = cost > balance;
  const label = sendLabel(s, batch);
  return (
    <section role="group" aria-label={`Send email 1 to ${n(batchSize(s, batch))} ${target(s)}`} className={BUBBLE_SECTION}>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={short} onClick={() => onSend(label)}>
          {label}
        </Button>
        <Button size="sm" variant="outline" onClick={onEdit}>
          Preview
        </Button>
      </div>
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </section>
  );
}

/** Step 5: the next batch, what changes from what the first one taught, and its cost. Starting it repeats the review.
 *  Started, it collapses to its box, which opens in place to its rows; "Not now" leaves a muted box. */
export function NextCard({ s, outcome, cost, onAnswer }: { s: RunState; outcome?: "yes" | "no"; cost?: number; onAnswer: (yes: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const size = batchSize(s, 2);
  if (outcome === "no") return <DecidedBox icon={RotateCwIcon} title="Next batch" meta="not now" muted />;
  const rows = (
    <Details
      rows={[
        ["Next", `${n(size)} ${nextWho(s)}, same emails`],
        ["Change", "Subject line B, it got more opens"],
        ["Cost", costLine(s, 2, outcome ? cost : undefined)],
      ]}
    />
  );
  if (outcome)
    return (
      <DecidedBox icon={RotateCwIcon} title="Next batch" meta={`${n(size)} ${nextWho(s)}`} expanded={open} onClick={() => setOpen((v) => !v)}>
        {rows}
      </DecidedBox>
    );
  if (s.step !== "wrap") return null;
  return (
    <OkCard
      label="Next batch"
      title="Next batch"
      actions={
        <>
          <Button size="sm" onClick={() => onAnswer(true)}>
            Start next batch
          </Button>
          <Button size="sm" variant="outline" onClick={() => onAnswer(false)}>
            Not now
          </Button>
        </>
      }
    >
      {rows}
    </OkCard>
  );
}
