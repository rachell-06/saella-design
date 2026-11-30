"use client";

import { BuildingIcon, ChartColumnIcon, ClockIcon, LockIcon, MailIcon, MegaphoneIcon, ReplyIcon } from "lucide-react";
import { StatusBadge } from "@/components/saella/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  CAMPAIGN_NAME,
  type EmailDraft,
  FIRST_REPLY,
  OPEN,
  SEND_WINDOW,
  SENDER,
  WITH_EMAIL,
  emailsFor,
  leadEmail,
  maskedEmail,
} from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { ActionCard } from "./choice-card";
import { Decided, OpenLink } from "./gate-card";
import { type CardKind, type Points, type RunState, n, recipients, resultsIn, scopeOf, seqCount, stats } from "./run-model";
import { SequenceFlow } from "./sequence-flow";
import { DENSE, DIVIDER } from "./agent-tables";
import { pendingFixes, useNameFixes } from "./name-fixes";
import { isOpen, listCounts, readListEdits, scopeRows, useListEdits } from "./list-edits";
import { editedBody, useEmailEdits } from "./email-edits";

// What the agent made, one card per object (Salesgear copilot): an icon tile, the title, a muted meta line
// ("214 records · 38 unlocked"), a short preview, and one action, "Open …": the whole object in the detail panel on
// the left of /agent, the chat narrowed to the right (detail-panel.tsx). In the narrow chat and the dock the cards
// drop columns: container queries (@max-md).

type Head = {
  icon: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  kind: CardKind;
  /** The card's button: shows this object in the detail panel on /agent. */
  view: string;
  /** The real page, from the detail panel's header. */
  open: { href: string; label: string };
  label: string;
};

/** The shell every result card shares: the only cards with a soft shadow and `rounded-xl` (Apollo, designer 2026-11-27),
 *  because they open something; cards that ask for an OK stay flat with a hairline. One
 *  action at the foot: "Open …" shows the object in full in the detail panel on the left of /agent (PATTERNS 9.19). */
function ResultCard({ head, children }: { head: Head; children?: React.ReactNode }) {
  return (
    <ResultShell {...head} footer={<OpenLink card={head.kind}>{head.view}</OpenLink>}>
      {children}
    </ResultShell>
  );
}

/** The result card's frame, for any object the agent made or found (the outreach run's cards, a Leads session's
 *  companies): the icon tile, the title with its number, the muted meta line, the preview, one action at the foot. */
export function ResultShell({
  icon: Icon,
  title,
  meta,
  badge,
  label,
  footer,
  children,
}: Pick<Head, "icon" | "title" | "meta" | "badge" | "label"> & { footer?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-card transition-[translate,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-raise motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <header className="flex items-start gap-3 p-3">
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg border text-muted-foreground">
          <Icon className="size-4" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="flex min-w-0 items-center gap-2 text-sm font-medium tabular-nums">
            <span className="truncate">{title}</span>
            {badge}
          </h3>
          {meta && <p className="truncate text-sm text-muted-foreground tabular-nums">{meta}</p>}
        </div>
      </header>
      {children && <div className="border-t">{children}</div>}
      {footer && <footer className="border-t px-3 py-2.5">{footer}</footer>}
    </section>
  );
}

/** The header of each object, shared by its card and its panel. */
export function headOf(card: CardKind, s: RunState): Head {
  const sc = scopeOf(s);
  if (card === "list") {
    // The registry names the agent would tidy for the emails, until answered on the list (diff-table.tsx).
    const fix = pendingFixes(s.startedAt);
    const lc = listCounts(s.startedAt, sc, s.unlock === "all");
    return {
      icon: BuildingIcon,
      kind: card,
      view: "Open list",
      label: "Hotels with email",
      title: "Hotels with email",
      // Counts after the user's own unlocks and removals in the list panel (list-edits.ts).
      meta: `${n(lc.total)} records · ${lc.locked === 0 ? "all unlocked" : `${n(lc.open)} unlocked · ${n(lc.locked)} locked`}${fix ? ` · ${fix} names to tidy` : ""}`,
      open: { href: OPEN.crm, label: "Open in Leads" },
    };
  }
  if (card === "emails")
    return {
      icon: MailIcon,
      kind: card,
      view: "Open emails",
      label: "Emails",
      title: seqCount(s) === 3 ? "Email sequence" : "Email",
      meta: seqCount(s) === 3 ? "3 steps · 8 days" : "1 step · Day 1",
      open: { href: OPEN.campaigns, label: "Open in Campaigns" },
    };
  if (card === "campaign") {
    const cs = campaignStatus(s);
    return {
      icon: MegaphoneIcon,
      kind: card,
      view: "Open campaign",
      label: "Campaign",
      title: CAMPAIGN_NAME,
      badge: <StatusBadge status={cs.status} label={cs.label} />,
      meta: `${n(recipients(s))} hotels · ${seqCount(s) === 3 ? "3 emails" : "1 email"}`,
      open: { href: OPEN.campaigns, label: "Open in Campaigns" },
    };
  }
  return {
    icon: ChartColumnIcon,
    kind: card,
    view: "Open results",
    label: "Results",
    title: resultsIn(s) ? "First-hour results" : "Results so far",
    meta: `${n(s.sent)} sent`,
    open: { href: OPEN.report, label: "Open report" },
  };
}

export function ResultCardView({ card, s, onDraft }: { card: CardKind; s: RunState; onDraft: () => void }) {
  // The list's meta line counts the name changes still waiting: re-render when they're answered.
  useNameFixes(s.startedAt);
  // The emails show a rewrite accepted in the panel.
  useEmailEdits(s.startedAt);
  // The list's counts and preview follow the rows unlocked or removed in the panel.
  useListEdits(s.startedAt);
  const head = headOf(card, s);
  if (card === "list")
    return (
      <ResultCard head={head}>
        <ListPreview s={s} />
      </ResultCard>
    );
  if (card === "emails")
    return (
      <ResultCard head={head}>
        {/* The 3-email sequence branches by opens and clicks: shown as its flow (Beautiful UI's Flowchart). */}
        {seqCount(s) === 3 ? (
          <SequenceFlow s={s} compact />
        ) : (
          <div className="px-3">
            <SequenceSteps list={emailList(s)} />
          </div>
        )}
      </ResultCard>
    );
  if (card === "campaign")
    return (
      <ResultCard head={head}>
        <CampaignFields s={s} className="px-3 py-2.5" />
      </ResultCard>
    );
  return (
    <ResultCard head={head}>
      <ResultsPreview s={s} onDraft={onDraft} />
    </ResultCard>
  );
}

// ---------- the list ----------

export function EmailCell({ r, open }: { r: { name: string }; open: boolean }) {
  if (open) return <span className="tabular-nums">{leadEmail(r)}</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-muted-foreground tabular-nums">
      <LockIcon className="size-3.5" aria-label="Locked" />
      {maskedEmail(r)}
    </span>
  );
}

/** Three rows of the list, as a mini table (Salesgear's "live table" preview), dense with thin column lines as the
 *  panel's table (after Beautiful UI's RecordsTable, MIT). */
function ListPreview({ s }: { s: RunState }) {
  const all = s.unlock === "all";
  // The first rows still on the list, as the panel shows them (list-edits.ts).
  const st = readListEdits(s.startedAt);
  const rows = scopeRows(scopeOf(s))
    .filter((r) => !st.removed.includes(r.id))
    .slice(0, 3);
  return (
    <Table className={cn(DENSE, "[&_th]:h-8 [&_td]:py-1.5")}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(DIVIDER, "pl-3")}>Company</TableHead>
          <TableHead className={cn(DIVIDER, "@max-md:hidden")}>City</TableHead>
          <TableHead className={cn(DIVIDER, "pr-3")}>Email</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id} className="hover:bg-transparent">
            <TableCell className={cn(DIVIDER, "pl-3 font-medium @max-md:max-w-36 @max-md:truncate")}>{r.name}</TableCell>
            <TableCell className={cn(DIVIDER, "text-muted-foreground @max-md:hidden")}>{r.city}</TableCell>
            <TableCell className={cn(DIVIDER, "pr-3")}>
              <EmailCell r={r} open={isOpen(r, st, all)} />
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

const bodyText = (body: string) =>
  body
    .split("\n")
    .filter((l) => l.trim() && !/^hello/i.test(l.trim()))
    .join(" ");

/**
 * The step timeline (Salesgear): "Step 1 / Day 1" on the left, a thin vertical rule, then the email icon, the subject
 * in bold and the body. In the card the body is two lines; in the panel it's whole, with who gets each step.
 */
export function SequenceSteps({
  list,
  full = false,
  states,
  meta = true,
  selected,
  body,
}: {
  list: EmailDraft[];
  full?: boolean;
  states?: React.ReactNode[];
  /** Full: the line with who gets it and when. Off when the flowchart above already says it. */
  meta?: boolean;
  /** Full: the step picked in the flowchart, marked and scrolled to. */
  selected?: number | null;
  /** Full: draws the body instead of plain text (the panel's selection toolbar). */
  body?: (i: number) => React.ReactNode;
}) {
  return (
    <ol aria-label="Emails in order" className="flex flex-col">
      {list.map((e, i) => (
        <li
          key={e.day}
          id={full ? `seq-step-${i}` : undefined}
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
              {full && meta && (
                <span className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                  {e.wait && <ClockIcon aria-hidden className="size-3.5" />}
                  <span>{e.wait ? `${e.wait} days after step ${i} · ${e.when.charAt(0).toLowerCase() + e.when.slice(1)}` : "To every hotel"}</span>
                  {states?.[i]}
                </span>
              )}
              <p className={cn("font-medium", !full && "truncate")}>{e.subject}</p>
              {full ? (body?.(i) ?? <p className="whitespace-pre-line">{e.body}</p>) : <p className="line-clamp-2 text-muted-foreground">{bodyText(e.body)}</p>}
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

export function CampaignFields({ s, className }: { s: RunState; className?: string }) {
  const sc = scopeOf(s);
  const fields: [string, string][] = [
    ["Audience", `Hotels in ${sc.short} · ${n(recipients(s))} with email`],
    ["Sender", SENDER],
    ["Send window", SEND_WINDOW],
  ];
  return (
    <dl className={cn("grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm", className)}>
      {fields.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 truncate">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------- the results ----------

/** The reply to act on: who, when, what they said, and Draft a reply. */
export function ReplyRow({ s, onDraft, className }: { s: RunState; onDraft: () => void; className?: string }) {
  return (
    <article aria-label={`Reply from ${FIRST_REPLY.company}`} className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center gap-2">
        <ReplyIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm">
          <span className="font-medium">{FIRST_REPLY.company}</span>
          <span className="text-muted-foreground">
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
      {/* The four numbers as Records Table's footer row (after Beautiful UI, MIT): cells split by thin lines. */}
      <dl className="grid grid-cols-4 divide-x divide-border/50 @max-md:grid-cols-2 @max-md:divide-x-0">
        {cells.map(([k, v]) => (
          <div key={k} className="flex flex-col px-3 py-2.5">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="text-base font-medium tabular-nums">{n(v)}</dd>
          </div>
        ))}
      </dl>
      {resultsIn(s) && <ReplyRow s={s} onDraft={onDraft} className="border-t px-3 py-2.5" />}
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
          <span className="font-normal text-muted-foreground"> · {FIRST_REPLY.company}</span>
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
      <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
        <ClockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="font-medium">Weekly report</span>
        <span className="min-w-0 truncate text-muted-foreground">· Mondays, 8:00 AM GMT+7 · in Scheduled</span>
      </div>
    );
  const count = seqCount(s);
  const day1 = emailsFor(WITH_EMAIL[0].name, { short: s.short, noPrice: s.noPrice, count })[0];
  return (
    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
      <MailIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="shrink-0 font-medium">{count === 3 ? "3 emails" : "1 email"}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">· Day 1: {day1.subject}</span>
      <OpenLink card="emails">Open emails</OpenLink>
    </div>
  );
}
