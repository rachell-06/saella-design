"use client";

// Deliverability, Clicks and Recipients tabs of the batch report (live app components/email/report/*).

import { SCROLL_CARD_TABLE } from "@/lib/scroll";
import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileSpreadsheetIcon, SearchIcon } from "lucide-react";
import { formatDateTime, rate } from "@/lib/mock/campaigns";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { RateCell, rateKpi } from "@/components/saella/rate-meter";
import { type RecipientStatus, StatusBadge } from "@/components/saella/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { type DomainStat, type RecipientEvent, type ReportBatch, domainStats, linkStats, recipientRows } from "@/lib/mock/batches";
import { exportToast } from "./export";
import { INTENTS, type ReplyIntent, type ReplyRow, withReplies } from "@/lib/mock/replies";

const n = (x: number) => x.toLocaleString("en-US");

// ---------------------------------------------------------------------------------------------------------------
// Deliverability: results by recipient domain (AC-EC-O-06).

// Table cells split by thin vertical lines, the last column none (Leads / Studio Admin, PATTERNS 9.16).
const divider = "border-r border-border/50 last:border-r-0";

// Sortable by every number (AC-EC-O-06; live app DeliverabilityTab sorts each column, rates by rate).
type DomainSort = "sends" | "delivery" | "bounce" | "open" | "click" | "unsub";
const DOMAIN_SORT: Record<DomainSort, (d: DomainStat) => number> = {
  sends: (d) => d.sends,
  delivery: (d) => (d.sends ? d.delivered / d.sends : 0),
  bounce: (d) => (d.sends ? d.bounced / d.sends : 0),
  open: (d) => (d.delivered ? d.opened / d.delivered : 0),
  click: (d) => (d.delivered ? d.clicked / d.delivered : 0),
  unsub: (d) => (d.delivered ? d.unsubscribed / d.delivered : 0),
};

export function DeliverabilityTab({ batch }: { batch: ReportBatch }) {
  const rows = useMemo(() => recipientRows(batch), [batch]);
  const domains = useMemo(() => domainStats(rows), [rows]);
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState<DomainSort>("sends");
  const met = batch.metrics!;
  const complaint = rate(met.complaints, met.delivered);
  const sorted = [...domains].sort((a, b) => DOMAIN_SORT[sort](b) - DOMAIN_SORT[sort](a));
  const shown = all ? sorted : sorted.slice(0, 12);
  const head = (key: DomainSort, label: string) => (
    <SortHead label={label} active={sort === key} onClick={() => setSort(key)} className={divider} />
  );

  return (
    <div className="flex flex-col gap-6">
      <KpiStrip>
        {/* Same wording as the Overview tab (rateKpi); the pause level is in the bounce tooltip. */}
        <KpiStripItem label="Delivery rate" {...rateKpi("delivery", met.delivered, batch.sent)} />
        <KpiStripItem label="Bounce rate" {...rateKpi("bounce", met.bounces, batch.sent)} />
        <KpiStripItem
          label="Spam complaints"
          value={complaint?.text}
          muted={complaint?.lowSample}
          note={met.delivered ? `${n(met.complaints)}/${n(met.delivered)} delivered` : undefined}
          detail="Sending pauses at 2 complaints and 0.3% over 7 days."
        />
      </KpiStrip>

      {domains.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No results by domain yet</EmptyTitle>
            <EmptyDescription>Domains show up here once emails are delivered or bounce.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
      <div className={cn("overflow-hidden rounded-card border", SCROLL_CARD_TABLE)}>
        <Table aria-label="Results by recipient domain">
          <TableHeader>
            <TableRow>
              <TableHead className={divider}>Domain</TableHead>
              {head("sends", "Sent")}
              {head("delivery", "Delivered")}
              {head("bounce", "Bounced")}
              {head("open", "Opened")}
              {head("click", "Clicked")}
              {head("unsub", "Unsubscribed")}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((d) => (
              <TableRow key={d.domain}>
                <TableCell className={cn(divider, "font-medium")}>{d.domain}</TableCell>
                <TableCell className={cn(divider, "tabular-nums")}>{n(d.sends)}</TableCell>
                <RateCell className={divider} kind="delivery" part={d.delivered} whole={d.sends} />
                <RateCell className={divider} kind="bounce" part={d.bounced} whole={d.sends} />
                <RateCell className={divider} kind="open" part={d.opened} whole={d.delivered} />
                <RateCell className={divider} kind="click" part={d.clicked} whole={d.delivered} />
                <RateCell className={divider} kind="unsub" part={d.unsubscribed} whole={d.delivered} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {domains.length > shown.length && (
          <div className="border-t px-2 py-1">
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setAll(true)}>
              Show all {domains.length} domains
            </Button>
          </div>
        )}
      </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Clicks: every link, sortable by clicks (AC-EC-O-04), exportable (AC-EC-X-01).

export function ClicksTab({ batch, fileBase }: { batch: ReportBatch; fileBase: string }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"totalClicks" | "uniqueClicks">("totalClicks");
  const met = batch.metrics!;
  const links = useMemo(() => linkStats(batch), [batch]);
  const q = query.trim().toLowerCase();
  const shown = links.filter((l) => !q || l.url.toLowerCase().includes(q)).sort((a, b) => b[sort] - a[sort]);

  return (
    <div className="flex flex-col gap-6">
      <KpiStrip>
        <KpiStripItem label="Click rate" {...rateKpi("click", met.clicks, met.delivered)} />
        <KpiStripItem label="Total clicks" value={n(met.totalClicks)} />
      </KpiStrip>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <InputGroup className="w-80">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput type="search" aria-label="Filter by URL" placeholder="Filter by URL" value={query} onChange={(e) => setQuery(e.target.value)} />
        </InputGroup>
        <Button variant="outline" disabled={links.length === 0} onClick={() => exportToast("link clicks", `${fileBase}-links`)}>
          <FileSpreadsheetIcon data-icon="inline-start" />
          Export links
        </Button>
      </div>

      {shown.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{links.length === 0 ? "No links in this email" : "No links match"}</EmptyTitle>
            <EmptyDescription>{links.length === 0 ? "Add a link to the template to measure clicks." : "Try part of the address instead."}</EmptyDescription>
          </EmptyHeader>
          {links.length > 0 && (
            <EmptyContent>
              <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                Clear filter
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <div className={cn("overflow-hidden rounded-card border", SCROLL_CARD_TABLE)}>
          <Table aria-label="Link performance">
            <TableHeader>
              <TableRow>
                <TableHead className={divider}>Link</TableHead>
                <SortHead label="Unique clicks" active={sort === "uniqueClicks"} onClick={() => setSort("uniqueClicks")} className={cn(divider, "w-36")} />
                <SortHead label="Total clicks" active={sort === "totalClicks"} onClick={() => setSort("totalClicks")} className={cn(divider, "w-36")} />
                <TableHead className={cn(divider, "w-48")}>Share of clicks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((l) => {
                const share = met.totalClicks ? l.totalClicks / met.totalClicks : 0;
                return (
                  <TableRow key={l.url}>
                    <TableCell className={cn(divider, "w-full max-w-0 truncate")} title={l.url}>
                      {l.url}
                    </TableCell>
                    <TableCell className={cn(divider, "tabular-nums")}>{n(l.uniqueClicks)}</TableCell>
                    <TableCell className={cn(divider, "tabular-nums")}>{n(l.totalClicks)}</TableCell>
                    <TableCell className={divider}>
                      <div className="flex items-center gap-3">
                        <Progress
                          value={share * 100}
                          aria-label={`${Math.round(share * 100)}% of clicks`}
                          className="h-1.5 max-w-24 *:data-[slot=progress-indicator]:bg-brand"
                        />
                        <span className="text-sm tabular-nums text-muted-foreground">{Math.round(share * 100)}%</span>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function SortHead({ label, active, onClick, className }: { label: string; active: boolean; onClick: () => void; className?: string }) {
  return (
    <TableHead className={className} aria-sort={active ? "descending" : "none"}>
      {/* Same ink as every other header (muted on the table-head tone is under 4.5:1 in dark); the arrow marks the sort. */}
      <Button variant="ghost" size="sm" className="-ml-2" onClick={onClick}>
        {label}
        {active && <span aria-hidden>↓</span>}
      </Button>
    </TableHead>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Recipients: who did what (AC-EC-O-05), search + filter by event (live app RecipientActivityTab filters).

type EventFilter = "all" | "pending" | "delivered" | "opened" | "unopened" | "clicked" | "replied" | "bounced" | "unsubscribed" | "complained";

const FILTERS: { value: EventFilter; label: string; test: (r: ReplyRow) => boolean }[] = [
  { value: "all", label: "Everyone", test: () => true },
  { value: "pending", label: "Not sent yet", test: (r) => r.status === "pending" },
  { value: "delivered", label: "Delivered", test: (r) => r.delivered },
  { value: "opened", label: "Opened", test: (r) => r.opened },
  { value: "unopened", label: "Didn't open", test: (r) => r.delivered && !r.opened },
  { value: "clicked", label: "Clicked", test: (r) => r.clicked },
  { value: "replied", label: "Replied", test: (r) => !!r.reply },
  { value: "bounced", label: "Bounced", test: (r) => r.bounced },
  { value: "unsubscribed", label: "Unsubscribed", test: (r) => r.unsubscribed },
  { value: "complained", label: "Marked as spam", test: (r) => r.complained },
];

// A badge on every row, the shared StatusBadge recipient group.
const RECIPIENT_STATUS: Record<RecipientEvent, RecipientStatus> = {
  pending: "recipient-queued",
  delivered: "recipient-delivered",
  opened: "recipient-opened",
  clicked: "recipient-clicked",
  bounced: "recipient-bounced",
  unsubscribed: "recipient-unsubscribed",
  complained: "recipient-complained",
};

const PAGE = 50;

export function RecipientsTab({ batch, fileBase }: { batch: ReportBatch; fileBase: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const rows = useMemo(() => withReplies(batch, recipientRows(batch)), [batch]);
  const eventParam = params.get("event") as EventFilter | null;
  const filter: EventFilter = FILTERS.some((f) => f.value === eventParam) ? eventParam! : "all";
  // Intent narrows Replied only (?event=replied&intent=meet); with any other event it is ignored.
  const intentParam = params.get("intent") as ReplyIntent | null;
  const intent = filter === "replied" && INTENTS.some((i) => i.value === intentParam) ? intentParam : null;
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  // The event filter lives in the URL so the agent and notifications can link to "who bounced".
  function setFilter(v: string, nextIntent?: string) {
    const next = new URLSearchParams(params.toString());
    if (v === "all") next.delete("event");
    else next.set("event", v);
    if (v === "replied" && nextIntent) next.set("intent", nextIntent);
    else next.delete("intent");
    setLimit(PAGE);
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.value, rows.filter(f.test).length])) as Record<EventFilter, number>,
    [rows]
  );
  const intentCounts = useMemo(
    () => Object.fromEntries(INTENTS.map((i) => [i.value, rows.filter((r) => r.reply?.intent === i.value).length])) as Record<ReplyIntent, number>,
    [rows]
  );
  const q = query.trim().toLowerCase();
  const test = FILTERS.find((f) => f.value === filter)!.test;
  const matched = rows.filter((r) => test(r) && (!intent || r.reply?.intent === intent) && (!q || r.email.includes(q) || r.name.toLowerCase().includes(q) || r.company.toLowerCase().includes(q)));
  const shown = matched.slice(0, limit);
  const filtering = filter !== "all" || q !== "";
  const noReplies = filter === "replied" && counts.replied === 0 && !q;
  // Auto-paused: the unsent ones are held and go out once Saella lifts the pause, so they read "Waiting", not
  // "Not sent yet" / "Queued".
  const paused = batch.status === "paused";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* One toolbar height, h-7 as the Leads tables: search, event select and Export. */}
          <InputGroup className="h-7 w-80">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search recipients"
              placeholder="Search name, email or company"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
            />
          </InputGroup>
          {/* One event dropdown with counts, not a row of chips (PATTERNS 9.7; same as the template detail "All
              recipients"). */}
          <Select value={filter} onValueChange={(v) => setFilter(v)}>
            <SelectTrigger size="sm" className="w-44" aria-label="Filter by event">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.filter((f) => f.value !== "pending" || counts.pending > 0).map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  <span>
                    {f.value === "pending" && paused ? "Waiting" : f.label} <span className="text-muted-foreground tabular-nums">· {n(counts[f.value])}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" size="sm" disabled={matched.length === 0} onClick={() => exportToast(`${n(matched.length)} recipients`, `${fileBase}-recipients-${intent ?? filter}`)}>
          <FileSpreadsheetIcon data-icon="inline-start" />
          Export recipients
        </Button>
      </div>

      {/* Replied opens a second row of chips by intent (Apollo "Recent replies" / Unify): who
          wants a meeting is the first follow-up. Hidden at 0 replies; the empty state below explains instead. */}
      {filter === "replied" && counts.replied > 0 && (
        <div className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Filter replies by intent"
            className="flex-wrap"
            value={intent ?? "any"}
            onValueChange={(v) => setFilter("replied", v === "any" ? undefined : v)}
          >
            <ToggleGroupItem value="any" aria-label={`All replies, ${n(counts.replied)}`}>
              All replies
              <span className="text-muted-foreground tabular-nums">{n(counts.replied)}</span>
            </ToggleGroupItem>
            {INTENTS.map((i) => (
              <ToggleGroupItem key={i.value} value={i.value} aria-label={`${i.label}, ${n(intentCounts[i.value])}`}>
                {i.label}
                <span className="text-muted-foreground tabular-nums">{n(intentCounts[i.value])}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}

      {matched.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{rows.length === 0 ? "No recipients yet" : noReplies ? "No replies yet" : "Nobody matches"}</EmptyTitle>
            <EmptyDescription>
              {rows.length === 0
                ? "Recipients appear here once the batch starts sending."
                : noReplies
                  ? "Replies to the reply-to address show up here, sorted by intent. Most arrive within two days of sending."
                  : intent
                    ? "No replies of this kind. Try another intent or All replies."
                    : "Try another event or search term."}
            </EmptyDescription>
          </EmptyHeader>
          {filtering && rows.length > 0 && (
            <EmptyContent>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Clear filters
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <div className={cn("overflow-hidden rounded-card border", SCROLL_CARD_TABLE)}>
          <Table aria-label="Recipient activity" className="text-dense max-[1439px]:[&_td]:px-3 max-[1439px]:[&_th]:px-3">
            <TableHeader>
              <TableRow>
                <TableHead className={divider}>Recipient</TableHead>
                <TableHead className={divider}>Company</TableHead>
                <TableHead className={divider}>Status</TableHead>
                <TableHead className={divider}>Reply</TableHead>
                <TableHead className={divider}>Opens</TableHead>
                <TableHead className={divider}>Clicks</TableHead>
                {/* Dense time column: the zone once, in the header (PATTERNS 9.8). */}
                <TableHead className={divider}>Last activity ({WORKSPACE_TZ_LABEL})</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => {
                const reply = r.reply && INTENTS.find((i) => i.value === r.reply!.intent)!;
                // A reply is the latest thing that happened, so it moves Last activity too.
                const last = r.reply && (!r.lastActivity || r.reply.at > r.lastActivity) ? r.reply.at : r.lastActivity;
                return (
                  <TableRow key={r.id}>
                    <TableCell className={divider}>
                      {/* Long names and emails shorten on a narrower screen, so Last activity stays in view. */}
                      <div className="flex flex-col max-[1439px]:max-w-44">
                        <span className="truncate font-medium" title={r.name}>
                          {r.name}
                        </span>
                        <span className="truncate text-muted-foreground" title={r.email}>
                          {r.email}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className={cn(divider, "text-muted-foreground")}>
                      <span className="block truncate max-[1439px]:max-w-32" title={r.company}>
                        {r.company}
                      </span>
                    </TableCell>
                    <TableCell className={divider}>
                      <StatusBadge status={RECIPIENT_STATUS[r.status]} label={r.status === "pending" && paused ? "Waiting" : undefined} />
                    </TableCell>
                    <TableCell className={divider}>
                      {reply && (
                        <div className="flex flex-col items-start gap-0.5">
                          <Badge variant={reply.variant}>{reply.label}</Badge>
                          <span className="text-muted-foreground">{formatDateTime(r.reply!.at)}</span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className={cn(divider, "tabular-nums")}>{r.opens || ""}</TableCell>
                    <TableCell className={cn(divider, "tabular-nums")}>{r.clicks || ""}</TableCell>
                    <TableCell className={cn(divider, "text-muted-foreground")}>{last ? formatDateTime(last) : ""}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {/* The count lives here. A search shows the count of what it found even when it fits one page. */}
          {(matched.length > shown.length || q !== "") && (
            <div className="flex min-h-12 items-center justify-between border-t px-4 py-2 text-sm text-muted-foreground">
              <span className="tabular-nums">
                Showing {n(shown.length)} of {n(matched.length)}
              </span>
              {matched.length > shown.length && (
                <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                  Show {Math.min(PAGE, matched.length - shown.length)} more
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
