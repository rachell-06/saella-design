"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ChevronDownIcon, LockIcon, SearchIcon } from "lucide-react";
import { type UnlockAsk, UnlockDialog } from "@/components/features/unlock-dialog";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { RateValue, rateKpi } from "@/components/saella/rate-meter";
import { SelectionBar } from "@/components/saella/selection-bar";
import { type RecipientStatus, statusLabel } from "@/components/saella/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CAMPAIGN_NAME, FIRST_REPLY, type ListRow, SEND_WINDOW, SENDER, WITH_EMAIL, leadEmail } from "@/lib/mock/agent-run";
import { readCreditBalance, spendCredits } from "@/lib/mock/credits";
import { cn } from "@/lib/utils";
import { type Chip, FilterSelect, PAGE_SIZES, ROW_IN, type Sort, SortHead, TableFooterBar, rowDelay } from "./agent-tables";
import { isOpen, scopeRows, useListEdits } from "./list-edits";
import { Callout, DOC_TABLE, DOC_TABLE_FRAME, DocSection, ModalPage } from "./modal-page";
import { NAME_FIXES, shownName, useNameFixes } from "./name-fixes";
import { EmailCell, SequenceSteps, campaignStatus, emailList, headOf } from "./result-cards";
import { SequenceFlow, day1State, followState } from "./sequence-flow";
import { saveEmailEdit, useEmailEdits } from "./email-edits";
import { SelectionActions } from "./selection-actions";
import { type CardKind, type RunState, batchRows, n, resultsIn, scopeOf, stats } from "./run-model";
import type { AgentRun } from "./use-agent-run";

// What "Open … →" shows, inside the result modal (result-modal.tsx; PATTERNS 9.19 "Mở kết quả", boss 2026-12-02): a
// document page per object, read with full focus. Neutral colours only, at most one primary action per view; the
// rest is a quiet line or a collapsed section. The pill and title come from the card's own head (headOf).

export function DetailView({ card, run }: { card: CardKind; run: AgentRun }) {
  const { s } = run;
  // The list's counts follow the names kept and the rows unlocked by hand: re-render when they change.
  useNameFixes(s.startedAt);
  useListEdits(s.startedAt);
  const pill = headOf(card, s).title;
  if (card === "list") return <ListDetail s={s} pill={pill} />;
  if (card === "emails") return <EmailsDetail s={s} pill={pill} />;
  if (card === "campaign") return <CampaignDetail s={s} pill={pill} />;
  return <ResultsDetail run={run} pill={pill} />;
}

/** Sending has started (or the agent is unlocking): the list's names and rows stay as they are. */
const listBusy = (s: RunState) =>
  s.sent > 0 || s.work === "send" ? "Sending has started" : undefined;

// ---------- the list ----------

type ListSort = "name" | "city";

/** A quiet text action beside a sentence ("Keep registry names"): grey, underlined, no button chrome. */
const QUIET_LINK =
  "h-auto rounded-sm border-0 p-0 text-base font-normal text-muted-foreground underline underline-offset-4 hover:text-foreground";

/**
 * Every hotel with an email: one line on the names the agent tidied (the names behind a fold), a search when the list
 * is long, then the table, the email masked until unlocked (PATTERNS 9.13). Only locked rows can be picked, and the one
 * action is Unlock, shown while some are picked.
 */
function ListDetail({ s, pill }: { s: RunState; pill: React.ReactNode }) {
  const sc = scopeOf(s);
  const fixes = useNameFixes(s.startedAt);
  const edits = useListEdits(s.startedAt);
  // The batches sent were unlocked at Send.
  const all = false;
  const sentIds = new Set([...(s.sizes.length ? batchRows(s, 1) : []), ...(s.sizes.length > 1 ? batchRows(s, 2) : [])].map((r) => r.id));
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort<ListSort>>(null);
  const [size, setSize] = useState(PAGE_SIZES[0]);
  const [page, setPage] = useState(0);
  // Selection by id: kept across pages and search (PATTERNS 9.1).
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [ask, setAsk] = useState<UnlockAsk | null>(null);
  const gone = new Set(edits.removed);
  const marked = scopeRows(sc)
    .filter((r) => !gone.has(r.id))
    .map((r) => ({ ...r, open: isOpen(r, edits, all) || sentIds.has(r.id), shown: shownName(r, fixes) }));
  const unlocked = marked.filter((r) => r.open).length;
  const lockedCount = marked.length - unlocked;
  const term = q.trim().toLowerCase();
  const key = (r: (typeof marked)[number]) => (sort?.key === "city" ? r.city : r.shown);
  const ordered = sort ? [...marked].sort((a, b) => sort.dir * key(a).localeCompare(key(b))) : marked;
  const sorted = ordered.filter((r) => !term || `${r.shown} ${r.name} ${r.city}`.toLowerCase().includes(term));
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const p = Math.min(page, pages - 1);
  const shown = sorted.slice(p * size, p * size + size);

  // The run's counts read this list (recipients, what "Unlock all" charges): it is set once sending starts, and while
  // the agent unlocks. Then nothing can be picked.
  const busy = listBusy(s);
  const canPick = !busy && lockedCount > 0;
  const selected = canPick ? ordered.filter((r) => !r.open && picked.has(r.id)) : [];
  const pageLocked = shown.filter((r) => !r.open);
  const pageAll = pageLocked.length > 0 && pageLocked.every((r) => picked.has(r.id));
  const pageSome = pageLocked.some((r) => picked.has(r.id));
  const matchLocked = sorted.filter((r) => !r.open);
  const pick = (ids: string[], on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  const clear = () => setPicked(new Set());

  // Unlock the picked rows: 1 credit each, all or nothing, charged at once (PATTERNS 9.18). One goes straight away;
  // several are confirmed with the cost; short → Not enough credits, Top up in place, then the confirm comes back.
  const unlock = () => {
    const ids = selected.map((r) => r.id);
    const cost = ids.length;
    if (!cost || busy) return;
    // Reads the live balance: a top-up may have happened since the ask.
    const run = () => {
      const now = readCreditBalance();
      if (!spendCredits(cost, { kind: "unlock", label: `Unlocked ${n(cost)} ${cost === 1 ? "company" : "companies"}` }))
        return setAsk({ kind: "short", cost, balance: now, then: details });
      edits.unlock(ids);
      clear();
      toast.success(cost === 1 ? `${selected[0].shown} unlocked` : `${n(cost)} hotels unlocked`, {
        description: `${n(now - cost)} credits left`,
      });
    };
    const details = { companies: cost, alreadyUnlocked: 0, title: `Unlock ${n(cost)} hotels?`, onConfirm: run };
    const balance = readCreditBalance();
    if (cost > balance) return setAsk({ kind: "short", cost, balance, then: details });
    if (cost === 1) return run();
    setAsk({ kind: "confirm", cost, balance, ...details });
  };

  const cols = canPick ? 4 : 3;
  return (
    <ModalPage
      pill={pill}
      title={`${n(marked.length)} hotels with email`}
      description={
        lockedCount
          ? `Hotels in ${sc.short} with an email address. ${n(unlocked)} unlocked, ${n(lockedCount)} still locked.`
          : `Hotels in ${sc.short} with an email address. Every email is unlocked.`
      }
    >
      <NameNote s={s} />
      <div className="flex flex-col gap-4">
        {/* A search only where scanning by eye stops working. */}
        {marked.length > PAGE_SIZES[1] && (
          <InputGroup className="h-10 w-full max-w-80">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              aria-label="Search hotels"
              placeholder="Search hotels or cities"
              className="text-base"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
          </InputGroup>
        )}
        <div className={DOC_TABLE_FRAME}>
          <Table aria-label="Hotels with email" className={cn(DOC_TABLE, "table-fixed")}>
            <TableHeader>
              <TableRow>
                {canPick && (
                  <TableHead className="w-12 pr-0">
                    {pageLocked.length > 0 && (
                      <Checkbox
                        aria-label="Select the locked hotels on this page"
                        checked={pageAll ? true : pageSome ? "indeterminate" : false}
                        onCheckedChange={(v) => pick(pageLocked.map((r) => r.id), v === true)}
                      />
                    )}
                  </TableHead>
                )}
                <SortHead label="Hotel" col="name" sort={sort} onSort={setSort} />
                <SortHead label="City" col="city" sort={sort} onSort={setSort} className="w-44" />
                <TableHead className="w-80">Email</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.length ? (
                shown.map((r, i) => {
                  const email = r.open ? leadEmail(r) : undefined;
                  return (
                    <TableRow key={r.id} className={ROW_IN} style={rowDelay(i)}>
                      {canPick && (
                        <TableCell className="w-12 pr-0">
                          {!r.open && <Checkbox aria-label={`Select ${r.shown}`} checked={picked.has(r.id)} onCheckedChange={(v) => pick([r.id], v === true)} />}
                        </TableCell>
                      )}
                      <TableCell className="truncate" title={r.shown}>
                        {r.shown}
                      </TableCell>
                      <TableCell className="truncate" title={r.city}>
                        {r.city}
                      </TableCell>
                      <TableCell className="truncate" title={email}>
                        <EmailCell r={r} open={r.open} />
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={cols} className="py-10 text-center whitespace-normal text-muted-foreground">
                    No hotels match “{q.trim()}”.{" "}
                    <Button variant="link" className={QUIET_LINK} onClick={() => setQ("")}>
                      Clear search
                    </Button>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <TableFooterBar
            total={sorted.length}
            page={p}
            size={size}
            noun="hotels"
            onPage={setPage}
            onSize={(k) => {
              setSize(k);
              setPage(0);
            }}
            extra={
              // PATTERNS 9.1: the header checkbox takes this page; with the page taken and more on other pages, every match.
              pageAll &&
              matchLocked.length > pageLocked.length &&
              matchLocked.some((r) => !picked.has(r.id)) && (
                <Button variant="link" className={cn(QUIET_LINK, "text-sm")} onClick={() => pick(matchLocked.map((r) => r.id), true)}>
                  Select all {n(matchLocked.length)} locked
                </Button>
              )
            }
          />
        </div>
      </div>
      {/* The one action, only while locked rows are picked; it floats at the bottom of the page while it scrolls. */}
      {selected.length > 0 && (
        <div className="sticky bottom-6 z-20 -mt-6 flex justify-center">
          <SelectionBar count={selected.length} label="Selected hotels" onClear={clear}>
            <Button size="sm" onClick={unlock}>
              <LockIcon data-icon="inline-start" />
              Unlock {n(selected.length)} · {n(selected.length)} {selected.length === 1 ? "credit" : "credits"}
            </Button>
          </SelectionBar>
        </div>
      )}
      <UnlockDialog ask={ask} onOpenChange={(o) => !o && setAsk(null)} />
    </ModalPage>
  );
}

/**
 * The agent's name tidy as one note (boss 2026-12-02; was a red/green diff table with a checkbox per row and Apply):
 * the cleaner names are used by default, "Keep registry names" undoes it, and the names sit behind a fold as a plain
 * two-column table. Fixed once sending starts.
 */
function NameNote({ s }: { s: RunState }) {
  const fx = useNameFixes(s.startedAt);
  const [open, setOpen] = useState(false);
  const k = NAME_FIXES.length;
  if (!k) return null;
  const sent = !!listBusy(s);
  const tidy = fx.status === "applied";
  const names = `${k} hotel ${k === 1 ? "name" : "names"}`;
  return (
    <Callout title={`${names} in the registry look messy.`}>
      <p>
        {tidy
          ? sent
            ? "I used the cleaner names in your emails."
            : "I'll use the cleaner names in your emails."
          : sent
            ? "Your emails used the registry names as written."
            : "Your emails will use the registry names as written."}{" "}
        {!listBusy(s) && (
          <Button variant="link" className={QUIET_LINK} onClick={tidy ? fx.dismiss : fx.apply}>
            {tidy ? "Keep registry names" : "Use the cleaner names"}
          </Button>
        )}
      </p>
      <Collapsible open={open} onOpenChange={setOpen} className="mt-2 flex flex-col gap-3">
        <CollapsibleTrigger asChild>
          <Button variant="link" className={cn(QUIET_LINK, "gap-1 self-start no-underline hover:underline")}>
            {open ? "Hide the names" : `Show the ${k} names`}
            <ChevronDownIcon aria-hidden data-icon="inline-end" className={cn("transition-transform", open && "rotate-180")} />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className={cn(DOC_TABLE_FRAME, "bg-background")}>
            <Table aria-label="Hotel names" className={DOC_TABLE}>
              <TableHeader>
                <TableRow>
                  <TableHead>In the registry</TableHead>
                  <TableHead>In your emails</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {NAME_FIXES.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="max-w-0 truncate" title={f.from}>
                      {f.from}
                    </TableCell>
                    <TableCell className="max-w-0 truncate" title={f.to}>
                      {f.to}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Callout>
  );
}

// ---------- the emails ----------

function EmailsDetail({ s, pill }: { s: RunState; pill: React.ReactNode }) {
  // A rewrite accepted from the selection toolbar shows at once (and in the thread's card).
  useEmailEdits(s.startedAt);
  const list = emailList(s);
  const raw = emailList(s, { raw: true });
  const flow = true;
  const states = list.map((_, i) => (i === 0 ? day1State(s) : followState(s)));
  // A node picked in the flowchart: marked and scrolled to.
  const [selected, setSelected] = useState<number | null>(null);
  const pick = (i: number) => {
    setSelected(i);
    document.getElementById(`seq-step-${i}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  return (
    <ModalPage
      pill={pill}
      title={pill}
      description={`3 emails over 8 days, shown as written for ${WITH_EMAIL[0].name}. Each hotel gets its own name.`}
    >
      {/* The 3-email sequence as its flow (who gets each email, where each stands), then every email in full. */}
      {flow && <SequenceFlow s={s} selected={selected} onSelect={pick} />}
      {/* Select words in an email: the agent's toolbar (selection-actions.tsx). */}
      <SelectionActions
        texts={list.map((e) => e.body)}
        names={list.map((e) => e.day)}
        onReplace={(i, body) => saveEmailEdit(s.startedAt, raw[i].day, raw[i].body, body)}
      >
        {(body) => (
          <div className="rounded-xl border px-6">
            <SequenceSteps
              list={list}
              states={flow ? undefined : states}
              meta={!flow}
              selected={selected}
              body={body}
              // Email 1 can't change once it has gone out (it can again for the next batch's review).
              locked={s.step !== "review" && campaignStatus(s).status !== "draft" ? [0] : []}
              onSave={(i, subject, text) => saveEmailEdit(s.startedAt, raw[i].day, raw[i].body, text, { base: raw[i].subject, value: subject })}
            />
          </div>
        )}
      </SelectionActions>
    </ModalPage>
  );
}

// ---------- the campaign ----------

function CampaignDetail({ s, pill }: { s: RunState; pill: React.ReactNode }) {
  const sc = scopeOf(s);
  const cs = campaignStatus(s);
  const x = stats(s);
  const list = emailList(s);
  const status = cs.label ?? statusLabel(cs.status);
  const sent = x.sent > 0;
  const fields: [string, string][] = [
    ["Status", status],
    ["Audience", `Hotels in ${sc.short} · ${n(s.sizes.reduce((a, b) => a + b, 0) || s.edit.first)} so far`],
    ["Sender", SENDER],
    ["Send window", SEND_WINDOW],
    ["Emails", "3 steps · follow-ups go out on their own, stop when a hotel replies"],
  ];
  return (
    <ModalPage pill={pill} title={CAMPAIGN_NAME} description={`The campaign behind your emails, to hotels in ${sc.short}.`}>
      <dl className="flex flex-col divide-y rounded-xl border">
        {fields.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[10rem_minmax(0,1fr)] gap-4 px-4 py-3.5">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 tabular-nums wrap-break-word">{v}</dd>
          </div>
        ))}
      </dl>
      <DocSection title="Emails">
        <div className={DOC_TABLE_FRAME}>
          <Table aria-label="Emails in this campaign" className={DOC_TABLE}>
            <TableHeader>
              <TableRow>
                <TableHead>Step</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Goes to</TableHead>
                {/* Sent and Opened only once something went out: no columns of empty cells. */}
                {sent && <TableHead>Sent</TableHead>}
                {sent && <TableHead>Opened</TableHead>}
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((e, i) => (
                <TableRow key={e.day}>
                  <TableCell>
                    Step {i + 1} · {e.day}
                  </TableCell>
                  <TableCell className="max-w-72 truncate" title={e.subject}>
                    {e.subject}
                  </TableCell>
                  <TableCell>{e.who}</TableCell>
                  {sent && <TableCell className="tabular-nums">{i === 0 ? n(x.sent) : null}</TableCell>}
                  {sent && <TableCell>{i === 0 && <RateValue kind="open" part={x.opened} whole={x.delivered} />}</TableCell>}
                  <TableCell>{i === 0 ? day1State(s) : followState(s)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DocSection>
    </ModalPage>
  );
}

// ---------- the results ----------

type Outcome = "bounced" | "delivered" | "opened" | "clicked";
type ResultRow = { id: string; name: string; email: string; outcome: Outcome; replied: boolean };
type ResultFilter = "all" | "opened" | "unopened" | "clicked" | "replied" | "bounced";
type ResultSort = "name" | "status";

const OUTCOME: Record<Outcome, { status: RecipientStatus; rank: number }> = {
  bounced: { status: "recipient-bounced", rank: 0 },
  delivered: { status: "recipient-delivered", rank: 1 },
  opened: { status: "recipient-opened", rank: 2 },
  clicked: { status: "recipient-clicked", rank: 3 },
};

const FILTER_LABEL: Record<ResultFilter, string> = {
  all: "Everyone",
  opened: "Opened",
  unopened: "Didn't open",
  clicked: "Clicked",
  replied: "Replied",
  bounced: "Bounced",
};
const FILTER_TEST: Record<ResultFilter, (r: ResultRow) => boolean> = {
  all: () => true,
  opened: (r) => r.outcome === "opened" || r.outcome === "clicked",
  unopened: (r) => r.outcome === "delivered",
  clicked: (r) => r.outcome === "clicked",
  replied: (r) => r.replied,
  bounced: (r) => r.outcome === "bounced",
};

/** A stable shuffle key, so who opened or bounced never changes between renders. */
const hash = (t: string) => {
  let x = 2166136261;
  for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619);
  return x >>> 0;
};

/**
 * Who got Day 1 and what each one did, spread over the hotels so every count equals stats() (the KPI strip above):
 * the first `sent` recipients in list order; `bounced` of them bounced, `opened` opened, `clicked` of those clicked;
 * the hotel that replied (FIRST_REPLY) is one of the openers. Deterministic.
 */
function resultRows(s: RunState, name: (r: ListRow) => string): ResultRow[] {
  const x = stats(s);
  const sent = [...batchRows(s, 1), ...(s.sizes.length > 1 ? batchRows(s, 2) : [])].slice(0, s.sent);
  const replier = x.replied ? sent.find((r) => r.name === FIRST_REPLY.company) : undefined;
  const pool = sent.filter((r) => r !== replier).sort((a, b) => hash(a.id) - hash(b.id));
  const bounced = new Set(pool.slice(0, x.bounced));
  const openers = [...(replier ? [replier] : []), ...pool.slice(x.bounced)].slice(0, x.opened);
  const opened = new Set(openers);
  const clicked = new Set(openers.filter((r) => r !== replier).slice(0, x.clicked));
  return sent.map((r) => ({
    id: r.id,
    name: name(r),
    email: leadEmail(r),
    outcome: bounced.has(r) ? "bounced" : clicked.has(r) ? "clicked" : opened.has(r) ? "opened" : "delivered",
    replied: r === replier,
  }));
}

function ResultsDetail({ run, pill }: { run: AgentRun; pill: React.ReactNode }) {
  const { s } = run;
  const x = stats(s);
  const fixes = useNameFixes(s.startedAt);
  const rows = resultRows(s, (r) => shownName(r, fixes));
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [sort, setSort] = useState<Sort<ResultSort>>(null);
  const [size, setSize] = useState(PAGE_SIZES[0]);
  const [page, setPage] = useState(0);
  const chips: Chip<ResultFilter>[] = (Object.keys(FILTER_TEST) as ResultFilter[]).map((k) => ({
    key: k,
    label: FILTER_LABEL[k],
    count: rows.filter(FILTER_TEST[k]).length,
  }));
  const f = chips.find((c) => c.key === filter)!.count ? filter : "all";
  const term = q.trim().toLowerCase();
  const found = rows.filter((r) => FILTER_TEST[f](r) && (!term || `${r.name} ${r.email}`.toLowerCase().includes(term)));
  const sorted = sort
    ? [...found].sort((a, b) => sort.dir * (sort.key === "name" ? a.name.localeCompare(b.name) : OUTCOME[a.outcome].rank - OUTCOME[b.outcome].rank))
    : found;
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const p = Math.min(page, pages - 1);
  const shown = sorted.slice(p * size, p * size + size);
  const to = FIRST_REPLY.from.split(",")[0];
  return (
    <ModalPage pill={pill} title={pill} description={`Email 1 went to ${n(x.sent)} hotels. Here is what they did.`}>
      <KpiStrip>
        <KpiStripItem label="Sent" value={n(x.sent)} note="hotels" />
        <KpiStripItem label="Delivered" {...rateKpi("delivery", x.delivered, x.sent)} />
        <KpiStripItem label="Opened" {...rateKpi("open", x.opened, x.delivered)} />
        <KpiStripItem label="Clicked" {...rateKpi("click", x.clicked, x.delivered)} />
        <KpiStripItem label="Replied" {...rateKpi("reply", x.replied, x.delivered)} />
        <KpiStripItem label="Bounced" {...rateKpi("bounce", x.bounced, x.sent)} />
      </KpiStrip>
      <DocSection title="Replies">
        {resultsIn(s) ? (
          <>
            <article aria-label={`Reply from ${FIRST_REPLY.company}`} className="flex flex-col gap-2 rounded-xl border p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="min-w-0 flex-1">
                  <span className="font-semibold">{FIRST_REPLY.company}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {FIRST_REPLY.from} · {FIRST_REPLY.after}
                  </span>
                </p>
                {s.replySent ? (
                  <span className="text-muted-foreground">You replied</span>
                ) : (
                  !s.replyDraft && (
                    <Button variant="outline" size="sm" onClick={run.reviewReply}>
                      Review reply
                    </Button>
                  )
                )}
              </div>
              <p>{FIRST_REPLY.text}</p>
            </article>
            {s.replyDraft && (
              <Callout title={s.replySent ? `Your reply to ${to}` : `Draft reply to ${to}`}>
                <p className="whitespace-pre-line">{FIRST_REPLY.draft}</p>
                {!s.replySent && <p className="mt-2 text-muted-foreground">Send it from the chat.</p>}
              </Callout>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">No replies yet. They show here as they come in.</p>
        )}
      </DocSection>
      {rows.length > 0 && (
        <DocSection title="Recipients">
          <div className="flex flex-wrap items-center gap-2">
            {rows.length > PAGE_SIZES[1] && (
              <InputGroup className="h-10 w-full max-w-80">
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  aria-label="Search recipients"
                  placeholder="Search hotels or emails"
                  className="text-base"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(0);
                  }}
                />
              </InputGroup>
            )}
            {/* Five outcomes: one Select with counts (PATTERNS 9.1 "Bộ lọc gọn", 9.7). */}
            <FilterSelect
              label="Filter by what they did"
              chips={chips}
              value={f}
              onChange={(v) => {
                setFilter(v);
                setPage(0);
              }}
            />
          </div>
          <div className={DOC_TABLE_FRAME}>
            <Table aria-label="Recipients" className={cn(DOC_TABLE, "table-fixed")}>
              <TableHeader>
                <TableRow>
                  <SortHead label="Hotel" col="name" sort={sort} onSort={setSort} />
                  <TableHead className="w-80">Email</TableHead>
                  {/* Plain words, no coloured badges (boss 2026-12-02). */}
                  <SortHead label="Status" col="status" sort={sort} onSort={setSort} className="w-36" />
                  <TableHead className="w-36">Reply</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody key={f}>
                {shown.length ? (
                  shown.map((r, i) => (
                    <TableRow key={r.id} className={ROW_IN} style={rowDelay(i)}>
                      <TableCell className="truncate" title={r.name}>
                        {r.name}
                      </TableCell>
                      <TableCell className="truncate tabular-nums" title={r.email}>
                        {r.email}
                      </TableCell>
                      <TableCell>{statusLabel(OUTCOME[r.outcome].status)}</TableCell>
                      <TableCell className="truncate">{r.replied ? FIRST_REPLY.after : null}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center whitespace-normal text-muted-foreground">
                      Nobody matches “{q.trim()}”.{" "}
                      <Button variant="link" className={QUIET_LINK} onClick={() => setQ("")}>
                        Clear search
                      </Button>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TableFooterBar
              total={sorted.length}
              page={p}
              size={size}
              noun="recipients"
              onPage={setPage}
              onSize={(k) => {
                setSize(k);
                setPage(0);
              }}
            />
          </div>
        </DocSection>
      )}
    </ModalPage>
  );
}
