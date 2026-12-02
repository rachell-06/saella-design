"use client";

import { useId, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRightIcon, CheckIcon, ClockIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { closeAgentDetail, closeAgentDock, openAgentDetail, useAgentDetail } from "@/lib/mock/agent-status";
import { useCreditBalance } from "@/lib/mock/credits";
import { FOLLOW_UP_AT, QUY_NHON, SCHEDULE_AT, SEND_LIMIT, emailsFor } from "@/lib/mock/agent-run";
import { ActionCard, CardDrawer, ChoiceRows, ValuePill } from "./choice-card";
import {
  type CardKind,
  type EmailEdit,
  FIRST,
  type FollowDay,
  type Gate,
  type RunState,
  type Split,
  afterUnlock,
  canSplit,
  followPrice,
  n,
  quyNhonPrice,
  recipients,
  restPrice,
  sendPrice,
  sendsLeftToday,
  seqCount,
  unlockCost,
  unlockedNow,
} from "./run-model";
import { useListEdits } from "./list-edits";

// The stops before anything costs credits or leaves the workspace (PATTERNS 9.4, 9.19 "Xin OK"), Grok style (boss
// feedback 2026-12-02): the agent says it in one sentence (run-model gateSay, restSay, followSay: who, when, what it
// costs, why 20 first), and under it are only the buttons: the main action solid, at most one outline beside it, a
// text link to hold off. The send button names the count, so clicking it is the confirmation (no tick, no table).
// 100+ recipients send to 20 first (PATTERNS 9.4 "Gửi thật"). The unlocks were paid at the unlock question (UnlockAsk),
// so a send charges only the agent's actions, all or nothing (PATTERNS 9.18); short of credits, a line says so and
// opens Top up in place. Scheduling and other wishes go through the composer. After a decision the stop is one line.

export function Details({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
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
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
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

/**
 * The daily send limit, said under the send buttons before the send hits it (limit demo, PRD-02 BR-RULE-EC-07: rows
 * past the day's allowance wait for the next day, never fail): how many go now, when the rest goes, what still works.
 */
function LimitAlert({ now, later }: { now: number; later: number }) {
  return (
    <Alert variant="warning">
      <ClockIcon aria-hidden />
      <AlertTitle className="tabular-nums">Only {plural(now, "more send")} today</AlertTitle>
      <AlertDescription className="tabular-nums">
        The other {n(later)} wait in the queue and go out {SEND_LIMIT.resets}, when the daily limit on {SEND_LIMIT.domain} resets. Editing and scheduling
        still work.
      </AlertDescription>
    </Alert>
  );
}

/** A text link in the thread ("Open list →", "Open campaign →"): the results are part of the agent's message, so their
 *  way in reads as words, not a button (Grok, designer 2026-12-02). Neutral, not orange (PATTERNS 9.19 "Màu"). */
export const TEXT_LINK =
  "h-auto shrink-0 gap-1 rounded-sm border-0 p-0 text-sm font-medium text-foreground underline-offset-4 hover:underline aria-pressed:underline [&_svg]:text-subtle-foreground";

/**
 * "Open list →", "Open emails →"…: shows the object in full in the detail panel on the right of /agent, the chat
 * narrowed to the left (PATTERNS 9.19). A toggle: pressed while its detail shows, a second press closes it. In the dock
 * on another page it takes the user to /agent with that detail open (the dock closes: /agent is the full version).
 */
export function OpenLink({ card, children }: { card: CardKind; children: React.ReactNode }) {
  const onAgentPage = usePathname() === "/agent";
  const pressed = useAgentDetail() === card && onAgentPage;
  const show = useShowCard();
  return (
    <Button variant="link" className={TEXT_LINK} aria-pressed={pressed} onClick={() => (pressed ? closeAgentDetail() : show(card))}>
      {children}
      <ArrowRightIcon aria-hidden data-icon="inline-end" />
    </Button>
  );
}

/** Shows something in the detail panel on /agent; from the dock on another page, goes to /agent with it open. */
export function useShowDetail() {
  const onAgentPage = usePathname() === "/agent";
  const router = useRouter();
  return (open: () => void) => {
    open();
    if (!onAgentPage) {
      closeAgentDock();
      router.push("/agent");
    }
  };
}

/** Shows an object in the detail panel on /agent; from the dock on another page, goes to /agent with it open. */
export function useShowCard() {
  const show = useShowDetail();
  return (card: CardKind) => show(() => openAgentDetail(card));
}

/**
 * One line after the decision, like the lines of work around it (Salesgear): a check + what happened, or a quiet ×
 * for "not sent", all muted. When nothing else in the thread shows the object the decision made or changed, `open`
 * links to it, so the turn never ends in prose only.
 */
export function Decided({ ok, children, open }: { ok: boolean; children: React.ReactNode; open?: { card: CardKind; label: string } }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-subtle-foreground tabular-nums">
      {ok ? (
        <CheckIcon aria-hidden className="size-4 shrink-0 text-success" />
      ) : (
        <XIcon aria-hidden className="size-4 shrink-0 text-subtle-foreground" />
      )}
      <span>{children}</span>
      {open && (
        <>
          <span aria-hidden>·</span>
          <OpenLink card={open.card}>{open.label}</OpenLink>
        </>
      )}
    </div>
  );
}

/**
 * The buttons under the agent's sentence at a stop that sends: `children` are the main action (solid, first) and at most
 * one outline beside it, `hold` the text link that holds off ("Keep as draft", "Not now", "Skip"). `drawer` slides open
 * above the buttons (the follow-up's editor); `notes` sit under them (short of credits, today's limit).
 */
function Decision({
  label,
  hold,
  drawer,
  notes,
  children,
}: {
  label: string;
  hold: { label: string; onClick: () => void };
  drawer?: React.ReactNode;
  notes?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-col">
      {drawer}
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <Button variant="link" size="sm" className="h-auto border-0 px-1.5 text-subtle-foreground hover:text-foreground" onClick={hold.onClick}>
          {hold.label}
        </Button>
      </div>
      {notes && <div className="mt-2.5 flex flex-col gap-2.5">{notes}</div>}
    </div>
  );
}

export function GateCard({
  s,
  outcome,
  sentNow,
  live,
  onDecide,
}: {
  s: RunState;
  outcome?: Exclude<Gate, null>;
  sentNow?: number;
  /** Only the latest gate takes a decision. */
  live: boolean;
  onDecide: (g: Exclude<Gate, null>, split?: Split) => void;
}) {
  if (outcome === "now")
    return (
      <Decided ok>
        <span>Send to {n(recipients(s))} hotels</span> · {sentNow === FIRST ? `${FIRST} first` : "all at once"}
      </Decided>
    );
  if (outcome === "schedule")
    return (
      <Decided ok open={{ card: "campaign", label: "Open campaign" }}>
        <span>Scheduled</span> · {SCHEDULE_AT}
        {seqCount(s) === 3 && " · follow-ups will be proposed after Day 1 goes out"}
      </Decided>
    );
  if (outcome === "draft")
    return (
      <Decided ok={false} open={{ card: "campaign", label: "Open campaign" }}>
        Kept as a draft · not sent
      </Decided>
    );
  if (!live) return null;
  return <OpenGate s={s} onDecide={onDecide} />;
}

/** Day 1's send: "Send to 20 first" (100+ recipients) or "Send to all 214", or "Keep as draft". */
function OpenGate({ s, onDecide }: { s: RunState; onDecide: (g: Exclude<Gate, null>, split?: Split) => void }) {
  const balance = useCreditBalance();
  const to = recipients(s);
  const split = canSplit(s);
  const count = split ? FIRST : to;
  // Under the daily limit only part of the main action goes out now (limit demo).
  const now = Math.min(count, sendsLeftToday(s));
  const cost = sendPrice().total;
  const short = cost > balance;
  return (
    <Decision
      label={`Approval needed: send to ${to} hotels`}
      hold={{ label: "Keep as draft", onClick: () => onDecide("draft") }}
      notes={
        (now < count || short) && (
          <>
            {now < count && <LimitAlert now={now} later={to - now} />}
            {short && <ShortOfCredits cost={cost} balance={balance} />}
          </>
        )
      }
    >
      <Button size="sm" disabled={short} onClick={() => onDecide("now", split ? "first" : "all")}>
        {split ? `Send to ${FIRST} first` : `Send to ${n(to)}`}
      </Button>
      {split && (
        <Button size="sm" variant="outline" disabled={short} onClick={() => onDecide("now", "all")}>
          Send to all {n(to)}
        </Button>
      )}
    </Decision>
  );
}

/** After the first 20: the rest is its own send, with its own price (run-model restSay says it). */
export function RestCard({ s, outcome, onAnswer }: { s: RunState; outcome?: "yes" | "no"; onAnswer: (yes: boolean) => void }) {
  const left = recipients(s) - FIRST;
  const cost = restPrice().total;
  const balance = useCreditBalance();
  if (outcome === "yes")
    return (
      <Decided ok>
        <span>Send to the other {n(left)}</span>
      </Decided>
    );
  if (outcome === "no") return <Decided ok={false}>The other {n(left)} not sent</Decided>;
  if (s.rest !== "ask") return null;
  const short = cost > balance;
  const now = Math.min(left, sendsLeftToday(s));
  return (
    <Decision
      label={`Approval needed: send to the other ${left}`}
      hold={{ label: "Not now", onClick: () => onAnswer(false) }}
      notes={
        (now < left || short) && (
          <>
            {now < left && <LimitAlert now={now} later={left - now} />}
            {short && <ShortOfCredits cost={cost} balance={balance} />}
          </>
        )
      }
    >
      <Button size="sm" onClick={() => onAnswer(true)} disabled={short}>
        Send to the other {n(left)}
      </Button>
    </Decision>
  );
}

/**
 * A follow-up the agent proposes once Day 1's results are in (designer 2026-11-26: the send approval covers Day 1
 * only, each follow-up needs its own OK); who and when are in the agent's sentence (run-model followSay), not the price.
 * Approve charges its send, all or nothing (PATTERNS 9.18); short of credits, a line says so with Top up in place.
 * "Edit email" slides the email open above the buttons (subject and body, `{{company}}` filled per hotel); Approve
 * sends what's there. After a decision, one line with the way to the emails.
 */
export function FollowUpCard({
  s,
  day,
  onDecide,
}: {
  s: RunState;
  day: FollowDay;
  onDecide: (yes: boolean, edit?: EmailEdit) => void;
}) {
  const at = FOLLOW_UP_AT[day];
  const when = `${at.date}, ${at.time}`;
  const campaigns = { card: "emails" as const, label: "Open emails" };
  if (s.fu[day] === "yes")
    return (
      <Decided ok open={campaigns}>
        <span>Day {day} approved</span>
        {s.fuEdit[day] && " · edited"} · {when}
      </Decided>
    );
  if (s.fu[day] === "skip")
    return (
      <Decided ok={false} open={campaigns}>
        Day {day} skipped · not sent
      </Decided>
    );
  if (s.fu[day] !== "ask") return null;
  return <OpenFollowUp s={s} day={day} onDecide={onDecide} />;
}

function OpenFollowUp({ s, day, onDecide }: { s: RunState; day: FollowDay; onDecide: (yes: boolean, edit?: EmailEdit) => void }) {
  const balance = useCreditBalance();
  const cost = followPrice().total;
  const short = cost > balance;
  const id = useId();
  const original = emailsFor("{{company}}", { short: s.short, noPrice: s.noPrice, count: 3 })[day === 4 ? 1 : 2];
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(original.subject);
  const [body, setBody] = useState(original.body);
  const changed = subject.trim() !== original.subject || body.trim() !== original.body.trim();
  return (
    <Decision
      label={`Approval needed: Day ${day} follow-up`}
      hold={{ label: "Skip", onClick: () => onDecide(false) }}
      drawer={
        <CardDrawer open={editing}>
          <FieldGroup className="mb-2.5 gap-3 rounded-lg border bg-card p-3">
            <Field>
              <FieldLabel htmlFor={`${id}-subject`}>Subject</FieldLabel>
              <Input id={`${id}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-body`}>Email</FieldLabel>
              <Textarea id={`${id}-body`} rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
              <FieldDescription>{"{{company}}"} becomes each hotel&apos;s name.</FieldDescription>
            </Field>
          </FieldGroup>
        </CardDrawer>
      }
      notes={short && <ShortOfCredits cost={cost} balance={balance} />}
    >
      <Button size="sm" onClick={() => onDecide(true, changed ? { subject: subject.trim() || original.subject, body } : undefined)} disabled={short}>
        {changed ? `Approve edited Day ${day}` : `Approve Day ${day}`}
      </Button>
      <Button
        size="sm"
        variant="outline"
        aria-expanded={editing}
        onClick={() => {
          setEditing((v) => !v);
          if (!editing) requestAnimationFrame(() => document.getElementById(`${id}-subject`)?.focus());
        }}
      >
        {editing ? "Hide email" : "Edit email"}
      </Button>
    </Decision>
  );
}

/**
 * The unlock question (PATTERNS 9.18 "Unlock ở chỗ cần dữ liệu"): its options under the agent's words, like the other
 * questions. Unlocking charges at once, all or nothing; short of credits the option is disabled with Top up in place and
 * comes back by itself once the balance covers it. When the balance covers the unlock but not the send after it, a line
 * under the option says so before the wall.
 */
export function UnlockAsk({ s, onChoose }: { s: RunState; onChoose: (all: boolean, label: string) => void }) {
  // Rows unlocked or removed by hand in the list panel change the cost and the counts: re-render on them.
  useListEdits(s.startedAt);
  const balance = useCreditBalance();
  const cost = unlockCost(s);
  const short = cost > balance;
  const after = afterUnlock(s);
  const low = !short && balance - cost < after;
  return (
    <ChoiceRows
      label="Which emails should I use?"
      onPick={(o) => onChoose(o.value === "all", o.title)}
      options={[
        {
          value: "all",
          title: `Unlock ${n(cost)} emails`,
          // An estimate before anything is spent (boss feedback 2026-11-26).
          hint: `about ${plural(cost, "credit")}`,
          recommended: true,
          note: low && `After this you'll have ${plural(balance - cost, "credit")}. Sending needs about ${n(after)}.`,
          blocked: short && (
            <>
              <span>Not enough credits. You have {n(balance)}.</span>
              <TopUpButton need={cost - balance} variant="outline" size="sm">
                Top up credits
              </TopUpButton>
            </>
          ),
        },
        { value: "kept", title: `Only the ${n(unlockedNow(s))} already unlocked`, hint: "free" },
      ]}
    />
  );
}

/** "Add hotels in Quy Nhon": the agent proposes with the count and the price; the user says yes or no. */
export function QuyNhonCard({ s, onAnswer }: { s: RunState; onAnswer: (add: boolean) => void }) {
  if (s.qn === "added")
    return (
      <Decided ok open={{ card: "list", label: "Open list" }}>
        <span>Added {QUY_NHON.email} Quy Nhon hotels</span>
      </Decided>
    );
  if (s.qn === "no") return <Decided ok={false}>Quy Nhon hotels not added</Decided>;
  return <OpenQuyNhon onAnswer={onAnswer} />;
}

/**
 * The agent's own proposal, after Beautiful UI's RecommendationCard (MIT): the title, the reason with the counts set
 * off, the cost on the footer's left where the meter was, and the actions. Short of credits, the card says so with Top
 * up in place (PATTERNS 9.18), like the send approval; no toast.
 */
function OpenQuyNhon({ onAnswer }: { onAnswer: (add: boolean) => void }) {
  const balance = useCreditBalance();
  const cost = quyNhonPrice().total;
  const short = cost > balance;
  return (
    <ActionCard
      title="Add hotels in Quy Nhon?"
      lead={creditsCost(cost)}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => onAnswer(false)}>
            Not now
          </Button>
          <Button size="sm" disabled={short} onClick={() => onAnswer(true)}>
            Add {QUY_NHON.email} hotels
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-pretty text-subtle-foreground">
        I found <ValuePill>{QUY_NHON.found} hotels</ValuePill> in Quy Nhon, <ValuePill>{QUY_NHON.email}</ValuePill> with an
        email. Day 1 goes out to them tomorrow, 9:00 AM GMT+7.
      </p>
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </ActionCard>
  );
}
