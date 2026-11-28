"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { DownloadIcon, ListXIcon, LockIcon, LockOpenIcon, ReplyIcon, SearchIcon, XIcon } from "lucide-react";
import { type UnlockAsk, UnlockDialog } from "@/components/features/unlock-dialog";
import { Hint } from "@/components/saella/hint";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { RateValue, rateKpi } from "@/components/saella/rate-meter";
import { SelectionBar } from "@/components/saella/selection-bar";
import { type RecipientStatus, StatusBadge } from "@/components/saella/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CAMPAIGN_NAME, FIRST_REPLY, type ListRow, SEND_WINDOW, SENDER, WITH_EMAIL, leadEmail, listRows, maskedEmail } from "@/lib/mock/agent-run";
import { readCreditBalance, spendCredits } from "@/lib/mock/credits";
import { cn } from "@/lib/utils";
import { closeAgentDetail } from "@/lib/mock/agent-status";
import { type Chip, DENSE, DIVIDER, FilterChips, FilterSelect, PAGE_SIZES, PANEL_TABLE, ROW_IN, type Sort, SortHead, TableFooterBar, rowDelay } from "./agent-tables";
import { isOpen, scopeRows, useListEdits } from "./list-edits";
import { NameFixesTable } from "./diff-table";
import { shownName, useNameFixes } from "./name-fixes";
import { EmailCell, SequenceSteps, campaignStatus, emailList, headOf } from "./result-cards";
import { STEP_EVENT, SequenceFlow, day1State, followState, takePendingStep } from "./sequence-flow";
import { saveEmailEdit, useEmailEdits } from "./email-edits";
import { SelectionActions } from "./selection-actions";
import { type CardKind, type RunState, n, recipients, resultsIn, scopeOf, seqCount, stats } from "./run-model";
import type { AgentRun } from "./use-agent-run";

// The detail panel on /agent (PATTERNS 9.19 "Chi tiết trong trang"): "Open …" on a result card shows that object in
// full here, on the right, and the chat moves to a narrow column on the left (the dock's width), still running. One
// object at a time; × brings the chat back to the centre. The header names the object with the card's meta line.

export function DetailPanel({
  card,
  run,
  lead,
}: {
  card: CardKind;
  run: AgentRun;
  lead?: React.ReactNode;
}) {
  const { s } = run;
  // The list's meta line counts the name changes still waiting and the rows unlocked or removed by hand: re-render
  // when they change.
  useNameFixes(s.startedAt);
  useListEdits(s.startedAt);
  const head = headOf(card, s);
  // × in the header, the chat's Expand, the card's own Open button (a toggle) or Esc closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[role=dialog]")) return;
      closeAgentDetail();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <section aria-label={head.label} className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        {lead}
        <h2 className="flex min-w-0 flex-1 items-center gap-2 pl-1 text-sm tabular-nums">
          <span className="shrink-0 font-medium">{head.title}</span>
          {head.badge}
          {head.meta && <span className="min-w-0 truncate text-muted-foreground">· {head.meta}</span>}
        </h2>
        {/* × closes this temporary panel and brings the chat back to the centre (designer 2026-11-27: no jump to
            another page from here; was "Open in CRM ↗"). */}
        <Hint label="Close">
          <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Close ${head.title}`} onClick={closeAgentDetail}>
            <XIcon />
          </Button>
        </Hint>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
          {card === "list" && <ListDetail s={s} />}
          {card === "emails" && <EmailsDetail s={s} />}
          {card === "campaign" && <CampaignDetail s={s} />}
          {card === "results" && <ResultsDetail run={run} />}
        </div>
      </div>
    </section>
  );
}

// ---------- the list ----------

type ListFilter = "all" | "open" | "locked";
type ListSort = "name" | "city";

/**
 * Every hotel with an email (after Beautiful UI's RecordsTable and FilterTable, MIT): the agent's name changes on top
 * for an OK, then chips for unlocked or locked with live counts, a dense table sortable by name and city, the email
 * masked until unlocked (PATTERNS 9.13).
 */
function ListDetail({ s }: { s: RunState }) {
  const sc = scopeOf(s);
  const fixes = useNameFixes(s.startedAt);
  const edits = useListEdits(s.startedAt);
  const all = s.unlock === "all";
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<ListFilter>("all");
  const [sort, setSort] = useState<Sort<ListSort>>(null);
  const [size, setSize] = useState(PAGE_SIZES[0]);
  const [page, setPage] = useState(0);
  // Selection by id: kept across pages, filters and search (PATTERNS 9.1); rows removed from the list drop out.
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [ask, setAsk] = useState<UnlockAsk | null>(null);
  const gone = new Set(edits.removed);
  const marked = scopeRows(sc)
    .filter((r) => !gone.has(r.id))
    .map((r) => ({ ...r, open: isOpen(r, edits, all), shown: shownName(r, fixes) }));
  const unlocked = marked.filter((r) => r.open).length;
  const chips: Chip<ListFilter>[] = [
    { key: "all", label: "All", count: marked.length },
    { key: "open", label: "Unlocked", count: unlocked, icon: LockOpenIcon },
    { key: "locked", label: "Locked", count: marked.length - unlocked, icon: LockIcon },
  ];
  // A chip whose rows are gone (everything unlocked since) falls back to All.
  const f = chips.find((c) => c.key === filter)!.count ? filter : "all";
  const term = q.trim().toLowerCase();
  const key = (r: (typeof marked)[number]) => (sort?.key === "city" ? r.city : r.shown);
  const ordered = sort ? [...marked].sort((a, b) => sort.dir * key(a).localeCompare(key(b))) : marked;
  const sorted = ordered.filter(
    (r) => (f === "all" || (f === "open") === r.open) && (!term || `${r.shown} ${r.name} ${r.city}`.toLowerCase().includes(term))
  );
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const p = Math.min(page, pages - 1);
  const shown = sorted.slice(p * size, p * size + size);

  const selected = ordered.filter((r) => picked.has(r.id));
  const locked = selected.filter((r) => !r.open);
  const pageAll = shown.length > 0 && shown.every((r) => picked.has(r.id));
  const pageSome = shown.some((r) => picked.has(r.id));
  const pick = (ids: string[], on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  const clear = () => setPicked(new Set());
  // The run's counts read this list (recipients, what "Unlock all" charges): it is set once sending starts, and while
  // the agent unlocks.
  const busy = s.work === "unlock" ? "Wait until the agent finishes unlocking" : s.sent > 0 || s.work === "send" || s.work === "retry" ? "Sending has started" : undefined;

  // Unlock the locked ones among the selection: 1 credit each, all or nothing, charged at once (PATTERNS 9.18). One
  // goes straight away; several are confirmed with the cost; short → Not enough credits, Top up in place, then the
  // confirm comes back.
  const unlock = () => {
    const ids = locked.map((r) => r.id);
    const cost = ids.length;
    if (!cost || busy) return;
    // Reads the live balance: a top-up may have happened since the ask.
    const run = () => {
      const now = readCreditBalance();
      if (!spendCredits(cost, { kind: "unlock", label: `Unlocked ${n(cost)} ${cost === 1 ? "company" : "companies"}` }))
        return setAsk({ kind: "short", cost, balance: now, then: details });
      edits.unlock(ids);
      clear();
      toast.success(cost === 1 ? `${locked[0].shown} unlocked` : `${n(cost)} hotels unlocked`, {
        description: `${n(now - cost)} credits left`,
      });
    };
    const details = { companies: cost, alreadyUnlocked: selected.length - cost, title: `Unlock ${n(cost)} hotels?`, onConfirm: run };
    const balance = readCreditBalance();
    if (cost > balance) return setAsk({ kind: "short", cost, balance, then: details });
    if (cost === 1) return run();
    setAsk({ kind: "confirm", cost, balance, ...details });
  };
  const remove = () => {
    if (busy) return;
    const ids = selected.map((r) => r.id);
    edits.remove(ids);
    clear();
    toast(ids.length === 1 ? `${selected[0].shown} removed from the list` : `${n(ids.length)} hotels removed from the list`, {
      action: { label: "Undo", onClick: () => edits.restore(ids) },
    });
  };
  // A CSV of the selected rows, in the table's order; locked emails stay masked (PATTERNS 9.13).
  const exportCsv = () => {
    const cell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = [["Company", "City", "Email"], ...selected.map((r) => [r.shown, r.city, r.open ? leadEmail(r) : maskedEmail(r)])];
    const blob = new Blob(["﻿" + lines.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hotels-with-email-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  const unlockHint = busy ?? (locked.length ? undefined : "Already unlocked");

  return (
    <div className="flex flex-col gap-4">
      <NameFixesTable run={s.startedAt} />
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <InputGroup className="h-7 w-64">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              aria-label="Search hotels"
              placeholder="Search hotels or cities"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
          </InputGroup>
          <FilterChips
            label="Filter by email"
            chips={chips}
            value={f}
            onChange={(v) => {
              setFilter(v);
              setPage(0);
            }}
          />
        </div>
        {/* The panel scrolls, not the table; fixed columns fit the panel and long cells truncate (PANEL_TABLE). */}
        <div className={PANEL_TABLE}>
          <Table aria-label="Hotels with email" className={cn(DENSE, "table-fixed")}>
            <TableHeader>
              <TableRow>
                <TableHead className={cn(DIVIDER, "w-10 pr-0 pl-3")}>
                  {shown.length > 0 && (
                    <Checkbox
                      aria-label="Select all hotels on this page"
                      checked={pageAll ? true : pageSome ? "indeterminate" : false}
                      onCheckedChange={(v) => pick(shown.map((r) => r.id), v === true)}
                    />
                  )}
                </TableHead>
                <SortHead label="Company" col="name" sort={sort} onSort={setSort} className={DIVIDER} />
                <SortHead label="City" col="city" sort={sort} onSort={setSort} className={cn(DIVIDER, "w-32")} />
                {/* No Status column: the lock beside a masked email already says locked or not (designer 2026-11-27). */}
                <TableHead className={cn(DIVIDER, "w-56")}>Email</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody key={f}>
              {shown.length ? (
                shown.map((r, i) => {
                  const on = picked.has(r.id);
                  const email = r.open ? leadEmail(r) : maskedEmail(r);
                  return (
                    <TableRow key={r.id} data-state={on ? "selected" : undefined} className={cn("hover:bg-transparent", ROW_IN)} style={rowDelay(i)}>
                      <TableCell className={cn(DIVIDER, "w-10 pr-0 pl-3")}>
                        <Checkbox aria-label={`Select ${r.shown}`} checked={on} onCheckedChange={(v) => pick([r.id], v === true)} />
                      </TableCell>
                      <TableCell className={cn(DIVIDER, "truncate font-medium")} title={r.shown}>
                        {r.shown}
                      </TableCell>
                      <TableCell className={cn(DIVIDER, "truncate text-muted-foreground")} title={r.city}>
                        {r.city}
                      </TableCell>
                      <TableCell className={cn(DIVIDER, "truncate")} title={email}>
                        <EmailCell r={r} open={r.open} />
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={4} className="py-10 text-center whitespace-normal text-muted-foreground">
                    No hotels match “{q.trim()}”.{" "}
                    <Button variant="link" className="h-auto p-0" onClick={() => setQ("")}>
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
              sorted.length > shown.length &&
              sorted.some((r) => !picked.has(r.id)) && (
                <Button variant="link" className="h-auto min-h-6 border-0 p-0 tabular-nums" onClick={() => pick(sorted.map((r) => r.id), true)}>
                  Select all {n(sorted.length)} matching
                </Button>
              )
            }
          />
        </div>
      </div>
      {/* The selection's actions float at the bottom of the panel while it scrolls (PATTERNS 9.1 SelectionBar). Unlock
          is the one solid button. */}
      {selected.length > 0 && (
        <div className="sticky bottom-4 z-20 flex justify-center">
          <SelectionBar count={selected.length} label="Selected hotels" onClear={clear}>
            <Hint label={unlockHint}>
              <span tabIndex={unlockHint ? 0 : undefined}>
                <Button size="sm" onClick={unlock} disabled={!!unlockHint}>
                  <LockIcon data-icon="inline-start" />
                  {locked.length && !busy ? `Unlock · ${n(locked.length)} ${locked.length === 1 ? "credit" : "credits"}` : "Unlock"}
                </Button>
              </span>
            </Hint>
            <Hint label={busy}>
              <span tabIndex={busy ? 0 : undefined}>
                <Button size="sm" variant="outline" onClick={remove} disabled={!!busy}>
                  <ListXIcon data-icon="inline-start" />
                  Remove from list
                </Button>
              </span>
            </Hint>
            <Button size="sm" variant="outline" onClick={exportCsv}>
              <DownloadIcon data-icon="inline-start" />
              Export
            </Button>
          </SelectionBar>
        </div>
      )}
      <UnlockDialog ask={ask} onOpenChange={(o) => !o && setAsk(null)} />
    </div>
  );
}

// ---------- the emails ----------

function EmailsDetail({ s }: { s: RunState }) {
  // A rewrite accepted from the selection toolbar shows at once (and in the thread's card).
  useEmailEdits(s.startedAt);
  const list = emailList(s);
  const raw = emailList(s, { raw: true });
  const flow = seqCount(s) === 3;
  const states = list.map((_, i) => (i === 0 ? day1State(s) : followState(s, i === 1 ? 4 : 8)));
  // A node picked in the thread's card opens this panel on that email.
  const [selected, setSelected] = useState<number | null>(() => takePendingStep());
  const pick = (i: number) => {
    setSelected(i);
    document.getElementById(`seq-step-${i}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  useEffect(() => {
    if (selected !== null) document.getElementById(`seq-step-${selected}`)?.scrollIntoView({ block: "start" });
    const onStep = (e: Event) => {
      takePendingStep();
      pick((e as CustomEvent<number>).detail);
    };
    window.addEventListener(STEP_EVENT, onStep);
    return () => window.removeEventListener(STEP_EVENT, onStep);
    // Only on opening: the step it opened on, then the ones picked in the thread's card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="flex flex-col gap-3">
      {/* The 3-email sequence as its flow (who gets each email, where each stands), then every email in full. */}
      {flow && <SequenceFlow s={s} selected={selected} onSelect={pick} />}
      <p className="text-sm text-muted-foreground">
        Shown as written for {WITH_EMAIL[0].name}. Each hotel gets its own name.
      </p>
      {/* Select words in an email: the agent's toolbar (selection-actions.tsx). */}
      <SelectionActions
        texts={list.map((e) => e.body)}
        names={list.map((e) => e.day)}
        onReplace={(i, body) => saveEmailEdit(s.startedAt, raw[i].day, raw[i].body, body)}
      >
        {(body) => (
          <div className="rounded-lg border px-4">
            <SequenceSteps list={list} full states={flow ? undefined : states} meta={!flow} selected={selected} body={body} />
          </div>
        )}
      </SelectionActions>
    </div>
  );
}

// ---------- the campaign ----------

function CampaignDetail({ s }: { s: RunState }) {
  const sc = scopeOf(s);
  const cs = campaignStatus(s);
  const x = stats(s);
  const list = emailList(s);
  const fields: [string, React.ReactNode][] = [
    ["Name", CAMPAIGN_NAME],
    ["Status", <StatusBadge key="st" status={cs.status} label={cs.label} />],
    ["Audience", `Hotels in ${sc.short} · ${n(recipients(s))} with email`],
    ["Sender", SENDER],
    ["Send window", SEND_WINDOW],
    ["Emails", seqCount(s) === 3 ? "3 steps · follow-ups each need your OK" : "1 email"],
  ];
  return (
    <>
      <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
        {fields.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 tabular-nums wrap-break-word">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="overflow-hidden rounded-lg border">
        <Table aria-label="Emails in this campaign">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Step</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Goes to</TableHead>
              <TableHead>Sent</TableHead>
              <TableHead>Opened</TableHead>
              <TableHead className="pr-4">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((e, i) => (
              <TableRow key={e.day} className="hover:bg-transparent">
                <TableCell className="pl-4">
                  <span className="font-medium">Step {i + 1}</span>
                  <span className="text-muted-foreground"> · {e.day}</span>
                </TableCell>
                <TableCell className="max-w-72 truncate">{e.subject}</TableCell>
                <TableCell className="text-muted-foreground">{e.who}</TableCell>
                <TableCell className="tabular-nums">{i === 0 && x.sent > 0 ? n(x.sent) : null}</TableCell>
                <TableCell>{i === 0 && <RateValue kind="open" part={x.opened} whole={x.delivered} />}</TableCell>
                <TableCell className="pr-4">{i === 0 ? day1State(s) : followState(s, i === 1 ? 4 : 8)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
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
  const sent = listRows(scopeOf(s))
    .filter((r) => s.unlock === "all" || r.email === "free")
    .slice(0, s.sent);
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

function ResultsDetail({ run }: { run: AgentRun }) {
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
  return (
    <>
      <KpiStrip>
        <KpiStripItem label="Sent" value={n(x.sent)} note={`of ${n(recipients(s))} hotels`} />
        <KpiStripItem label="Delivered" {...rateKpi("delivery", x.delivered, x.sent)} />
        <KpiStripItem label="Opened" {...rateKpi("open", x.opened, x.delivered)} />
        <KpiStripItem label="Clicked" {...rateKpi("click", x.clicked, x.delivered)} />
        <KpiStripItem label="Replied" {...rateKpi("reply", x.replied, x.delivered)} />
        <KpiStripItem label="Bounced" {...rateKpi("bounce", x.bounced, x.sent)} />
      </KpiStrip>
      <section aria-label="Replies" className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">Replies</h3>
        {resultsIn(s) ? (
          <div className="flex flex-col rounded-lg border">
            <article aria-label={`Reply from ${FIRST_REPLY.company}`} className="flex flex-col gap-1.5 p-4">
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
                    <Button variant="outline" size="sm" onClick={run.draftReply}>
                      Draft a reply
                    </Button>
                  )
                )}
              </div>
              <p className="text-sm">{FIRST_REPLY.text}</p>
            </article>
            {s.replyDraft && (
              <div className="flex flex-col gap-2 border-t p-4">
                <p className="text-sm text-muted-foreground">
                  {s.replySent ? "Sent" : "Draft · Send reply is in the chat"} · to {FIRST_REPLY.from.split(",")[0]}
                </p>
                <p className="rounded-lg border border-dashed p-3 text-sm whitespace-pre-line">{FIRST_REPLY.draft}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No replies yet. They show here as they come in.</p>
        )}
      </section>
      {rows.length > 0 && (
        <section aria-label="Recipients" className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Recipients</h3>
          <div className="flex flex-wrap items-center gap-2">
            <InputGroup className="h-7 w-64">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                aria-label="Search recipients"
                placeholder="Search hotels or emails"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(0);
                }}
              />
            </InputGroup>
            {/* Five outcomes: one Select with counts, not a row of chips (PATTERNS 9.1 "Bộ lọc gọn", 9.7), as the
                batch report's Recipients. */}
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
          {/* The panel scrolls, not the table (PANEL_TABLE), as the list. */}
          <div className={PANEL_TABLE}>
            <Table aria-label="Recipients" className={cn(DENSE, "table-fixed")}>
              <TableHeader>
                <TableRow>
                  <SortHead label="Company" col="name" sort={sort} onSort={setSort} className={DIVIDER} />
                  <TableHead className={cn(DIVIDER, "w-56")}>Email</TableHead>
                  <SortHead label="Status" col="status" sort={sort} onSort={setSort} className={cn(DIVIDER, "w-32")} />
                  <TableHead className={cn(DIVIDER, "w-36")}>Reply</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody key={f}>
                {shown.length ? (
                  shown.map((r, i) => (
                    <TableRow key={r.id} className={cn("hover:bg-transparent", ROW_IN)} style={rowDelay(i)}>
                      <TableCell className={cn(DIVIDER, "truncate font-medium")} title={r.name}>
                        {r.name}
                      </TableCell>
                      <TableCell className={cn(DIVIDER, "truncate text-muted-foreground tabular-nums")} title={r.email}>
                        {r.email}
                      </TableCell>
                      <TableCell className={DIVIDER}>
                        <StatusBadge status={OUTCOME[r.outcome].status} />
                      </TableCell>
                      <TableCell className={cn(DIVIDER, "truncate text-muted-foreground")}>{r.replied ? FIRST_REPLY.after : null}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={4} className="py-10 text-center whitespace-normal text-muted-foreground">
                      Nobody matches “{q.trim()}”.{" "}
                      <Button variant="link" className="h-auto p-0" onClick={() => setQ("")}>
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
        </section>
      )}
    </>
  );
}
