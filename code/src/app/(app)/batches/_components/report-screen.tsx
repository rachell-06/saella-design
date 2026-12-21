"use client";

// Batch report: /batches/[id]/report?tab=overview|deliverability|clicks|recipients (PRD-02 AC-EC-O-01..07, live
// app batches/[id]/report/*). Header = what was sent, to whom, from whom (operator + send-as, BR-RULE-EC-44);
// then status (progress while sending, reason when failed or paused), then four tabs. Overview is the default
// tab (AC-EC-O-07). Rates follow the live app: open/click/reply/unsub over delivered, bounce over sent, machine
// traffic excluded (AC-EC-K-07), grey below 20 sends (BR-RULE-EC-21). Reply is a headline rate (live app OverviewTab
// "Performance"); "View email" shows the email as sent (AC-EC-O-03); "Other batches of this template" stands in for
// the live app's cross-batch comparison. Not built: industry benchmark and top locations (AC-EC-O-03), which have no
// data in the mock or, for locations, in the live app yet.
// Preview states (?state=): loading, error, paused (shows b2 as paused by the workspace auto-pause).

import { SCROLL_CARD_TABLE } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRightIcon,
  CircleAlertIcon,
  CirclePauseIcon,
  FileSpreadsheetIcon,
  InboxIcon,
  InfoIcon,
  MailIcon,
  RotateCwIcon,
  SearchXIcon,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { formatDate, formatDateTime, rate } from "@/lib/mock/campaigns";
import { contactsHref } from "@/lib/mock/contacts";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { METRIC_COLOR } from "@/lib/metric-colors";
import { Hint } from "@/components/saella/hint";
import { CAMPAIGN_ARCHIVED, campaignOffReason } from "@/components/features/activation";
import { SAMPLE_VALUES, findTemplate, sentEmail } from "@/lib/mock/templates";
import { EmailBody, TagText } from "@/components/features/email-body";
import { PageHeader } from "@/components/layout/page-header";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { RateCell, rateKpi } from "@/components/saella/rate-meter";
import { StatusBadge } from "@/components/saella/status-badge";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type ReportBatch,
  SEND_PER_HOUR,
  allBatches,
  batchCode,
  batchTitle,
  getBatch,
  hourlySnapshot,
  isCreatedBatch,
  linkStats,
  memberById,
  recipientRows,
  senderById,
  subscribeBatches,
} from "@/lib/mock/batches";
import { exportToast } from "./export";
import { ClicksTab, DeliverabilityTab, RecipientsTab } from "./report-tabs";
import { SubjectText } from "./subject-text";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "deliverability", label: "Deliverability" },
  { value: "clicks", label: "Clicks" },
  { value: "recipients", label: "Recipients" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const n = (x: number) => x.toLocaleString("en-US");

export function ReportRoute() {
  const { id } = useParams<{ id: string }>();
  // Keyed by id so moving between batches starts fresh (state is seeded from the batch).
  return <ReportScreen key={id} id={id} />;
}

export function ReportScreen({ id }: { id: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const state = params.get("state");
  const tabParam = params.get("tab");
  const tab: Tab = TABS.some((t) => t.value === tabParam) ? (tabParam as Tab) : "overview";

  const [batch, setBatch] = useState<ReportBatch | undefined>(() => {
    const b = getBatch(id);
    // Preview of a batch stopped by the workspace auto-pause (BR-RULE-EC-19).
    if (b && state === "paused" && b.status === "sending")
      return { ...b, status: "paused", reason: "Bounces reached 10.4% over the last 7 days." };
    return b;
  });

  // A batch created in this session "sends" in the background: the app-wide worker drips recipients out
  // (send-worker.tsx, so it goes on while the user is elsewhere). The report follows the store while it is open.
  const live = batch?.status === "sending" && isCreatedBatch(batch.id);
  useEffect(() => {
    if (!live) return;
    const off = subscribeBatches(() => {
      const b = getBatch(id);
      if (b) setBatch(b);
    });
    return () => {
      off();
    };
  }, [live, id]);

  function setTab(v: string) {
    const next = new URLSearchParams(params.toString());
    if (v === "overview") next.delete("tab");
    else next.set("tab", v);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  if (state === "loading") return <ReportSkeleton />;

  if (state === "error") {
    return (
      <>
        <PageHeader title="Batch report" description="Delivery, engagement and replies for this send." breadcrumbs={[{ label: "Templates", href: "/templates" }]} />
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Couldn&apos;t load this report</AlertTitle>
          <AlertDescription>Check your connection and try again. The batch itself is not affected.</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => router.replace(pathname)}>
              <RotateCwIcon data-icon="inline-start" />
              Retry
            </Button>
          </AlertAction>
        </Alert>
      </>
    );
  }

  if (!batch) {
    return (
      <>
        <PageHeader title="Batch report" description="Delivery, engagement and replies for this send." breadcrumbs={[{ label: "Templates", href: "/templates" }]} />
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon />
            </EmptyMedia>
            <EmptyTitle>Batch not found</EmptyTitle>
            <EmptyDescription>It may belong to another workspace, or the link is incomplete.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" asChild>
              <Link href="/templates">Back to Templates</Link>
            </Button>
          </EmptyContent>
        </Empty>
      </>
    );
  }

  const tpl = findTemplate(batch.templateId);
  const sender = senderById(batch.senderId);
  const operator = memberById(batch.operatorId);
  const hasResults = !!batch.metrics && batch.sent > 0;
  const draft = batch.status === "draft";
  // Nothing went out yet (draft) or ever (failed): the people fields say who it is from and to, not who it was sent to.
  const unsent = draft || batch.sent === 0;
  // A draft of an ended or archived campaign, or of a deleted template, can't go out: it says so and has no Continue.
  const offReason = draft ? (tpl ? campaignOffReason(batch.templateId) : "Its template was deleted") : undefined;
  const subject = sentEmail(batch).subject || "–";
  const fileBase = `batch-${batchCode(batch).slice(1)}`;
  // Batches only send now (decisions.md "Gửi batch": Save draft + Send now); timing lives on schedules.
  // The time is one of the facts in the strip (designer 2026-12-07: it sat alone under the title, the rest in the cards).
  const when = batch.sentAt
    ? {
        // Still going out (or held by a pause): it started then, it isn't "sent" yet.
        label: batch.status === "sending" || batch.status === "paused" ? "Started" : "Sent",
        value: `${formatDateTime(batch.sentAt)} ${WORKSPACE_TZ_LABEL}`,
      }
    : { label: "Created", value: formatDate(batch.createdOn, true) };

  return (
    <>
      <PageHeader
        title={batchTitle(batch)}
        // A batch is a send of one template: Templates › the template; the sidebar marks Templates.
        breadcrumbs={[
          { label: "Templates", href: "/templates" },
          ...(tpl ? [{ label: tpl.template.name, href: `/templates/${tpl.template.id}` }] : []),
        ]}
        // "Export report" vs the tabs' "Export links" / "Export recipients": each label names the data it exports.
        actions={
          <>
            <SentEmailDialog batch={batch} />
            {hasResults && (
              <Button size="sm" variant="outline" onClick={() => exportToast("this report", fileBase)}>
                <FileSpreadsheetIcon data-icon="inline-start" />
                Export report
              </Button>
            )}
            {/* A draft's one next step, the page's solid button. Back to Review with the picks saved on the draft. */}
            {draft && !offReason && (
              <Button size="sm" asChild>
                <Link href={`/batches/new?template=${encodeURIComponent(batch.templateId)}&draft=${encodeURIComponent(batch.id)}`}>
                  Continue
                </Link>
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {/* "Auto-paused" is the workspace's pause (BR-RULE-EC-18/19); a batch held on its own (`held`) is "Paused". */}
          <StatusBadge status={batch.status} label={batch.status === "paused" && !batch.held ? "Auto-paused" : undefined} />
        </div>
      </PageHeader>

      {/* What was sent, to whom and from whom. Columns sized to their content; when the row is full, short items keep
          their width and only the long ones truncate (grid shares the rest equally up to each item's max-content). The
          row never wraps, so no divider can start a row: long values truncate with a tooltip instead. */}
      <dl className="grid grid-cols-[repeat(7,minmax(0,max-content))] divide-x divide-border rounded-card border bg-card px-4 py-3 text-sm">
        <Meta label={when.label} value={when.value} />
        <Meta label="Template" value={tpl?.template.name ?? "Deleted template"} href={tpl ? `/templates/${tpl.template.id}` : undefined} />
        <Meta label="Subject" value={subject}>
          <SubjectText subject={subject} />
        </Meta>
        <Meta label={unsent ? "From" : "Sent as"} value={sender ? `${sender.name} <${sender.email}>` : "–"} />
        <Meta label={draft ? "Created by" : "Sent by"} value={operator?.name ?? "–"} />
        {/* A batch to Saella companies has no contact tags. The batch went to anyone carrying any of its
            tags, so the link lists that union, not the contacts carrying all of them. */}
        <Meta
          label={unsent ? "To" : "Sent to"}
          value={batch.tags.length ? batch.tags.join(", ") : "Saella companies"}
          href={batch.tags.length ? contactsHref(batch.tags, { any: true }) : undefined}
        />
        {/* Paused: the unsent ones are held, so they read as waiting, not failed. */}
        <Meta
          label="Recipients"
          value={
            batch.status === "paused"
              ? `${n(batch.recipients)} · ${n(batch.recipients - batch.sent)} waiting`
              : n(batch.recipients)
          }
          href={hasResults ? `${pathname}?tab=recipients` : undefined}
        />
      </dl>

      <StatusPanel batch={batch} />

      <div className="flex flex-col gap-6">
        {/* No tabs without results (draft, failed, nothing delivered yet): every tab would show the same empty state. */}
        {!hasResults ? (
          <NoResults batch={batch} offReason={offReason} />
        ) : (
          // Each view is its tab's panel, so a tab's aria-controls points at a real region.
          <Tabs value={tab} onValueChange={setTab} className="gap-6">
            <TabsList aria-label="Report sections">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="overview" className="text-base">
              <OverviewTab
                batch={batch}
                onOpenClicks={() => setTab("clicks")}
                peopleHref={(event) => `${pathname}?tab=recipients${event ? `&event=${event}` : ""}`}
              />
            </TabsContent>
            <TabsContent value="deliverability" className="text-base">
              <DeliverabilityTab batch={batch} />
            </TabsContent>
            <TabsContent value="clicks" className="text-base">
              <ClicksTab batch={batch} fileBase={fileBase} />
            </TabsContent>
            <TabsContent value="recipients" className="text-base">
              <RecipientsTab batch={batch} fileBase={fileBase} />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </>
  );
}

// The full value in a tooltip, since long ones truncate (shadcn Tooltip, not a native title).
// The strip is context for the numbers below, which are what the user reads this tab for (the rates, the reply rate
// first). Its links stay ink, a light background on hover and never underlined, so the orange is left to the active tab
// (designer 2026-12-07: Template, Sent to and Recipients were three orange words in one row).
const QUIET_LINK = "-mx-0.5 rounded-sm px-0.5 hover:bg-muted";

function Meta({ label, value, href, children }: { label: string; value: string; href?: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-6 first:pl-0 last:pr-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <Tooltip>
        <TooltipTrigger asChild>
          <dd className="truncate font-medium">
            {href ? (
              <Link href={href} className={QUIET_LINK}>
                {value}
              </Link>
            ) : (
              (children ?? value)
            )}
          </dd>
        </TooltipTrigger>
        <TooltipContent className="max-w-80">{value}</TooltipContent>
      </Tooltip>
    </div>
  );
}

const HELD_TITLE: Record<NonNullable<ReportBatch["held"]>, (b: ReportBatch) => string> = {
  limit: (b) => `${n(b.sent)} of ${n(b.recipients)} sent today`,
  stopped: () => "You stopped this send",
  mailbox: () => "Your mailbox was disconnected",
};

// Progress while sending; the reason when it stopped.
function StatusPanel({ batch }: { batch: ReportBatch }) {
  if (batch.status === "sending") {
    const pct = Math.round((batch.sent / Math.max(1, batch.recipients)) * 100);
    const left = batch.recipients - batch.sent;
    const minutes = Math.ceil(left / (SEND_PER_HOUR / 60));
    return (
      <div className="flex flex-col gap-2 rounded-card border p-4" role="status" aria-live="polite">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-medium tabular-nums">
            Sending: {n(batch.sent)} of {n(batch.recipients)} ({pct}%)
          </p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {minutes < 60 ? `About ${minutes} min left` : `About ${(minutes / 60).toFixed(1)} hours left`}
          </p>
        </div>
        <Progress value={pct} aria-label={`${pct}% sent`} className="h-1.5 *:data-[slot=progress-indicator]:bg-brand" />
      </div>
    );
  }
  // Held on its own (an agent's send): why, and the chat that moves it on. Nothing to do past the daily limit.
  if (batch.status === "paused" && batch.held) {
    return (
      <Alert variant="warning">
        <CirclePauseIcon />
        <AlertTitle>{HELD_TITLE[batch.held](batch)}</AlertTitle>
        <AlertDescription>{batch.reason}</AlertDescription>
        {batch.held !== "limit" && (
          <AlertAction>
            <Button variant="outline" size="sm" asChild>
              <Link href="/agent">Open the agent</Link>
            </Button>
          </AlertAction>
        )}
      </Alert>
    );
  }
  // Auto-paused: the unsent emails are held, not failed, and go out once Saella lifts the pause (PRD Master v1.2.9
  // "holds the queue"; not PRD-02 EC-EC-08 "marked failed"). No Resume: Saella lifts it.
  if (batch.status === "paused") {
    return (
      // Same alert as Overview's (warning, matching the amber "Auto-paused" badge); the counts are in the header line.
      <Alert variant="warning">
        <CirclePauseIcon />
        <AlertTitle>Sending is paused for this workspace</AlertTitle>
        <AlertDescription>
          {/* The count is in the header ("228 waiting"). */}
          {batch.reason} The rest are waiting and go out once Saella lifts
          the pause.
        </AlertDescription>
        <AlertAction>
          <Button variant="outline" size="sm" asChild>
            <Link href="/settings/sending">Sending health</Link>
          </Button>
        </AlertAction>
      </Alert>
    );
  }
  if (batch.status === "failed") {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>This batch didn&apos;t send</AlertTitle>
        <AlertDescription>
          {(batch.reason ?? "Something went wrong before the first email went out").replace(/\.?$/, ".")} Nobody received it.
        </AlertDescription>
        <AlertAction>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/batches/new?template=${batch.templateId}`}>Send again</Link>
          </Button>
        </AlertAction>
      </Alert>
    );
  }
  return null;
}

// Continue for a draft is the header's solid button, so the empty state only explains.
function NoResults({ batch, offReason }: { batch: ReportBatch; offReason?: string }) {
  const copy =
    batch.status === "draft"
      ? offReason
        ? {
            title: "This draft can't be sent",
            body: `${offReason}.${offReason === CAMPAIGN_ARCHIVED ? " Unarchive it on Campaigns to continue." : ""}`,
          }
        : { title: "This batch is a draft", body: "Continue to review and send it." }
      : batch.status === "failed"
        ? { title: "No results", body: "Nothing was sent, so there is nothing to report." }
        : { title: "No results yet", body: "The first emails are on their way. This page updates as they're delivered." };
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <InboxIcon />
        </EmptyMedia>
        <EmptyTitle>{copy.title}</EmptyTitle>
        <EmptyDescription>{copy.body}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

// Colours from the one metric map (Opens teal, Clicks gold), as Overview's Send volume.
const chartConfig = {
  opens: { label: "Opens", color: METRIC_COLOR.opens },
  clicks: { label: "Clicks", color: METRIC_COLOR.clicks },
} satisfies ChartConfig;

function OverviewTab({
  batch,
  onOpenClicks,
  peopleHref,
}: {
  batch: ReportBatch;
  onOpenClicks: () => void;
  /** Recipients tab filtered to one event, so each headline number opens the people behind it. */
  peopleHref: (event?: string) => string;
}) {
  const met = batch.metrics!;
  const sent = batch.sent;
  const links = useMemo(() => linkStats(batch).sort((a, b) => b.totalClicks - a.totalClicks), [batch]);
  const hourly = useMemo(() => hourlySnapshot(batch), [batch]);
  const ctor = rate(met.clicks, met.opens);
  const complaint = rate(met.complaints, met.delivered);
  // The latest open and click in the Recipients tab, so both tabs agree.
  const [lastOpened, lastClicked] = useMemo(() => {
    const rows = recipientRows(batch);
    const latest = (on: "opened" | "clicked") =>
      rows.reduce<string | undefined>((x, r) => (r[on] && r.lastActivity && r.lastActivity > (x ?? "") ? r.lastActivity : x), undefined);
    return [latest("opened"), latest("clicked")];
  }, [batch]);

  return (
    <div className="flex flex-col gap-6">
      {/* Headline rates (AC-EC-O-01) plus delivery (AC-EC-O-02). */}
      {/* Same six rates, pattern and wording as Overview and Campaigns (rateKpi); Reply as the live app OverviewTab
          "Performance". */}
      <KpiStrip>
        <KpiStripItem
          label="Delivery rate"
          {...rateKpi("delivery", met.delivered, sent)}
          href={peopleHref("delivered")}
          hrefLabel="See who it was delivered to"
        />
        <KpiStripItem
          label="Open rate"
          {...rateKpi("open", met.opens, met.delivered)}
          href={peopleHref("opened")}
          hrefLabel="See who opened"
        />
        <KpiStripItem
          label="Click rate"
          {...rateKpi("click", met.clicks, met.delivered)}
          href={peopleHref("clicked")}
          hrefLabel="See who clicked"
        />
        <KpiStripItem
          label="Reply rate"
          {...rateKpi("reply", met.replies, met.delivered)}
          href={peopleHref("replied")}
          hrefLabel="See who replied"
        />
        <KpiStripItem
          label="Bounce rate"
          {...rateKpi("bounce", met.bounces, sent)}
          href={peopleHref("bounced")}
          hrefLabel="See who bounced"
        />
        <KpiStripItem
          label="Unsubscribe rate"
          {...rateKpi("unsub", met.unsubs, met.delivered)}
          href={peopleHref("unsubscribed")}
          hrefLabel="See who unsubscribed"
        />
      </KpiStrip>

      {/* items-start: Top links sizes to its rows instead of stretching to the chart with empty space. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>First 24 hours</CardTitle>
            <CardDescription>Opens and clicks per hour after sending</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
              <AreaChart data={hourly} margin={{ left: 0, right: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="hour" tickLine={false} axisLine={false} tickMargin={8} interval={2} />
                <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <ChartLegend content={<ChartLegendContent />} itemSorter={null} />
                <Area dataKey="opens" type="monotone" stroke="var(--color-opens)" fill="var(--color-opens)" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
                <Area dataKey="clicks" type="monotone" stroke="var(--color-clicks)" fill="var(--color-clicks)" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top links</CardTitle>
            <CardDescription>By total clicks</CardDescription>
            <CardAction>
              {/* Quiet like the rate cards' "… delivered →" links beside it. */}
              <Button variant="link" size="sm" className="px-0 text-muted-foreground hover:text-foreground" onClick={onOpenClicks}>
                All links
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {links.length === 0 ? (
              <p className="text-sm text-muted-foreground">No links in this email.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {links.slice(0, 5).map((l) => {
                  const share = met.totalClicks ? l.totalClicks / met.totalClicks : 0;
                  return (
                    <li key={l.url} className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate" title={l.url}>
                          {l.url.replace(/^https:\/\//, "")}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {n(l.totalClicks)} · {Math.round(share * 100)}%
                        </span>
                      </div>
                      <Progress
                        value={share * 100}
                        aria-label={`${Math.round(share * 100)}% of clicks`}
                        // Clicks in the chart's colour for clicks (Opens teal, Clicks gold), not the brand orange.
                        className="h-1.5 *:data-[slot=progress-indicator]:bg-(--chart-5)"
                      />
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <OtherBatches batch={batch} />

      {/* Secondary numbers (AC-EC-O-02). */}
      <section aria-labelledby="more-details" className="flex flex-col gap-3">
        <div className="flex items-center gap-1">
          <h2 id="more-details" className="font-heading text-base font-medium">
            More details
          </h2>
          {/* Machine traffic (AC-EC-K-07) is a footnote to every number, not a number to act on. */}
          <Hint label={`${n(met.botOpens + met.botClicks)} bot opens and clicks are excluded.`}>
            <Button variant="ghost" size="icon-xs" aria-label="About these numbers" className="text-muted-foreground">
              <InfoIcon />
            </Button>
          </Hint>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2 rounded-card border p-4 text-sm tabular-nums md:grid-cols-4">
          <Detail label="Total opens" value={n(met.totalOpens)} />
          <Detail label="Total clicks" value={n(met.totalClicks)} />
          <Detail label="Clicks per unique open" value={ctor?.text ?? "–"} />
          <Detail label="Forwarded" value={n(met.forwarded)} />
          <Detail label="Last opened" value={lastOpened ? formatDateTime(lastOpened) : "–"} />
          <Detail label="Last clicked" value={lastClicked ? formatDateTime(lastClicked) : "–"} />
          <Detail label="Spam complaints" value={`${n(met.complaints)}${complaint && met.complaints ? ` (${complaint.text})` : ""}`} />
        </dl>
      </section>
    </div>
  );
}

// The email as sent (AC-EC-O-03, B-07 snapshot; live app preview beside Top links). Merge tags filled with the sample
// recipient, as the template preview does; From is the batch's own sender.
function SentEmailDialog({ batch }: { batch: ReportBatch }) {
  const details = sentEmail(batch);
  // A draft or a scheduled batch hasn't gone out yet.
  const went = batch.sent > 0 || batch.status === "sending";
  const sender = senderById(batch.senderId);
  const values = { ...SAMPLE_VALUES, ...(sender ? { sender_name: sender.name, sender_email: sender.email } : {}) };
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <MailIcon data-icon="inline-start" />
          View email
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{went ? "Email as sent" : "Email"}</DialogTitle>
          <DialogDescription>
            As {SAMPLE_VALUES.recipient_name} at {SAMPLE_VALUES.company_name} {went ? "got" : "will see"} it
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">From</dt>
          <dd className="truncate">{sender ? `${sender.name} <${sender.email}>` : "–"}</dd>
          <dt className="text-muted-foreground">Subject</dt>
          <dd className="font-medium">
            <TagText text={details.subject} mode="preview" values={values} />
          </dd>
        </dl>
        <div className="email-canvas max-h-112 overflow-y-auto rounded-lg border p-6">
          <EmailBody blocks={details.blocks} html={details.html} kind={details.kind} mode="preview" values={values} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

// This batch against the latest other sends of the same template (live app OverviewTab "Benchmarking": other
// batches of the template, AC-EC-O-03). One rate per column, numbers only (DESIGN.md §2). Hidden with no other
// batch to compare (PATTERNS 9.15: no one-row block).
function OtherBatches({ batch }: { batch: ReportBatch }) {
  const others = allBatches()
    .filter((b) => b.id !== batch.id && b.templateId === batch.templateId && b.metrics && b.sent > 0 && b.status !== "sending")
    .sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""))
    .slice(0, 3);
  if (others.length === 0) return null;
  const rows = [batch, ...others];
  const divider = "border-r border-border/50 last:border-r-0";
  return (
    <section aria-labelledby="other-batches" className="flex flex-col gap-3">
      <h2 id="other-batches" className="font-heading text-base font-medium">
        Other batches of this template
      </h2>
      <div className={cn("overflow-hidden rounded-card border", SCROLL_CARD_TABLE)}>
        <Table aria-label="This batch and other batches of the same template">
          <TableHeader>
            <TableRow>
              <TableHead className={divider}>Batch</TableHead>
              <TableHead className={divider}>Date</TableHead>
              <TableHead className={divider}>Sent</TableHead>
              <TableHead className={divider}>Delivery</TableHead>
              <TableHead className={divider}>Open</TableHead>
              <TableHead className={divider}>Click</TableHead>
              <TableHead className={divider}>Reply</TableHead>
              <TableHead className={divider}>Bounce</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((b) => {
              const met = b.metrics!;
              const current = b.id === batch.id;
              return (
                <TableRow key={b.id}>
                  <TableCell className={`${divider} max-w-64`}>
                    {current ? (
                      <span className="font-medium">This batch</span>
                    ) : (
                      <Link href={`/batches/${b.id}/report`} className="-mx-0.5 truncate rounded-sm px-0.5 font-medium text-foreground hover:bg-muted">
                        {batchTitle(b)}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className={`${divider} text-muted-foreground`}>{b.sentAt ? formatDate(b.sentAt.slice(0, 10), true) : ""}</TableCell>
                  <TableCell className={`${divider} tabular-nums`}>{n(b.sent)}</TableCell>
                  <RateCell className={divider} kind="delivery" part={met.delivered} whole={b.sent} strong={current} />
                  <RateCell className={divider} kind="open" part={met.opens} whole={met.delivered} strong={current} />
                  <RateCell className={divider} kind="click" part={met.clicks} whole={met.delivered} strong={current} />
                  <RateCell className={divider} kind="reply" part={met.replies} whole={met.delivered} strong={current} />
                  <RateCell className={divider} kind="bounce" part={met.bounces} whole={b.sent} strong={current} />
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function ReportSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-8 w-72" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-8 w-96" />
      <Skeleton className="h-24 w-full" />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
