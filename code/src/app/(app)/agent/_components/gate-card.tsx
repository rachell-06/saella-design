"use client";

import { useState } from "react";
import { ArrowRightIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, InfoIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { Button } from "@/components/ui/button";
import { openAgentDetail } from "@/lib/mock/agent-status";
import { useCreditBalance } from "@/lib/mock/credits";
import { RHYTHM, SEND_AT, TIME_ZONE, contactAt, leadEmail, noContactIn } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { BUBBLE_SECTION, SystemRow } from "./choice-card";
import { emailFor } from "./result-cards";
import { type CardKind, type RunState, batchCost, batchRows, batchSize, n, nextWho, planRows, target } from "./run-model";
import { useListEdits } from "./list-edits";

// The cards that need the user's OK (PATTERNS 9.19, storyboard 2026-12-02), as Grok Bot's approvals: the agent says in
// one or two sentences what it proposes and why, and in the same bubble, under them, one section: a bold title (the Plan
// with its goal at the right), a few rows, one solid button and one outline. No "Needs your OK" label: the buttons say
// it. Three of them in the whole flow: the Plan (step 2), the review of email 1 (step 3, the only gate before anything goes out) and the next batch
// (step 5). Credits are named once before sending (the Plan's Cost row) and charged at Send, all or nothing (PATTERNS
// 9.18); short of credits the review card says so and opens Top up in place. Anything else is typed in the composer.
// After a decision the buttons go: the Plan and the next batch stay as sections of the bubble (with no buttons they read
// as approved); the review disappears once sent (designer 2026-12-02; it was a centred row "Email 1 going to 50 hotels · Tue
// 8:30"). A mere confirmation of a click gets no row (designer 2026-12-02).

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
      <TopUpButton need={cost - balance} variant="link" className="h-auto border-0 p-0 text-warning-soft-foreground underline">
        Top up credits
      </TopUpButton>
    </div>
  );
}

export const plural = (k: number, one: string) => `${n(k)} ${one}${k === 1 ? "" : "s"}`;
/** The cost of a spend the user approves, in credits only: no dollar amount in the chat (designer 2026-12-02). */
export const creditsCost = (k: number) => plural(k, "credit");

/** A text link in the thread ("See list", "Details"): the results are part of the agent's message, so their way in
 *  reads as words, not a button (Grok, designer 2026-12-02). Neutral, not orange (PATTERNS 9.19 "Màu"). */
export const TEXT_LINK =
  "h-auto shrink-0 gap-1 rounded-sm border-0 p-0 text-[15px] font-medium text-foreground underline-offset-4 hover:underline aria-pressed:underline [&_svg]:text-subtle-foreground";
/** The same link inside a sentence: underlined, the sentence's size. */
export const INLINE_LINK = "h-auto border-0 p-0 align-baseline text-[length:inherit] font-medium text-foreground underline underline-offset-4";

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
 * A card to OK (Grok Bot's approval): a section of the agent's bubble (BUBBLE_SECTION). The bold `title` with a muted
 * `meta` at its right, then `children` (rows, a preview), the actions (the main button solid and first, one outline)
 * and `notes` under them (short of credits). `data-wide` widens the bubble.
 */
function OkCard({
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
  /** None once decided: the section stays as a record. */
  actions?: React.ReactNode;
  notes?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section role="group" aria-label={label} data-wide className={BUBBLE_SECTION}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 text-[15px] font-semibold text-pretty tabular-nums">{title}</h3>
        {meta && <div className="text-[15px] text-subtle-foreground tabular-nums">{meta}</div>}
      </div>
      {children}
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      {notes}
    </section>
  );
}

/**
 * Step 2, the Plan: who (with "See list", the full list in the modal), where to start, the pitch, the rhythm and the
 * cost of the first batch, the only place credits are named before sending. "Write the emails" approves it; "Change
 * something" puts the cursor in the composer, whose hint says what can be typed. A typed change brings a new Plan under
 * the agent's answer; this one goes.
 */
export function PlanCard({
  s,
  outcome,
  onApprove,
  onChange,
}: {
  s: RunState;
  outcome?: "ok" | "changed";
  onApprove: () => void;
  onChange: () => void;
}) {
  // Rows unlocked or removed by hand in the list change the counts.
  useListEdits(s.startedAt);
  const show = useShowCard();
  if (outcome === "changed") return null;
  const r = planRows(s);
  if (outcome !== "ok" && s.step !== "plan") return null;
  return (
    <OkCard
      label="Plan"
      title="Plan"
      actions={
        outcome !== "ok" && (
          <>
            <Button size="sm" onClick={onApprove}>
              Write the emails
            </Button>
            <Button size="sm" variant="outline" onClick={onChange}>
              Change something
            </Button>
          </>
        )
      }
    >
      <Details
        rows={[
          [
            "Who",
            <>
              {r.who} ·{" "}
              <Button variant="link" className={INLINE_LINK} onClick={() => show("list")}>
                See list
              </Button>
            </>,
          ],
          ["Start", r.start],
          ["Pitch", r.pitch],
          ["Rhythm", RHYTHM],
          ["Cost", `${creditsCost(s.edit.first)} for this first batch`],
        ]}
      />
    </OkCard>
  );
}

/**
 * Step 3, the only gate: email 1 exactly as one recipient gets it ("To: sales@… · ‹ 1 of 50 ›" flips through the
 * batch, each with its own hotel and contact name), the subject and the opening lines, one line with what the agent
 * fixed on its own, then "Send to 50 hotels · Tue 8:30" and "Edit email" (the emails in the modal). Send unlocks the
 * batch's emails and charges them, all or nothing; emails 2 and 3 follow on the plan's rhythm with no further OK.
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
  outcome?: "sent";
  onSend: () => void;
  onEdit: () => void;
}) {
  const balance = useCreditBalance();
  const [i, setI] = useState(0);
  const size = batchSize(s, batch);
  const at = SEND_AT[Math.min(batch, SEND_AT.length) - 1];
  const when = `${at} (${TIME_ZONE})`;
  const who = `${n(size)} ${target(s)}`;
  // Once sent, nothing stays here (designer 2026-12-02): the goal tracker and the agent's next update say it.
  if (outcome === "sent") return null;
  if (s.step !== "review" || s.batch !== batch) return null;
  const rows = batchRows(s, batch);
  const k = Math.min(i, rows.length - 1);
  const r = rows[k];
  const greet = contactAt(k);
  const mail = emailFor(s, r.name, greet, batch > 1)[0];
  const missing = noContactIn(size);
  const cost = batchCost(s, batch);
  const short = cost > balance;
  const step = (d: number) => setI(Math.min(rows.length - 1, Math.max(0, k + d)));
  return (
    <OkCard
      label={`Review email 1 before it goes to ${who}`}
      title={
        <span className="flex min-w-0 items-baseline gap-1.5 font-normal">
          <span className="text-subtle-foreground">To:</span>
          <span className="truncate">{leadEmail(r)}</span>
        </span>
      }
      meta={
        <span className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon-xs" aria-label="Previous recipient" disabled={k === 0} onClick={() => step(-1)}>
            <ChevronLeftIcon />
          </Button>
          <span aria-live="polite" className="min-w-16 text-center">
            {n(k + 1)} of {n(rows.length)}
          </span>
          <Button variant="ghost" size="icon-xs" aria-label="Next recipient" disabled={k >= rows.length - 1} onClick={() => step(1)}>
            <ChevronRightIcon />
          </Button>
        </span>
      }
      actions={
        <>
          <Button size="sm" disabled={short} onClick={onSend}>
            Send to {who} · {when}
          </Button>
          <Button size="sm" variant="outline" onClick={onEdit}>
            Edit email
          </Button>
        </>
      }
      notes={short && <ShortOfCredits cost={cost} balance={balance} />}
    >
      {/* The email itself, white inside the grey bubble: the subject bold, then its opening lines. */}
      <div className="flex flex-col gap-1.5 rounded-xl bg-card px-4 py-3 text-[15px]">
        <p className="font-semibold text-pretty">{mail.subject}</p>
        <p className="line-clamp-3 whitespace-pre-line text-muted-foreground">{mail.body.replace(/\n\n/g, "\n")}</p>
      </div>
      {missing > 0 && (
        <p className={cn("flex items-start gap-2 text-[15px] text-subtle-foreground tabular-nums")}>
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {missing === 1 ? "1 hotel has" : `${n(missing)} ${target(s)} have`} no contact name. I&apos;ll write &ldquo;Hi team&rdquo; for{" "}
          {missing === 1 ? "it" : "them"}.
        </p>
      )}
    </OkCard>
  );
}

/** Step 5: the next batch, what changes from what the first one taught, and its cost. Starting it repeats the review. */
export function NextCard({ s, outcome, onAnswer }: { s: RunState; outcome?: "yes" | "no"; onAnswer: (yes: boolean) => void }) {
  const size = batchSize(s, 2);
  // "Not now": the section goes, the agent's answer under it says so.
  if (outcome === "no" || (!outcome && s.step !== "wrap")) return null;
  return (
    <OkCard
      label="Next batch"
      title="Next batch"
      actions={
        !outcome && (
          <>
            <Button size="sm" onClick={() => onAnswer(true)}>
              Start next batch
            </Button>
            <Button size="sm" variant="outline" onClick={() => onAnswer(false)}>
              Not now
            </Button>
          </>
        )
      }
    >
      <Details
        rows={[
          ["Next", `${n(size)} ${nextWho(s)}, same emails`],
          ["Change", "Subject line B, it got more opens"],
          ["Cost", creditsCost(batchCost(s, 2))],
        ]}
      />
    </OkCard>
  );
}
