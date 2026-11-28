"use client";

import { useId, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CheckIcon, ClockIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { closeAgentDetail, closeAgentDock, openAgentDetail, useAgentDetail } from "@/lib/mock/agent-status";
import { useCreditBalance } from "@/lib/mock/credits";
import { creditsUsd } from "@/lib/mock/pricing";
import { FOLLOW_UP_AT, QUY_NHON, SCHEDULE_AT, SCHEDULE_SHORT, SEND_LIMIT, SEND_WINDOW, emailsFor } from "@/lib/mock/agent-run";
import { ActionCard, CardDrawer, ChoiceRow, ChoiceShell, GlideRows, ValuePill } from "./choice-card";
import {
  type CardKind,
  type EmailEdit,
  FIRST,
  type FollowDay,
  type Gate,
  type Price,
  type RunState,
  type Split,
  afterUnlock,
  canSplit,
  followAudience,
  followPrice,
  n,
  quyNhonPrice,
  recipients,
  restPrice,
  scopeOf,
  sendPrice,
  sendsFirst,
  sendsLeftToday,
  seqCount,
  listTotal,
  unlockCost,
  unlockedNow,
} from "./run-model";
import { useListEdits } from "./list-edits";

// The stop before anything costs credits or leaves the workspace (PATTERNS 9.4, ApprovalCard's shape): who, how many
// emails, when, what it costs. 100+ recipients send to 20 first (PATTERNS 9.4 "Gửi thật"); a live send needs the tick
// naming the exact count (AC-AG-G-06). The unlocks were paid at the unlock question (UnlockAsk), so Send now charges only the
// agent's actions, all or nothing (PATTERNS 9.18); short of credits, the card says so and opens Top up in place. The
// send approval covers Day 1 only: each follow-up is proposed on its own card once Day 1's results are in
// (FollowUpCard). After a decision the card is one line.

export function Details({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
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
export const creditsCost = (k: number) => `${plural(k, "credit")} (${creditsUsd(k)})`;

/**
 * The daily send limit, said on the send card before the send hits it (limit demo, PRD-02 BR-RULE-EC-07: rows past the
 * day's allowance wait for the next day, never fail): how many go now, when the rest goes, what still works.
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

/** "6 credits ($0.54)": the cost only (PATTERNS 9.18). */
const creditsLine = (p: Price) => creditsCost(p.total);

/**
 * "Open list", "Open emails"…: shows the object in full in the detail panel on the left of /agent, the chat narrowed
 * to the right (PATTERNS 9.19). A toggle: pressed while its detail shows, a second press closes it. In the dock on
 * another page it takes the user to /agent with that detail open (the dock closes: /agent is the full version). The
 * real page is one step further, from the panel's header ("Open in CRM ↗").
 */
export function OpenLink({ card, children }: { card: CardKind; children: React.ReactNode }) {
  const onAgentPage = usePathname() === "/agent";
  const pressed = useAgentDetail() === card && onAgentPage;
  const show = useShowCard();
  return (
    // An outline button so it reads as clickable (designer 2026-11-26); neutral, not orange: several sit in one thread
    // and orange stays for Send now (PATTERNS 9.19 "Màu"). Pressed: the muted fill and a firmer border.
    <Button
      variant="outline"
      size="sm"
      className="shrink-0 aria-pressed:border-foreground/30 aria-pressed:bg-muted"
      aria-pressed={pressed}
      onClick={() => (pressed ? closeAgentDetail() : show(card))}
    >
      {children}
    </Button>
  );
}

/** Shows an object in the detail panel on /agent; from the dock on another page, goes to /agent with it open. */
export function useShowCard() {
  const onAgentPage = usePathname() === "/agent";
  const router = useRouter();
  return (card: CardKind) => {
    openAgentDetail(card);
    if (!onAgentPage) {
      closeAgentDock();
      router.push("/agent");
    }
  };
}

/**
 * One line after the decision, like the lines of work around it (Salesgear): a check + what happened, or a quiet ×
 * for "not sent", all muted. When nothing else in the thread shows the object the decision made or changed, `open`
 * links to it, so the turn never ends in prose only.
 */
export function Decided({ ok, children, open }: { ok: boolean; children: React.ReactNode; open?: { card: CardKind; label: string } }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums">
      {ok ? (
        <CheckIcon aria-hidden className="size-4 shrink-0 text-success" />
      ) : (
        <XIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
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

export function GateCard({
  s,
  outcome,
  sentNow,
  cost: paid,
  live,
  onDecide,
  onSplit,
}: {
  s: RunState;
  outcome?: Exclude<Gate, null>;
  sentNow?: number;
  cost?: number;
  /** Only the latest gate takes a decision. */
  live: boolean;
  onDecide: (g: Exclude<Gate, null>) => void;
  onSplit: (split: Split) => void;
}) {
  if (outcome === "now")
    return (
      <Decided ok>
        <span>Send to {n(recipients(s))} hotels</span> · {sentNow === FIRST ? `${FIRST} first` : "all at once"} · {n(paid ?? 0)} credits used
      </Decided>
    );
  if (outcome === "schedule")
    return (
      <Decided ok open={{ card: "campaign", label: "Open campaign" }}>
        <span>Scheduled</span> · {SCHEDULE_AT} · {plural(sendPrice().total, "credit")} when sent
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
  return <OpenGate s={s} onDecide={onDecide} onSplit={onSplit} />;
}

/**
 * "I understand 20 emails go out now": the live-send tick (AC-AG-G-06), on the footer's left beside the button it
 * unlocks, naming the exact count.
 */
function SendTick({ id, count, checked, onChange }: { id: string; count: number; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Field orientation="horizontal" className="w-auto">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <FieldLabel htmlFor={id} className="font-normal text-muted-foreground tabular-nums">
        I understand {n(count)} emails go out now
      </FieldLabel>
    </Field>
  );
}

function OpenGate({ s, onDecide, onSplit }: { s: RunState; onDecide: (g: Exclude<Gate, null>) => void; onSplit: (split: Split) => void }) {
  const sc = scopeOf(s);
  const balance = useCreditBalance();
  const [confirmed, setConfirmed] = useState(false);
  const id = useId();
  const to = recipients(s);
  const count = sendsFirst(s) ? FIRST : to;
  // Under the daily limit only part goes out now: the tick names that exact count (AC-AG-G-06).
  const now = Math.min(count, sendsLeftToday(s));
  const price = sendPrice();
  const cost = price.total;
  const short = cost > balance;
  const split = canSplit(s);
  return (
    <ActionCard
      title={`Ready to send to ${n(to)} hotels`}
      label={`Approval needed: send to ${to} hotels`}
      lead={<SendTick id={`${id}-ok`} count={now} checked={confirmed} onChange={setConfirmed} />}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => onDecide("draft")}>
            Keep as draft
          </Button>
          <Button size="sm" variant="outline" onClick={() => onDecide("schedule")}>
            <ClockIcon data-icon="inline-start" />
            Schedule for {SCHEDULE_SHORT}
          </Button>
          {/* The button says what happens with the option picked, like the agents it learns from (Claude, Apollo). */}
          <Button size="sm" onClick={() => onDecide("now")} disabled={!confirmed || short}>
            {split ? `Send to ${n(count)} now` : "Send now"}
          </Button>
        </>
      }
    >
      <Details
        rows={[
          ["To", `Hotels in ${sc.short}`],
          ["Emails", seqCount(s) === 3 ? "Day 1 now · I'll ask before each follow-up" : "1 email"],
          ["When", `Now, then ${SEND_WINDOW.charAt(0).toLowerCase()}${SEND_WINDOW.slice(1)}`],
          ["Credits", creditsLine(price)],
        ]}
      />
      {/* One pick, the same rows as the question cards (ApprovalCard): the recommended one carries the agent's reason
          after "Why:" (RecommendationCard, without its confidence meter). */}
      {split && (
        <GlideRows className="-mx-1">
          <RadioGroup
            aria-label="How many to send now"
            value={s.split}
            onValueChange={(v) => {
              onSplit(v as Split);
              setConfirmed(false); // a new count asks for the tick again
            }}
            className="gap-0"
          >
            <ChoiceRow
              id={`${id}-first`}
              value="first"
              title={`Send to ${FIRST} first`}
              recommended
              why={`A problem reaches ${FIRST} hotels, not ${n(to)}. If bounces stay low, I'll ask before the other ${n(to - FIRST)} go out.`}
            />
            <ChoiceRow id={`${id}-all`} value="all" title={`Send to all ${n(to)}`} detail="Faster, but every hotel gets it at once." />
          </RadioGroup>
        </GlideRows>
      )}
      {now < count && <LimitAlert now={now} later={to - now} />}
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </ActionCard>
  );
}

/** After the first 20: the rest is its own live send, with its own tick and price. */
export function RestCard({ s, outcome, onAnswer }: { s: RunState; outcome?: "yes" | "no"; onAnswer: (yes: boolean) => void }) {
  const left = recipients(s) - FIRST;
  const price = restPrice();
  const cost = price.total;
  const balance = useCreditBalance();
  const [confirmed, setConfirmed] = useState(false);
  const id = useId();
  if (outcome === "yes")
    return (
      <Decided ok>
        <span>Send to the other {n(left)}</span> · {plural(cost, "credit")} used
      </Decided>
    );
  if (outcome === "no") return <Decided ok={false}>The other {n(left)} not sent</Decided>;
  if (s.rest !== "ask") return null;
  const short = cost > balance;
  const now = Math.min(left, sendsLeftToday(s));
  return (
    <ActionCard
      title={`Send to the other ${n(left)}?`}
      label={`Approval needed: send to the other ${left}`}
      lead={<SendTick id={`${id}-ok`} count={now} checked={confirmed} onChange={setConfirmed} />}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => onAnswer(false)}>
            Not now
          </Button>
          <Button size="sm" onClick={() => onAnswer(true)} disabled={!confirmed || short}>
            Send to {n(left)}
          </Button>
        </>
      }
    >
      <Details rows={[["Credits", creditsLine(price)]]} />
      {now < left && <LimitAlert now={now} later={left - now} />}
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </ActionCard>
  );
}

/**
 * A follow-up the agent proposes once Day 1's results are in (designer 2026-11-26: the send approval covers Day 1
 * only, each follow-up needs its own OK). Who it goes to comes from Day 1's opens and clicks. Approve charges its send,
 * all or nothing (PATTERNS 9.18); short of credits, the card says so with Top up in place. "Edit first" opens the
 * email right in the card (subject and body, `{{company}}` filled per hotel); Approve sends what's there. After a
 * decision the card is one line with the way to the campaign.
 */
export function FollowUpCard({
  s,
  day,
  cost: paid,
  onDecide,
}: {
  s: RunState;
  day: FollowDay;
  cost?: number;
  onDecide: (yes: boolean, edit?: EmailEdit) => void;
}) {
  const at = FOLLOW_UP_AT[day];
  const when = `${at.date}, ${at.time}`;
  const campaigns = { card: "emails" as const, label: "Open emails" };
  if (s.fu[day] === "yes")
    return (
      <Decided ok open={campaigns}>
        <span>Day {day} approved</span>
        {s.fuEdit[day] && " · edited"} · {when} · {plural(paid ?? 0, "credit")} used
      </Decided>
    );
  if (s.fu[day] === "skip")
    return (
      <Decided ok={false} open={campaigns}>
        Day {day} skipped · not sent
      </Decided>
    );
  if (s.fu[day] !== "ask") return null;
  return <OpenFollowUp s={s} day={day} when={when} onDecide={onDecide} />;
}

/**
 * The proposal, after Beautiful UI's RecommendationCard (MIT): the title, what the agent would send and to whom with
 * the values set off, then the actions. Its "Alternatives" drawer is the editor here: "Edit first" slides the email
 * open in the card. No confidence meter (PATTERNS 9.7): the footer's left says what Approve costs instead.
 */
function OpenFollowUp({
  s,
  day,
  when,
  onDecide,
}: {
  s: RunState;
  day: FollowDay;
  when: string;
  onDecide: (yes: boolean, edit?: EmailEdit) => void;
}) {
  const balance = useCreditBalance();
  const cost = followPrice().total;
  const short = cost > balance;
  const id = useId();
  const original = emailsFor("{{company}}", { short: s.short, noPrice: s.noPrice, count: 3 })[day === 4 ? 1 : 2];
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(original.subject);
  const [body, setBody] = useState(original.body);
  const changed = subject.trim() !== original.subject || body.trim() !== original.body.trim();
  const who = day === 4 ? "who didn't open Day 1" : "who opened Day 1 but didn't click";
  return (
    <ActionCard
      title={`Send the Day ${day} follow-up?`}
      label={`Approval needed: Day ${day} follow-up`}
      lead={creditsCost(cost)}
      drawer={
        <CardDrawer open={editing}>
          <FieldGroup className="gap-3">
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
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => onDecide(false)}>
            Skip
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
            {editing ? "Hide email" : "Edit first"}
          </Button>
          <Button
            size="sm"
            onClick={() => onDecide(true, changed ? { subject: subject.trim() || original.subject, body } : undefined)}
            disabled={short}
          >
            Approve
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
        To <ValuePill>{n(followAudience(s, day))} hotels</ValuePill> {who}, on <ValuePill>{when}</ValuePill>
        {changed && " · edited"}
      </p>
      {!editing && (
        <p className="truncate text-sm">
          <span className="text-muted-foreground">Subject: </span>
          <span className="font-medium">{original.subject}</span>
        </p>
      )}
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </ActionCard>
  );
}

/**
 * The unlock question (PATTERNS 9.18 "Unlock ở chỗ cần dữ liệu"), docked above the composer like the other questions.
 * Unlocking charges at once, all or nothing; short of credits the option is disabled with Top up in place and comes
 * back by itself once the balance covers it. When the balance covers the unlock but not the send after it, the option
 * says so before the wall.
 */
export function UnlockAsk({
  s,
  step,
  onChoose,
  onOther,
}: {
  s: RunState;
  step?: { at: number; of: number };
  onChoose: (all: boolean, label: string) => void;
  onOther: (text: string) => void;
}) {
  // Rows unlocked or removed by hand in the list panel change the cost and the counts: re-render on them.
  useListEdits(s.startedAt);
  const balance = useCreditBalance();
  const cost = unlockCost(s);
  const short = cost > balance;
  const after = afterUnlock(s);
  const low = !short && balance - cost < after;
  return (
    <ChoiceShell
      title="Which emails should I use?"
      step={step}
      onPick={(o) => onChoose(o.value === "all", o.title)}
      onOther={onOther}
      className="animate-in fade-in slide-in-from-bottom-2 duration-300 ease-emphasized motion-reduce:animate-none"
      options={[
        {
          value: "all",
          title: `Unlock ${n(cost)} emails`,
          recommended: true,
          why: `All ${n(listTotal(s))} hotels can get your email, not just the ${n(unlockedNow(s))}.`,
          // An estimate before anything is spent (boss feedback 2026-11-26), with the balance right where the credits
          // get spent (designer 2026-11-26); short, the line below says it.
          detail: short ? (
            `About ${creditsCost(cost)}`
          ) : (
            <>
              About {creditsCost(cost)} · you have {n(balance)}
              {low && (
                <span className="block text-warning-soft-foreground">
                  After this you&apos;ll have {plural(balance - cost, "credit")}. Sending needs about {n(after)}.
                </span>
              )}
            </>
          ),
          blocked: short && (
            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="tabular-nums">Not enough credits. You have {n(balance)}.</span>
              <TopUpButton need={cost - balance} variant="outline" size="sm">
                Top up credits
              </TopUpButton>
            </span>
          ),
        },
        { value: "kept", title: `Only the ${n(unlockedNow(s))} already unlocked`, detail: "Free" },
      ]}
    />
  );
}

/** "Add hotels in Quy Nhon": the agent proposes with the count and the price; the user says yes or no. */
export function QuyNhonCard({ s, onAnswer }: { s: RunState; onAnswer: (add: boolean) => void }) {
  if (s.qn === "added")
    return (
      <Decided ok open={{ card: "list", label: "Open list" }}>
        <span>Added {QUY_NHON.email} Quy Nhon hotels</span> · {quyNhonPrice().total} credits used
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
      <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
        I found <ValuePill>{QUY_NHON.found} hotels</ValuePill> in Quy Nhon, <ValuePill>{QUY_NHON.email}</ValuePill> with an
        email. Day 1 goes out to them tomorrow, 9:00 AM GMT+7.
      </p>
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </ActionCard>
  );
}
