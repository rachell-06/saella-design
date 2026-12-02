"use client";

import { ClockIcon, LockIcon, MailIcon, ReplyIcon } from "lucide-react";
import { StatusBadge } from "@/components/saella/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AGENT_USER, CAMPAIGN_NAME, type EmailDraft, FIRST_REPLY, SEND_WINDOW, WITH_EMAIL, emailsFor, leadEmail, maskedEmail } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { ActionCard } from "./choice-card";
import { Decided, OpenLink } from "./gate-card";
import { type CardKind, type Points, type RunState, n, recipients, resultsIn, scopeOf, seqCount, stats } from "./run-model";
import { useOpenStep } from "./sequence-flow";
import { INLINE_TABLE } from "./agent-tables";
import { useNameFixes } from "./name-fixes";
import { isOpen, listCounts, readListEdits, scopeRows, useListEdits } from "./list-edits";
import { editedBody, useEmailEdits } from "./email-edits";

// What the agent made, as part of its message (Grok, designer 2026-12-02; was a card with an icon tile and a shadow):
// a bold title with a muted count, a short preview (a frameless table with thin row lines, or plain rows), and one
// text link, "Open … →": the whole object in the detail panel beside the chat on /agent (detail-panel.tsx). In the
// narrow chat and the dock the tables drop columns: container queries (@max-md).

type Head = {
  title: React.ReactNode;
  /** After the title, muted: "Hotels with email · 214". */
  count?: React.ReactNode;
  /** The detail panel's header line ("214 records · 38 unlocked · 176 locked"). */
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  kind: CardKind;
  /** The link's words: shows this object in the detail panel on /agent. */
  view: string;
  label: string;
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
          <h3 className="flex min-w-0 flex-1 items-center gap-2 text-base tabular-nums">
            <span className="truncate font-semibold">{title}</span>
            {count !== undefined && <span className="shrink-0 font-normal">· {count}</span>}
            {badge}
          </h3>
          {action && <div className="flex shrink-0">{action}</div>}
        </div>
        {meta && <p className="truncate text-sm text-subtle-foreground tabular-nums">{meta}</p>}
      </div>
      {children}
    </section>
  );
}

/** The header of each object, shared by its result in the thread and its panel. */
export function headOf(card: CardKind, s: RunState): Head {
  if (card === "list") {
    const lc = listCounts(s.startedAt, scopeOf(s), s.unlock === "all");
    return {
      kind: card,
      view: "Open list",
      label: "Hotels with email",
      title: "Hotels with email",
      count: n(lc.total),
      // No meta line (designer 2026-12-02): records / unlocked / locked / names to tidy was too much; the count says it.
    };
  }
  if (card === "emails")
    return {
      kind: card,
      view: "Open emails",
      label: "Emails",
      title: seqCount(s) === 3 ? "Email sequence" : "Email",
      count: seqCount(s) === 3 ? "3 emails" : "Day 1",
      meta: seqCount(s) === 3 ? "3 steps · 8 days" : "1 step · Day 1",
    };
  if (card === "campaign") {
    const cs = campaignStatus(s);
    return {
      kind: card,
      view: "Open campaign",
      label: "Campaign",
      title: CAMPAIGN_NAME,
      badge: <StatusBadge status={cs.status} label={cs.label} />,
      meta: `${n(recipients(s))} hotels · ${seqCount(s) === 3 ? "3 emails" : "1 email"}`,
    };
  }
  return {
    kind: card,
    view: "Open results",
    label: "Results",
    title: resultsIn(s) ? "First-hour results" : "Results so far",
    count: `${n(s.sent)} sent`,
    meta: `${n(s.sent)} sent`,
  };
}

export function ResultCardView({ card, s, onDraft }: { card: CardKind; s: RunState; onDraft: () => void }) {
  // The list's count follows the name changes, unlocks and removals made in the panel; the emails show a rewrite
  // accepted there.
  useNameFixes(s.startedAt);
  useEmailEdits(s.startedAt);
  useListEdits(s.startedAt);
  const head = headOf(card, s);
  const action = <OpenLink card={head.kind}>{head.view}</OpenLink>;
  if (card === "campaign")
    // One muted line instead of the key/value table: who, from which mailbox, when.
    return (
      <ResultShell
        label={head.label}
        title={head.title}
        badge={head.badge}
        meta={`${n(recipients(s))} hotels in ${scopeOf(s).short} · ${AGENT_USER.email} · ${SEND_WINDOW}`}
        action={action}
      />
    );
  return (
    <ResultShell label={head.label} title={head.title} count={head.count} action={action}>
      {card === "list" && <ListPreview s={s} />}
      {card === "emails" && <EmailRows s={s} />}
      {card === "results" && <ResultsPreview s={s} onDraft={onDraft} />}
    </ResultShell>
  );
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

/** The first three rows of the list, as a frameless table (Grok's inline table). */
function ListPreview({ s }: { s: RunState }) {
  const all = s.unlock === "all";
  // The first rows still on the list, as the panel shows them (list-edits.ts).
  const st = readListEdits(s.startedAt);
  const rows = scopeRows(scopeOf(s))
    .filter((r) => !st.removed.includes(r.id))
    .slice(0, 3);
  return (
    <Table className={INLINE_TABLE}>
      <TableHeader>
        <TableRow>
          <TableHead>Company</TableHead>
          <TableHead className="@max-md:hidden">City</TableHead>
          <TableHead>Email</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id} className="hover:bg-transparent">
            <TableCell className="font-medium @max-md:max-w-36 @max-md:truncate">{r.name}</TableCell>
            <TableCell className="@max-md:hidden">{r.city}</TableCell>
            <TableCell>
              <EmailCell r={r} open={isOpen(r, st, all)} quiet="text-foreground" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// ---------- the emails ----------

/** The sequence as written for one hotel, with the follow-ups the user edited before approving them and the rewrites
 *  accepted from the selection toolbar (email-edits.ts; `raw`: without those, the text they were made on). */
export function emailList(s: RunState, { raw = false }: { raw?: boolean } = {}): EmailDraft[] {
  const hotel = WITH_EMAIL[0].name;
  return emailsFor(hotel, { short: s.short, noPrice: s.noPrice, count: seqCount(s) }).map((e) => {
    const edit = e.day === "Day 4" ? s.fuEdit[4] : e.day === "Day 8" ? s.fuEdit[8] : undefined;
    const fill = (t: string) => t.replaceAll("{{company}}", hotel);
    const own = edit ? { ...e, subject: fill(edit.subject), body: fill(edit.body) } : e;
    return raw ? own : { ...own, body: editedBody(s.startedAt, e.day, own.body) };
  });
}

/** Who gets each follow-up, in the thread's short words ("Day 4 · if not opened · subject"). */
const IF_SHORT: Record<string, string> = { "Day 4": "if not opened", "Day 8": "if opened, no click" };

/**
 * The emails in the thread: one plain row each, "Day 1 · subject", the follow-ups with who gets them, split by thin
 * lines (was the dotted flowchart). A row opens that email in the detail panel.
 */
function EmailRows({ s }: { s: RunState }) {
  const openStep = useOpenStep();
  return (
    <ol aria-label="Emails in order" className="flex flex-col divide-y divide-border/60">
      {emailList(s).map((e, i) => (
        <li key={e.day} className="py-0.5">
          <Button
            variant="ghost"
            aria-label={`Open ${e.day}: ${e.subject}`}
            className="group/row -mx-2 h-auto w-[calc(100%+1rem)] justify-start gap-0 rounded-md px-2 py-2 text-left text-[15px] font-normal hover:bg-foreground/5 dark:hover:bg-foreground/5"
            onClick={() => openStep(i)}
          >
            <span className="shrink-0 font-medium">{e.day}</span>
            {IF_SHORT[e.day] && <span className="shrink-0">&nbsp;· {IF_SHORT[e.day]}</span>}
            <span className="min-w-0 truncate">&nbsp;· {e.subject}</span>
          </Button>
        </li>
      ))}
    </ol>
  );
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
}: {
  list: EmailDraft[];
  states?: React.ReactNode[];
  /** The line with who gets it and when. Off when the flowchart above already says it. */
  meta?: boolean;
  /** The step picked in the flowchart, marked and scrolled to. */
  selected?: number | null;
  /** Draws the body instead of plain text (the panel's selection toolbar). */
  body?: (i: number) => React.ReactNode;
}) {
  return (
    <ol aria-label="Emails in order" className="flex flex-col">
      {list.map((e, i) => (
        <li
          key={e.day}
          id={`seq-step-${i}`}
          className={cn(
            "grid scroll-mt-6 grid-cols-[4.5rem_minmax(0,1fr)] @max-md:grid-cols-[3.5rem_minmax(0,1fr)]",
            selected === i && "[&>div:last-child]:border-l-foreground"
          )}
        >
          <div className="flex flex-col py-3 pr-3 text-sm">
            <span className="font-medium">Step {i + 1}</span>
            <span className="text-muted-foreground">{e.day}</span>
          </div>
          <div className="flex min-w-0 gap-2.5 border-l py-3 pl-4">
            <MailIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              {meta && (
                <span className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                  {e.wait && <ClockIcon aria-hidden className="size-3.5" />}
                  <span>{e.wait ? `${e.wait} days after step ${i} · ${e.when.charAt(0).toLowerCase() + e.when.slice(1)}` : "To every hotel"}</span>
                  {states?.[i]}
                </span>
              )}
              <p className="font-medium">{e.subject}</p>
              {body?.(i) ?? <p className="whitespace-pre-line">{e.body}</p>}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------- the campaign ----------

export function campaignStatus(s: RunState): {
  status: "draft" | "scheduled" | "sending" | "sent" | "paused";
  label?: string;
} {
  if (s.gate === "now") {
    if (resultsIn(s)) return { status: "sent" };
    if (s.stopped) return { status: "paused" };
    if (s.rest === "ask") return { status: "paused", label: "Waiting for you" };
    if (s.rest === "no") return { status: "paused" };
    return { status: "sending" };
  }
  if (s.gate === "schedule") return { status: "scheduled" };
  return { status: "draft" };
}

// ---------- the results ----------

/** The reply to act on: who, when, what they said, and Draft a reply. */
export function ReplyRow({ s, onDraft, className }: { s: RunState; onDraft: () => void; className?: string }) {
  return (
    <article aria-label={`Reply from ${FIRST_REPLY.company}`} className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center gap-2">
        <ReplyIcon className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm">
          <span className="font-medium">{FIRST_REPLY.company}</span>
          <span className="text-subtle-foreground">
            {" "}
            · {FIRST_REPLY.from} · {FIRST_REPLY.after}
          </span>
        </p>
        {s.replySent ? (
          <Badge variant="success">Replied</Badge>
        ) : (
          !s.replyDraft && (
            <Button variant="outline" size="sm" onClick={onDraft}>
              Draft a reply
            </Button>
          )
        )}
      </div>
      <p className="line-clamp-2 text-sm">{FIRST_REPLY.text}</p>
    </article>
  );
}

/** Four numbers in a row and the first reply: enough to see how it went before opening the panel. */
function ResultsPreview({ s, onDraft }: { s: RunState; onDraft: () => void }) {
  const x = stats(s);
  const cells: [string, number][] = [
    ["Delivered", x.delivered],
    ["Opened", x.opened],
    ["Replied", x.replied],
    ["Bounced", x.bounced],
  ];
  return (
    <>
      <dl className="grid grid-cols-4 gap-x-4 gap-y-2 @max-md:grid-cols-2">
        {cells.map(([k, v]) => (
          <div key={k} className="flex flex-col">
            <dt className="text-sm text-subtle-foreground">{k}</dt>
            <dd className="text-base font-medium tabular-nums">{n(v)}</dd>
          </div>
        ))}
      </dl>
      {resultsIn(s) && <ReplyRow s={s} onDraft={onDraft} className="border-t border-border/60 pt-2" />}
    </>
  );
}

/** The agent's draft of an answer to the reply: dashed (an agent draft), Send reply, then one line. */
export function ReplyCard({ s, onSend }: { s: RunState; onSend: () => void }) {
  if (s.replySent)
    return (
      <Decided ok open={{ card: "results", label: "Open results" }}>
        Reply sent to {FIRST_REPLY.from.split(",")[0]}, {FIRST_REPLY.company}
      </Decided>
    );
  return (
    <ActionCard
      dashed
      label="Reply draft"
      title={
        <>
          To {FIRST_REPLY.from.split(",")[0]}
          <span className="font-normal text-subtle-foreground"> · {FIRST_REPLY.company}</span>
        </>
      }
      footer={<Button onClick={onSend}>Send reply</Button>}
    >
      <p className="text-sm whitespace-pre-line">{FIRST_REPLY.draft}</p>
    </ActionCard>
  );
}

/** Under a say line that changed something: one row naming the object, with the way to open it. */
export function PointsLine({ points, s }: { points: Points; s: RunState }) {
  if (points === "weekly")
    return (
      <div className="flex items-center gap-2 text-sm">
        <ClockIcon className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
        <span className="font-medium">Weekly report</span>
        <span className="min-w-0 truncate text-subtle-foreground">· Mondays, 8:00 AM GMT+7 · in Scheduled</span>
      </div>
    );
  const count = seqCount(s);
  const day1 = emailsFor(WITH_EMAIL[0].name, { short: s.short, noPrice: s.noPrice, count })[0];
  return (
    <div className="flex items-center gap-2 text-sm">
      <MailIcon className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
      <span className="shrink-0 font-medium">{count === 3 ? "3 emails" : "1 email"}</span>
      <span className="min-w-0 flex-1 truncate text-subtle-foreground">· Day 1: {day1.subject}</span>
      <OpenLink card="emails">Open emails</OpenLink>
    </div>
  );
}
