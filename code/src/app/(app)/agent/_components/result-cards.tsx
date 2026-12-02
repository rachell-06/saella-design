"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, ClockIcon, ListIcon, LockIcon, MailIcon, PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CAMPAIGN_NAME, type EmailDraft, FIRST_REPLY, WITH_EMAIL, emailsFor, leadEmail, maskedEmail } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { AGENT_MSG, BUBBLE_SECTION, SystemRow } from "./choice-card";
import { CHIP_LINK, DecidedBox, INLINE_LINK, OpenLink, useShowCard } from "./gate-card";
import { type CardKind, type Entry, type Points, type RunState, n, resultsIn, scopeOf } from "./run-model";
import { listCounts } from "./list-edits";
import { editedBody, editedSubject, editedWho } from "./email-edits";

// What the agent made and what it reports (boss 2026-12-02: the chat isn't an analytics tool): the objects open in full
// in the result modal (result-modal.tsx, detail-panel.tsx) from a word in the thread ("See list", "Edit email",
// "Details"); the thread itself only carries the agent's updates (step 4) and the reply it drafted, in their bubble.

type Head = {
  /** The modal's pill. */
  title: React.ReactNode;
  /** The checklist line in the thread: the object in bold ("Hotels"), then what came of it ("214 with email"). */
  object: string;
  result: string;
  kind: CardKind;
  /** The link's words: shows this object in the result modal. */
  view: string;
};

/**
 * The frame every result shares, for any object the agent made or found (the outreach run's results, a Leads session's
 * companies, a page answer's table): no border, fill or shadow, so it reads as the agent's words. A title line with
 * `action`, the text link that opens it, at its right; an optional muted line; the preview.
 */
export function ResultShell({
  title,
  count,
  badge,
  meta,
  label,
  action,
  children,
}: {
  title: React.ReactNode;
  count?: React.ReactNode;
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  label: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-2">
      {/* The link that opens it sits at the right of the title line (designer 2026-12-02), not under the preview. */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3">
          <h3 className="flex min-w-0 flex-1 items-center gap-2 text-[15px] tabular-nums">
            <span className="truncate font-semibold">{title}</span>
            {count !== undefined && <span className="shrink-0 font-normal">· {count}</span>}
            {badge}
          </h3>
          {action && <div className="flex shrink-0">{action}</div>}
        </div>
        {meta && <p className="truncate text-[15px] text-subtle-foreground tabular-nums">{meta}</p>}
      </div>
      {children}
    </section>
  );
}

/** The header of each object, shared by its line in the thread and its modal. */
export function headOf(card: CardKind, s: RunState): Head {
  if (card === "list") return { kind: card, view: "Open list", title: "Hotels with email", object: "Hotels", result: `${n(listCounts(s.startedAt, scopeOf(s), false).total)} with email` };
  if (card === "emails") return { kind: card, view: "Open emails", title: "Email sequence", object: "Emails", result: "3-email sequence" };
  if (card === "campaign") return { kind: card, view: "Open campaign", title: CAMPAIGN_NAME, object: "Campaign", result: campaignStatus(s).status };
  return { kind: card, view: "Open results", title: "Results so far", object: "Email 1", result: `sent to ${n(s.sent)} hotels` };
}

// ---------- the list ----------

/** `quiet`: the masked email's tone (the thread's secondary grey; the panel keeps its own). */
export function EmailCell({ r, open, quiet = "text-muted-foreground" }: { r: { name: string }; open: boolean; quiet?: string }) {
  if (open) return <span className="tabular-nums">{leadEmail(r)}</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 tabular-nums", quiet)}>
      <LockIcon className="size-3.5" aria-label="Locked" />
      {maskedEmail(r)}
    </span>
  );
}

// ---------- the emails ----------

/** The sequence as written for one hotel, with the rewrites accepted from the selection toolbar (email-edits.ts; `raw`:
 *  without those, the text they were made on). `subjectB`: the subject the next batch uses (it got more opens). */
export function emailList(s: RunState, { raw = false, subjectB = s.batch > 1 }: { raw?: boolean; subjectB?: boolean } = {}): EmailDraft[] {
  const hotel = WITH_EMAIL[0].name;
  return emailsFor(hotel, { short: s.short, noPrice: s.noPrice, product: s.brief?.product, subjectB }).map((e) =>
    raw ? e : { ...e, who: editedWho(s.startedAt, e.day, e.who), subject: editedSubject(s.startedAt, e.day, e.subject), body: editedBody(s.startedAt, e.day, e.body) }
  );
}

/** The emails as one recipient gets them: their hotel's name and their contact's (`null`: "Hi team"). */
export function emailFor(s: RunState, name: string, greet: string | null, subjectB?: boolean): EmailDraft[] {
  const hotel = WITH_EMAIL[0].name;
  const fill = (t: string) => t.replaceAll(hotel, name).replace(/^Hi [^,\n]+,/, `Hi ${greet ?? "team"},`);
  return emailList(s, { subjectB }).map((e) => ({ ...e, subject: fill(e.subject), body: fill(e.body) }));
}

/**
 * Every email in full in the detail panel (Salesgear's step timeline): "Step 1 / Day 1" on the left, a thin vertical
 * rule, then the email icon, who gets it and when, the subject in bold and the body.
 */
export function SequenceSteps({
  list,
  states,
  meta = true,
  selected,
  body,
  onSave,
  locked = [],
  editing: editingProp,
  onEditingChange,
}: {
  list: EmailDraft[];
  states?: React.ReactNode[];
  /** The line with who gets it and when. Off when the flowchart above already says it. */
  meta?: boolean;
  /** The step picked in the flowchart, marked and scrolled to. */
  selected?: number | null;
  /** Draws the body instead of plain text (the panel's selection toolbar). */
  body?: (i: number) => React.ReactNode;
  /** Edit on each email (the result modal, designer 2026-12-02): subject and body in place, Save / Cancel. */
  onSave?: (i: number, subject: string, body: string) => void;
  /** Emails already sent: no Edit on them. */
  locked?: number[];
  /** Which email is open for editing, when the caller holds it (the flowchart's nodes open one too). */
  editing?: number | null;
  onEditingChange?: (i: number | null) => void;
}) {
  const [own, setOwn] = useState<number | null>(null);
  const editing = editingProp !== undefined ? editingProp : own;
  const setEditing = (i: number | null) => (onEditingChange ? onEditingChange(i) : setOwn(i));
  return (
    <ol aria-label="Emails in order" className="flex flex-col">
      {list.map((e, i) => (
        <li
          key={e.day}
          id={`seq-step-${i}`}
          className={cn(
            // One block per email, a hairline between them (designer 2026-12-02: the steps ran into each other).
            "grid scroll-mt-6 grid-cols-[4.5rem_minmax(0,1fr)] border-t first:border-t-0 @max-md:grid-cols-[3.5rem_minmax(0,1fr)]",
            selected === i && "[&>div:last-child]:border-l-foreground"
          )}
        >
          <div className="flex flex-col py-5 pr-3 text-[15px]">
            <span className="font-medium">Step {i + 1}</span>
            <span className="text-muted-foreground">{e.day}</span>
          </div>
          <div className="flex min-w-0 gap-2.5 border-l py-5 pl-4">
            <MailIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="flex min-w-0 flex-1 flex-col gap-2 text-[15px]">
              {meta && (
                <span className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                  {e.wait && <ClockIcon aria-hidden className="size-3.5" />}
                  <span>{e.wait ? `${e.wait} days after step ${i} · ${e.when.charAt(0).toLowerCase() + e.when.slice(1)}` : "To every hotel"}</span>
                  {states?.[i]}
                </span>
              )}
              {editing === i && onSave ? (
                <EmailEditor email={e} onCancel={() => setEditing(null)} onSave={(sub, b) => (onSave(i, sub, b), setEditing(null))} />
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <p className="min-w-0 flex-1 font-semibold">{e.subject}</p>
                    {onSave && editing === null && !locked.includes(i) && (
                      <Button variant="outline" size="sm" className="-mt-1 shrink-0" onClick={() => setEditing(i)}>
                        <PencilIcon data-icon="inline-start" />
                        Edit
                      </Button>
                    )}
                  </div>
                  {body?.(i) ?? <p className="whitespace-pre-line">{e.body}</p>}
                </>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** One email being edited in the modal: its subject and body, Save (only when something changed) and Cancel. */
function EmailEditor({ email, onSave, onCancel }: { email: EmailDraft; onSave: (subject: string, body: string) => void; onCancel: () => void }) {
  const [subject, setSubject] = useState(email.subject);
  const [body, setBody] = useState(email.body);
  const changed = subject.trim() !== email.subject || body !== email.body;
  return (
    <div className="flex flex-col gap-2">
      <Input aria-label={`${email.day} subject`} value={subject} onChange={(ev) => setSubject(ev.target.value)} className="text-[15px] font-medium md:text-[15px]" autoFocus />
      <Textarea aria-label={`${email.day} body`} value={body} onChange={(ev) => setBody(ev.target.value)} className="min-h-56 text-[15px] leading-relaxed md:text-[15px]" />
      <div className="flex gap-2">
        <Button size="sm" disabled={!changed || !subject.trim() || !body.trim()} onClick={() => onSave(subject.trim(), body)}>
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

// ---------- the campaign ----------

export function campaignStatus(s: RunState): { status: "draft" | "sending" | "sent" | "paused"; label?: string } {
  if (s.work === "send") return { status: s.stopped || s.halt ? "paused" : "sending" };
  if (resultsIn(s)) return { status: "sent" };
  if (s.step === "review") return { status: "draft", label: "Waiting for your OK" };
  return { status: "draft" };
}

// ---------- the results ----------

/**
 * The agent's draft of an answer to the reply, opened from "Review reply": a section at the bottom of the update's
 * bubble (designer 2026-12-02: one area). Who it goes to, their words quoted, the draft on white with a dashed edge (an
 * agent draft), capped with a fade and "Show full reply" when long; Send reply and Edit (the draft becomes editable in
 * place). Once sent (`sent`) the draft stays as it went, the buttons give way to a quiet "✓ Sent".
 */
function ReplyDraft({ sent, onSend }: { sent: boolean; onSend: () => void }) {
  const [full, setFull] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(FIRST_REPLY.draft);
  const [long, setLong] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) setLong(el.scrollHeight > el.clientHeight + 1);
  }, []);
  return (
    <section aria-label="Reply draft" data-wide className={BUBBLE_SECTION}>
      <blockquote className="border-l-2 border-foreground/15 pl-3 text-[15px] text-muted-foreground">{FIRST_REPLY.text}</blockquote>
      <div className="flex flex-col gap-1.5 rounded-xl border border-dashed border-foreground/20 bg-card px-4 py-3">
        {editing && !sent ? (
          <Textarea aria-label="Your reply" value={text} onChange={(ev) => setText(ev.target.value)} className="min-h-40 text-[15px] md:text-[15px]" autoFocus />
        ) : (
          <p
            ref={ref}
            className={cn(
              "text-[15px] whitespace-pre-line",
              !full && "max-h-24 overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
            )}
          >
            {text}
          </p>
        )}
        {(!editing || sent) && (long || full) && (
          <Button variant="link" className={cn(INLINE_LINK, "self-start text-[15px]")} onClick={() => setFull((v) => !v)} aria-expanded={full}>
            {full ? "Show less" : "Show full reply"}
          </Button>
        )}
      </div>
      {sent ? (
        // Green: it went out (designer 2026-12-02). success-soft-foreground reads ≥4.5:1 on the bubble in both themes.
        <p className="flex items-center gap-1.5 text-sm font-medium text-success-soft-foreground">
          <CheckIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={2.5} />
          Sent
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onSend}>
            Send reply
          </Button>
          {!editing && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * An update of step 4 (storyboard 2026-12-02): its time as a centred system row ("Tue 17:00"), then the message as one
 * bubble. Info has no button ("Details" opens the results); a message that needs the user has its one button (Review
 * reply) in the bubble, and the draft opens in the same bubble. Done ("Reply sent…") is a system row with a check.
 * Only Saella orange is an accent: the one button.
 */
export function UpdateView({
  e,
  s,
  onReview,
  onSendReply,
}: {
  e: Extract<Entry, { t: "update" }>;
  s: RunState;
  onReview: () => void;
  onSendReply: () => void;
}) {
  const show = useShowCard();
  if (e.tone === "success")
    return (
      <SystemRow>
        <span>{e.time}</span>
        <span aria-hidden>·</span>
        <CheckIcon aria-hidden className="size-3.5 shrink-0" />
        <span>{e.text}</span>
      </SystemRow>
    );
  return (
    <>
      <SystemRow>{e.time}</SystemRow>
      <div className={AGENT_MSG}>
        {e.tone === "action" ? (
          <p>
            <span className="font-semibold">{e.lead}</span>: {e.text}
          </p>
        ) : (
          <p className="text-pretty tabular-nums">{e.text}</p>
        )}
        {/* "Details" as a small pill under the words, like Grok's sources (designer 2026-12-02, option 1). */}
        {e.tone !== "action" && e.details && (
          <Button
            variant="outline"
            size="sm"
            className={cn(CHIP_LINK, "self-start")}
            onClick={() => show("results")}
          >
            <ListIcon data-icon="inline-start" />
            Details
          </Button>
        )}
        {e.email && (
          <DecidedBox icon={MailIcon} title={`Email ${e.email.step}`} meta={e.email.meta} label="Open emails" onClick={() => show("emails")} />
        )}
        {e.reply && !s.replyDraft && (
          <Button size="sm" className="self-start" onClick={onReview}>
            Review reply
          </Button>
        )}
        {e.reply && s.replyDraft && <ReplyDraft sent={s.replySent} onSend={onSendReply} />}
      </div>
    </>
  );
}

/** Under a say line that changed the emails: one row naming them, with the way to open them. */
export function PointsLine({ s }: { points: Points; s: RunState }) {
  const day1 = emailList(s)[0];
  return (
    <div className="flex items-center gap-2 text-[15px]">
      <MailIcon className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
      <span className="shrink-0 font-medium">3 emails</span>
      <span className="min-w-0 flex-1 truncate text-subtle-foreground">· Email 1: {day1.subject}</span>
      <OpenLink card="emails">Open emails</OpenLink>
    </div>
  );
}
