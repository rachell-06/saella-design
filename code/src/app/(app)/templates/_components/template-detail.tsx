"use client";

import { SCROLL_CARD_TABLE_BOX, SCROLL_DIALOG_LIST } from "@/lib/scroll";
import { type CSSProperties, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CircleAlertIcon,
  CirclePauseIcon,
  CopyIcon,
  EyeIcon,
  FolderIcon,
  FileSpreadsheetIcon,
  LockIcon,
  Maximize2Icon,
  MailXIcon,
  PencilIcon,
  RotateCwIcon,
  SearchIcon,
  SendIcon,
  TriangleAlertIcon,
  UserRoundIcon,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import {
  CURRENT_USER,
  type Template,
  campaignStatus,
  formatDate,
  formatDateTime,
} from "@/lib/mock/campaigns";
import {
  CURRENT_USER_ID,
  type RecipientEvent,
  type RecipientRow,
  type ReportBatch,
  addCreatedBatch,
  allBatches,
  batchTitle,
  createdBatches,
  initialCreatedBatches,
  recipientRows,
  subscribeBatches,
} from "@/lib/mock/batches";
import { NOW } from "@/lib/mock/constants";
import { useFocusReturn } from "@/lib/use-focus-return";
import { senders } from "@/lib/mock/workspace";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { useCampaignStore } from "@/lib/mock/created-campaigns";
import { PageHeader } from "@/components/layout/page-header";
import { Hint } from "@/components/saella/hint";
import { KpiStrip, KpiStripItem, type MetricDelta } from "@/components/saella/kpi-strip";
import { RateCell, rateKpi } from "@/components/saella/rate-meter";
import { StatusBadge } from "@/components/saella/status-badge";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { FilterChips, FilterMultiSelect, FilterPopover, FilterSelect } from "@/components/saella/filter-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { METRIC_COLOR } from "@/lib/metric-colors";
import { LockedTip } from "@/components/saella/locked-tip";
import { AutomationPanel } from "@/components/features/automation-panel";
import { EmailBody } from "@/components/features/email-body";
import {
  DEFAULT_SENDER_ID,
  SAMPLE_VALUES,
  type Viewer,
  accessFor,
  canEdit,
  currentCampaigns,
  detailsFor,
  emailSnapshot,
  findTemplate,
  ownerName,
  resolveTags,
  senderById,
  templateLinks,
  viewerFor,
} from "@/lib/mock/templates";
import { SendButton, TemplateMenu, sendBlockedReason, useCopyTemplate, useRowOpen } from "@/components/features/template-menu";
import { useTemplateStore } from "@/lib/mock/use-template-store";

// One template's results across every send (live app EmailTemplateAnalytics; Repo src/lib/email/analytics.ts
// TemplateRollup). Layout follows the live page, section by section: header (name, status; Edit + Send batch),
// Performance card (sent line + six rates in 3 × 2) with the content preview beside it, Performance trend (one point
// per batch), Link performance, Send history, All recipients. Added: Automation (schedule + follow-up chain). Not
// carried over: the Company / Self-upload audience tabs and the Audience type column (contacts are one tag-grouped
// book here, decisions.md "Leads › Self-upload").
// Rates: delivery and bounce over sent, the rest over delivered; under 20 sends grey (rate-meter.tsx).
// Colour: trend lines only. The Reply rate delta is grey (Reply has no threshold, DESIGN.md §2); Delivery and Bounce
// take their warning colours from rateKpi. Status colour stays on badges only.
// Preview states: ?state=loading | error | paused | locked | member.

const divider = "border-r border-border/50 last:border-r-0";
// Section card → table frame (Studio Admin "Recent Leads", PATTERNS 9.1): the table sits in its own rounded bordered
// frame inside the card's padding; its header row is the table-head token, opaque so scrolled rows pass under it.
const tableFrame = "overflow-hidden rounded-lg border";
// A sticky header keeps its bottom rule only when cells draw their own borders (border-collapse leaves the row's line
// behind on scroll): separate borders, a bottom line on every cell but the last row's (as Leads, companies-table.tsx).
const stickyRules = "border-separate border-spacing-0 [&_th]:border-b [&_td]:border-b [&_tbody_tr:last-child_td]:border-b-0";
const n = (x: number) => x.toLocaleString("en-US");

/** Labels that tell apart two items with the same name (two batches sent the same minute share "#0912-0830"): the
 *  second and later get " (2)", " (3)"…, in the order given. */
function dedupe(labels: string[]) {
  const seen = new Map<string, number>();
  return labels.map((l) => {
    const k = (seen.get(l) ?? 0) + 1;
    seen.set(l, k);
    return k === 1 ? l : `${l} (${k})`;
  });
}

const whenOf = (b: ReportBatch) => b.sentAt ?? b.scheduledFor ?? b.createdAt ?? b.createdOn;
const oldestFirst = (a: ReportBatch, b: ReportBatch) => whenOf(a).localeCompare(whenOf(b)) || a.id.localeCompare(b.id);

/** Batch id → its label on this page (Send history, All recipients, its Batch filter), oldest first. */
function batchLabels(batches: ReportBatch[]) {
  const ordered = [...batches].sort(oldestFirst);
  const labels = dedupe(ordered.map(batchTitle));
  return new Map(ordered.map((b, i) => [b.id, labels[i]]));
}

export function TemplateDetailScreen({ id }: { id: string }) {
  const params = useSearchParams();
  // Campaigns as of now (created, edited, deleted this session); Copy to… leaves out ended and archived ones.
  useCampaignStore();
  // Status, owner, shares, deletes and copies from the ⋯ menu (lib/mock/template-store.ts).
  useTemplateStore();
  const copyTargets = currentCampaigns();
  const previewState = params.get("state");
  const viewer = viewerFor(previewState);
  const router = useRouter();
  const found = findTemplate(id);
  const copyTo = useCopyTemplate(viewer);
  // /templates/<id>#automation (row menu "Automate" on the Templates list) and #recipients (a completed schedule's
  // "See who it reached"): bring that card into view, on arrival and when the link is on this page.
  useEffect(() => {
    const go = () => {
      const hash = window.location.hash.slice(1);
      if (hash === "automation" || hash === "recipients") document.getElementById(hash)?.scrollIntoView({ block: "start" });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  const sendingBlocked =
    previewState === "paused"
      ? "Sending is paused for this workspace"
      : previewState === "locked"
        ? "Verify a sending domain and confirm a sender first"
        : undefined;

  // Batches made this session too (a Resend adds one while this page is open).
  const created = useSyncExternalStore(subscribeBatches, createdBatches, initialCreatedBatches);
  const myBatches = useMemo(
    () =>
      allBatches(created)
        .filter((b) => b.templateId === id)
        .sort((a, b) => oldestFirst(b, a)),
    [id, created]
  );

  if (previewState === "loading") return <DetailSkeleton />;
  // Deleted from the ⋯ menu, or a copy made in a session that has ended (reload).
  if (!found) return <GoneState />;
  const { template, campaign } = found;
  const details = detailsFor(id);
  const access = accessFor(template, viewer);
  const mayEdit = canEdit(access);

  const ended = campaignStatus(campaign) === "ended";
  const sentBatches = myBatches.filter((b) => b.sent > 0 && b.metrics);
  const hasSends = sentBatches.length > 0;
  // Same cards in the same places before the first send too (designer 2026-12-16): rates show "–", the others one line.
  const everSent = hasSends || template.recipients > 0;
  const error = previewState === "error";

  return (
    <>
      <PageHeader
        title={template.name}
        breadcrumbs={[{ label: "Templates", href: "/templates" }]}
        actions={
          <>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/templates/${id}/edit`}>
                {mayEdit ? <PencilIcon data-icon="inline-start" /> : <EyeIcon data-icon="inline-start" />}
                {mayEdit ? "Edit" : "View content"}
              </Link>
            </Button>
            <SendButton template={template} viewer={viewer} sendingBlocked={sendingBlocked} variant="default" />
            <TemplateMenu
              template={template}
              viewer={viewer}
              campaigns={copyTargets}
              showAnalytics={false}
              showEdit={false}
              onAutomate={() => document.getElementById("automation")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              triggerVariant="outline"
              onDeleted={() => router.push("/templates")}
            />
          </>
        }
      >
        {/* Live app: name + status tag only. Saella adds the campaign and, when it isn't yours, the owner with your
            access (as the list's Owner cell). One meta row under the title: every item the same size, colour and
            icon + text, split by dots, so none outweighs another; the campaign is a link (ink + hover background). */}
        <dl className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <dt className="sr-only">Status</dt>
          <dd>
            <StatusBadge status={template.status === "active" ? "template-active" : "template-inactive"} />
          </dd>
          <dt className="sr-only">Campaign</dt>
          <dd className="flex items-center gap-2">
            <span aria-hidden>·</span>
            <Link
              href={`/campaigns?c=${campaign.id}`}
              className="-mx-1 flex items-center gap-1.5 rounded-sm px-1 hover:bg-muted hover:text-foreground"
            >
              <FolderIcon aria-hidden className="size-3.5" />
              {campaign.name}
              {ended && " (ended)"}
            </Link>
          </dd>
          {template.owner !== CURRENT_USER && (
            <>
              <dt className="sr-only">Owner</dt>
              <dd className="flex items-center gap-2">
                <span aria-hidden>·</span>
                <span className="flex items-center gap-1.5">
                  <UserRoundIcon aria-hidden className="size-3.5" />
                  {ownerName(template.owner)}
                </span>
                {access !== "admin" && access !== "owner" && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{access === "shared" ? "Can edit" : "View only"}</span>
                  </>
                )}
              </dd>
            </>
          )}
        </dl>
      </PageHeader>

      {/* Same paused alert as Campaigns, Templates, Overview and the batch report: warning + pause icon. */}
      {previewState === "paused" && (
        <Alert variant="warning">
          <CirclePauseIcon />
          <AlertTitle>Sending is paused for this workspace</AlertTitle>
          <AlertDescription>
            Too many messages bounced or were marked as spam. Remove those addresses. Saella reviews and lifts the
            pause; unsent emails go out then.
          </AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings/sending">Sending health</Link>
            </Button>
          </AlertAction>
        </Alert>
      )}
      {previewState === "locked" && (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>Sending is locked</AlertTitle>
          <AlertDescription>Verify a sending domain and confirm a sender to send batches.</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" asChild>
              <Link href="/settings/domain">Go to Domain</Link>
            </Button>
          </AlertAction>
        </Alert>
      )}
      {!mayEdit && (
        <Alert>
          <LockIcon />
          <AlertTitle>You can view and copy this template</AlertTitle>
          <AlertDescription>To edit or send it, ask {ownerName(template.owner)} to share it with you.</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => copyTo(template, campaign)}>
              <CopyIcon data-icon="inline-start" />
              Make a copy
            </Button>
          </AlertAction>
        </Alert>
      )}

      <div className="grid items-stretch gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {error ? (
          <Alert variant="destructive" className="self-start">
            <CircleAlertIcon />
            <AlertTitle>Results didn&apos;t load</AlertTitle>
            <AlertDescription>The template is fine; only its numbers are missing. Try again in a moment.</AlertDescription>
            <AlertAction>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/templates/${id}`}>
                  <RotateCwIcon data-icon="inline-start" />
                  Retry
                </Link>
              </Button>
            </AlertAction>
          </Alert>
        ) : (
          <PerformanceCard template={template} batches={sentBatches} fallbackReplies={details.replies} />
        )}
        <ContentCard
          id={id}
          name={template.name}
          mayEdit={mayEdit}
          owner={template.owner}
          onCopy={() => copyTo(template, campaign)}
        />
      </div>

      {!error && <TrendCard batches={sentBatches} />}

      {!error && <LinksCard links={everSent ? templateLinks(id) : []} sent={everSent} />}
      {/* Full width, right above Send history: the batches a schedule sends land there. */}
      <AutomationCard templateId={id} viewer={viewer} />

      {!error && <BatchesCard template={template} batches={myBatches} viewer={viewer} sendingBlocked={sendingBlocked} />}
      {!error && <RecipientsCard template={template} batches={myBatches} viewer={viewer} sendingBlocked={sendingBlocked} />}

    </>
  );
}

// Live app "Performance" card: one line on how much was sent, then six rates on one 3 × 2 grid (open, click, reply /
// delivery, bounce, unsubscribe; the live app's click-to-open is left out). Delivery is a KPI like the others, so its
// warning under 90% shows (DESIGN.md §2). One data source (PATTERNS.md §9.7): sums of the same batches the tables
// below list; a template whose batches carry no metrics keeps its own totals. Reply rate (the outcome a template is
// judged by) carries a delta, latest batch vs the batches before it, in grey: Reply has no threshold.
function PerformanceCard({ template, batches, fallbackReplies }: { template: Template; batches: ReportBatch[]; fallbackReplies: number }) {
  const sum = (list: ReportBatch[], k: "delivered" | "opens" | "clicks" | "bounces" | "unsubs" | "replies") => list.reduce((x, b) => x + b.metrics![k], 0);
  const t = batches.length
    ? { recipients: batches.reduce((x, b) => x + b.sent, 0), delivered: sum(batches, "delivered"), opens: sum(batches, "opens"), clicks: sum(batches, "clicks"), bounces: sum(batches, "bounces"), unsubs: sum(batches, "unsubs") }
    : template;
  const replies = batches.length ? sum(batches, "replies") : fallbackReplies;

  // Latest batch vs the ones before it, both with at least 20 delivered (BR-RULE-EC-21).
  const [latest, ...earlier] = batches;
  const earlierDelivered = earlier.length ? sum(earlier, "delivered") : 0;
  let replyDelta: MetricDelta | undefined;
  if (latest && latest.metrics && latest.metrics.delivered >= 20 && earlierDelivered >= 20) {
    const now = (latest.metrics.replies / latest.metrics.delivered) * 100;
    const before = (sum(earlier, "replies") / earlierDelivered) * 100;
    const diff = now - before;
    if (Math.abs(diff) >= 0.1)
      replyDelta = { value: `${diff > 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)} pts`, direction: diff > 0 ? "up" : "down", good: diff > 0, neutral: true, period: "Latest batch vs earlier batches" };
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>Performance</h2>
        </CardTitle>
        <CardDescription className="tabular-nums">
          {t.recipients > 0
            ? `${n(batches.length || 1)} ${batches.length > 1 ? "batches" : "batch"} · ${n(t.recipients)} sent`
            : "Results show here after the first batch."}
          {template.lastSent && ` · last sent ${formatDate(template.lastSent)}`}
        </CardDescription>
      </CardHeader>
      {/* The strip fills the card, which is as tall as Content beside it: no gap under it while the notes are missing. */}
      <CardContent className="@container flex flex-1 flex-col">
        {/* One grid, so the columns line up across both rows. No Click-to-open: it is Click ÷ Open, both shown.
            Engagement on the first row, the rates with a threshold (and Unsubscribe) on the second. Narrow (the agent
            docked beside the page): 2 columns × 3 rows, so labels and deltas don't cut off (QA 2026-12-15). */}
        <KpiStrip className="flex-1 grid-flow-row grid-cols-2 [&>*:nth-child(2n)]:border-e-0 [&>*:nth-child(n+4)]:border-t @max-[30rem]:[&>*:nth-child(3)]:border-t @min-[30rem]:grid-cols-3 @min-[30rem]:[&>*:nth-child(2n):not(:nth-child(3n))]:border-e @min-[30rem]:[&>*:nth-child(3n)]:border-e-0">
          <KpiStripItem label="Open rate" {...rateKpi("open", t.opens, t.delivered)} />
          <KpiStripItem label="Click rate" {...rateKpi("click", t.clicks, t.delivered)} />
          <KpiStripItem label="Reply rate" {...rateKpi("reply", replies, t.delivered)} delta={replyDelta} />
          <KpiStripItem label="Delivery rate" {...rateKpi("delivery", t.delivered, t.recipients)} />
          <KpiStripItem label="Bounce rate" {...rateKpi("bounce", t.bounces, t.recipients)} />
          <KpiStripItem label="Unsubscribe" {...rateKpi("unsub", t.unsubs, t.delivered)} />
        </KpiStrip>
      </CardContent>
    </Card>
  );
}

// Live app: a preview of the template beside the performance card. The preview is clipped, so the expand button (or a
// click on it) opens the whole email in a dialog. The dialog only shows: changing it happens in the editor, so its
// one action leads there (designer 2026-12-15: one place to edit, with its content check and unsaved-changes guard).
// A viewer without the right sees Edit locked with why, and Make a copy (PRD AC-EC-TO-03).
function ContentCard({
  id,
  name,
  mayEdit,
  owner,
  onCopy,
}: {
  id: string;
  name: string;
  mayEdit: boolean;
  owner: string;
  onCopy: () => void;
}) {
  const details = detailsFor(id);
  const [open, setOpen] = useState(false);
  const sender = senderById(details.senderId ?? DEFAULT_SENDER_ID);
  const values = { ...SAMPLE_VALUES, ...(sender ? { sender_name: sender.name, sender_email: sender.email } : {}) };
  const subject = resolveTags(details.subject, values) || "No subject";
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>Content</h2>
        </CardTitle>
        {/* Quiet on purpose: the page header already has Edit, Send batch and ⋯ (designer 2026-12-15: too many buttons
            in one corner). An icon button with its name in a tooltip; the preview itself opens the email too. */}
        <CardAction>
          <Hint label="View full email">
            <Button size="icon-sm" variant="ghost" aria-label="View full email" onClick={() => setOpen(true)}>
              <Maximize2Icon />
            </Button>
          </Hint>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5 text-sm">
          <span className="font-medium">{subject}</span>
          {details.preheader && <span className="truncate text-muted-foreground">{resolveTags(details.preheader, values)}</span>}
        </div>
        {/* A clipped preview of the body (no fade: no gradients in the UI). A click opens the whole email; keyboard
            users have the icon button above, so the preview itself stays out of the tab order. */}
        <div
          aria-hidden
          onClick={() => setOpen(true)}
          className="email-canvas relative max-h-44 cursor-pointer overflow-hidden rounded-lg border p-4 transition-shadow select-none hover:ring-2 hover:ring-ring/30"
        >
          <div className="pointer-events-none">
            <EmailBody blocks={details.blocks} html={details.html} kind={details.kind} mode="preview" values={values} footer={false} />
          </div>
        </div>
      </CardContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>
              As {SAMPLE_VALUES.recipient_name} at {SAMPLE_VALUES.company_name} sees it
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">From</dt>
            <dd className="truncate">{sender ? `${sender.name} <${sender.email}>` : "–"}</dd>
            <dt className="text-muted-foreground">Subject</dt>
            <dd className="font-medium">{subject}</dd>
            {details.preheader && (
              <>
                <dt className="text-muted-foreground">Preheader</dt>
                <dd>{resolveTags(details.preheader, values)}</dd>
              </>
            )}
          </dl>
          <div className="email-canvas max-h-112 overflow-y-auto rounded-lg border p-6">
            <EmailBody blocks={details.blocks} html={details.html} kind={details.kind} mode="preview" values={values} />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Close</Button>
            </DialogClose>
            {!mayEdit && (
              <Button
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  onCopy();
                }}
              >
                <CopyIcon data-icon="inline-start" />
                Make a copy
              </Button>
            )}
            {mayEdit ? (
              <Button asChild>
                <Link href={`/templates/${id}/edit`}>
                  <PencilIcon data-icon="inline-start" />
                  Edit email
                </Link>
              </Button>
            ) : (
              <LockedTip reason={`Only ${ownerName(owner)} can edit. Copy it to change it.`}>
                <Button disabled>
                  <PencilIcon data-icon="inline-start" />
                  Edit email
                </Button>
              </LockedTip>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Performance trend (live app "Performance trend"): one point per sent batch, oldest first, rates in %. Batches
// under 20 delivered are left out (too few to judge). Series picker as on Overview's Send volume.

// Colours from the one metric map (lib/metric-colors.ts), as every other chart.
const TREND = {
  open: { label: "Open", color: METRIC_COLOR.opens },
  click: { label: "Click", color: METRIC_COLOR.clicks },
  reply: { label: "Reply", color: METRIC_COLOR.replies },
  bounce: { label: "Bounce", color: METRIC_COLOR.bounces },
  unsub: { label: "Unsubscribe", color: METRIC_COLOR.unsubs },
} satisfies ChartConfig;
type TrendKey = keyof typeof TREND;

function TrendCard({ batches }: { batches: ReportBatch[] }) {
  const [series, setSeries] = useState<TrendKey[]>(["open", "click", "reply"]);
  const usable = batches.filter((b) => b.metrics && b.metrics.delivered >= 20);
  const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
  const oldestFirst = [...usable].reverse();
  // Two batches on the same day would share an axis label: the later one gets " (2)".
  const labels = dedupe(oldestFirst.map((b) => (b.sentAt ? formatDate(b.sentAt) : batchTitle(b))));
  const points = oldestFirst.map((b, i) => {
    const m = b.metrics!;
    return {
      label: labels[i],
      open: pct(m.opens, m.delivered),
      click: pct(m.clicks, m.delivered),
      reply: pct(m.replies, m.delivered),
      bounce: pct(m.bounces, b.sent),
      unsub: pct(m.unsubs, m.delivered),
    };
  });
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>Performance trend</h2>
        </CardTitle>
        <CardAction>
          <div role="group" aria-label="Rates to show" className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {(Object.keys(TREND) as TrendKey[]).map((key) => {
              const on = series.includes(key);
              const last = on && series.length === 1;
              const cid = `trend-${key}`;
              return (
                <div key={key} className="flex items-center gap-2">
                  <Checkbox
                    id={cid}
                    checked={on}
                    disabled={last}
                    onCheckedChange={(c) => setSeries(c ? [...series, key] : series.filter((k) => k !== key))}
                    style={{ "--series": TREND[key].color } as CSSProperties}
                    // Off: a plain input box; on: the series colour (gold gets a dark tick), as Send volume.
                    className={cn(
                      "data-checked:border-(--series) data-checked:bg-(--series) data-checked:text-background disabled:opacity-100",
                      key === "click" && "data-checked:text-deep"
                    )}
                  />
                  <Label htmlFor={cid} className="gap-1.5 font-normal">
                    <span aria-hidden style={{ "--series": TREND[key].color } as CSSProperties} className="w-3 border-t-2 border-(--series)" />
                    {TREND[key].label}
                  </Label>
                </div>
              );
            })}
          </div>
        </CardAction>
      </CardHeader>
      <CardContent>
        {points.length < 2 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">The trend shows once two batches have 20 or more delivered.</p>
        ) : (
          <ChartContainer config={TREND} className="aspect-auto h-64 w-full">
            <LineChart data={points} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={10} minTickGap={24} />
              <YAxis tickLine={false} axisLine={false} width={44} unit="%" />
              <ChartTooltip content={<ChartTooltipContent indicator="line" formatter={(v, name) => `${TREND[name as TrendKey]?.label ?? name} ${v}%`} />} />
              {series.map((k) => (
                <Line key={k} dataKey={k} type="monotone" stroke={`var(--color-${k})`} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 4 }} isAnimationActive={false} />
              ))}
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Send history (live app "Send history"): one row per batch, columns in the live order (name, date, status,
// delivered, open, click, bounce, unsub, reply); the name opens its report. Live "Audience type" is not carried over
// (one tag-grouped contact book). Recipients count sits on line 2 of the name; tags have their own column. Dates are
// plain text: the status colour belongs only to the badge.

function BatchesCard({
  template,
  batches,
  viewer,
  sendingBlocked,
}: {
  template: Template;
  batches: ReportBatch[];
  viewer: Viewer;
  sendingBlocked?: string;
}) {
  const labels = batchLabels(batches);
  const rowOpen = useRowOpen();
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>
            Send history
          </h2>
        </CardTitle>
      </CardHeader>
      {batches.length === 0 ? (
        <CardContent>
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SendIcon />
            </EmptyMedia>
            <EmptyTitle>Not sent yet</EmptyTitle>
            <EmptyDescription>
              {template.status === "active" ? "Send a batch, or automate it on a schedule." : "Mark it active when the content is ready, then send a batch."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <SendButton template={template} viewer={viewer} sendingBlocked={sendingBlocked} />
          </EmptyContent>
        </Empty>
        </CardContent>
      ) : (
        // The table scrolls inside the card under a sticky header, at the card-table height (lib/scroll.ts).
        <CardContent>
        <div className={tableFrame}>
        <div className={SCROLL_CARD_TABLE_BOX}>
          <Table aria-label="Batches sent with this template" className={cn("min-w-[56rem] min-[1440px]:min-w-[60rem] max-[1439px]:[&_[data-slot=rate-value]]:flex-wrap max-[1439px]:[&_[data-slot=rate-value]]:gap-y-0 table-fixed [&_td]:px-3 [&_th]:px-3", stickyRules)}>
            {/* Batch takes the rest; the others at content width (px-3). Tags in their own column, as on Leads. */}
            <colgroup>
              <col />
              <col className="w-24" />
              <col className="w-33" />
              <col className="w-28" />
              <col className="w-28" />
              <col className="w-26" />
              <col className="w-22" />
              <col className="w-22" />
              <col className="w-20" />
              <col className="w-22" />
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead className={divider}>Batch</TableHead>
                <TableHead className={divider}>Tags</TableHead>
                {/* One time zone note for the whole column (PATTERNS 9.8). */}
                <TableHead className={divider}>Date ({WORKSPACE_TZ_LABEL})</TableHead>
                <TableHead className={divider}>Status</TableHead>
                <TableHead className={divider}>Delivery</TableHead>
                <TableHead className={divider}>Open</TableHead>
                <TableHead className={divider}>Click</TableHead>
                <TableHead className={divider}>Bounce</TableHead>
                <TableHead className={divider}>Unsub</TableHead>
                <TableHead className={divider}>Reply</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.map((b) => {
                const when = b.sentAt ?? b.scheduledFor;
                const m = b.metrics;
                const sender = senders.find((s) => s.id === b.senderId);
                const date = when ? formatDateTime(when) : `Created ${formatDate(b.createdOn)}`;
                const count = b.status === "sending" ? `${n(b.sent)}/${n(b.recipients)} sent` : `${n(b.recipients)} recipients`;
                const sub = count;
                const title = labels.get(b.id) ?? batchTitle(b);
                // Every row opens its batch on a click anywhere (PATTERNS 9.1): a draft to continue it, a failed one to
                // see why. The name stays the keyboard link.
                return (
                  <TableRow
                    key={b.id}
                    className="cursor-pointer"
                    onClick={rowOpen(`/batches/${b.id}/report`)}
                  >
                    <TableCell className={divider}>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <Link
                          href={`/batches/${b.id}/report`}
                          className="truncate rounded-sm font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {title}
                        </Link>
                        <Hint label={sender ? `From ${sender.email}` : undefined}>
                          <span className="truncate text-sm text-muted-foreground tabular-nums">{sub}</span>
                        </Hint>
                      </div>
                    </TableCell>
                    <TableCell className={divider}>
                      {/* Two tags, the rest behind "+N" (Self-upload). A batch with no tags (unlocked companies): blank, §9.7. */}
                      <div className="flex items-center gap-1">
                        {b.tags.slice(0, 2).map((t) => (
                          <Badge key={t} variant="secondary">
                            {t}
                          </Badge>
                        ))}
                        {b.tags.length > 2 && (
                          <Hint label={b.tags.slice(2).join(", ")}>
                            <Badge variant="outline" tabIndex={0} className="tabular-nums">
                              +{b.tags.length - 2}
                            </Badge>
                          </Hint>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className={cn(divider, "text-muted-foreground tabular-nums")}>
                      {date}
                    </TableCell>
                    <TableCell className={divider}>
                      <Hint label={b.reason}>
                        <span className="inline-flex rounded-full" tabIndex={b.reason ? 0 : undefined}>
                          <StatusBadge status={b.status} />
                        </span>
                      </Hint>
                    </TableCell>
                    {m && b.sent > 0 ? (
                      <>
                        <RateCell kind="delivery" part={m.delivered} whole={b.sent} className={divider} />
                        <RateCell kind="open" part={m.opens} whole={m.delivered} className={divider} />
                        <RateCell kind="click" part={m.clicks} whole={m.delivered} className={divider} />
                        <RateCell kind="bounce" part={m.bounces} whole={b.sent} className={divider} />
                        <RateCell kind="unsub" part={m.unsubs} whole={m.delivered} className={divider} />
                        <RateCell kind="reply" part={m.replies} whole={m.delivered} className={divider} />
                      </>
                    ) : (
                      Array.from({ length: 6 }, (_, i) => <TableCell key={i} className={divider} />)
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        </div>
        </CardContent>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Recipients of every send (live app "All recipients"): one event filter select with counts, search,
// Excel export of exactly what the filter shows (PRD Master v1.2.8), Resend to people it didn't reach
// (AC-EC-R-01..04: bounced, as a new batch, one copy per mailbox). Addresses that don't exist are left out and only
// counted (PRD/live app list them unticked).

type EventFilter = "all" | "delivered" | "opened" | "unopened" | "clicked" | "bounced" | "unsubscribed";

const FILTERS: { value: EventFilter; label: string; test: (r: RecipientRow) => boolean }[] = [
  { value: "all", label: "Any status", test: () => true },
  { value: "delivered", label: "Delivered", test: (r) => r.delivered },
  { value: "opened", label: "Opened", test: (r) => r.opened },
  { value: "unopened", label: "Didn't open", test: (r) => r.delivered && !r.opened },
  { value: "clicked", label: "Clicked", test: (r) => r.clicked },
  { value: "bounced", label: "Bounced", test: (r) => r.bounced },
  { value: "unsubscribed", label: "Unsubscribed", test: (r) => r.unsubscribed },
];

// Same words and tones as the batch report's Recipients tab.
const EVENT_BADGE: Record<RecipientEvent, { label: string; variant: "secondary" | "info" | "success" | "destructive" | "warning" | "outline" }> = {
  pending: { label: "Queued", variant: "outline" },
  delivered: { label: "Delivered", variant: "secondary" },
  opened: { label: "Opened", variant: "info" },
  clicked: { label: "Clicked", variant: "success" },
  bounced: { label: "Bounced", variant: "destructive" },
  unsubscribed: { label: "Unsubscribed", variant: "warning" },
  complained: { label: "Marked as spam", variant: "destructive" },
};

const PAGE = 20;

type Row = RecipientRow & { batchId: string; batchName: string };

/** Mock: about half of the bounced addresses no longer exist (live app isDeadAddress); Resend leaves them out. */
const isDead = (r: Row) => r.bounced && r.email.length % 2 === 0;

function RecipientsCard({
  template,
  batches,
  viewer,
  sendingBlocked,
}: {
  template: Template;
  batches: ReportBatch[];
  viewer: Viewer;
  sendingBlocked?: string;
}) {
  const labels = useMemo(() => batchLabels(batches), [batches]);
  const rows = useMemo<Row[]>(
    () =>
      batches
        .filter((b) => b.sent > 0 && b.metrics)
        .flatMap((b) =>
          recipientRows(b)
            .filter((r) => r.status !== "pending")
            .map((r) => ({ ...r, batchId: b.id, batchName: labels.get(b.id) ?? batchTitle(b) }))
        )
        // Latest activity first, across every batch.
        .sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "")),
    [batches, labels]
  );
  const [filter, setFilter] = useState<EventFilter>("all");
  const [batchPick, setBatchPick] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [resending, setResending] = useState(false);

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.value, rows.filter(f.test).length])) as Record<EventFilter, number>,
    [rows]
  );
  // One resend per mailbox (live app dedupes by email). Only addresses that still exist, so the count on the button is
  // what goes out.
  const { eligible, dead } = useMemo(() => {
    const seen = new Map<string, Row>();
    for (const r of rows) if (r.bounced && !seen.has(r.email)) seen.set(r.email, r);
    const all = [...seen.values()];
    // Already in a Resend: not offered again.
    const resent = new Set(batches.flatMap((b) => b.resentTo?.map((r) => r.email) ?? []));
    return { eligible: all.filter((r) => !isDead(r) && !resent.has(r.email)), dead: all.filter(isDead).length };
  }, [rows, batches]);

  const q = query.trim().toLowerCase();
  const test = FILTERS.find((f) => f.value === filter)!.test;
  const matched = rows.filter(
    (r) =>
      test(r) &&
      (!batchPick.length || batchPick.includes(r.batchId)) &&
      (!q || r.email.includes(q) || r.name.toLowerCase().includes(q))
  );
  // The Batch filter keeps ids (two batches can share a name); it shows each batch's label from this page.
  const batchIds = [...new Set(rows.map((r) => r.batchId))];
  const labelOf = (id: string) => labels.get(id) ?? id;
  const idOf = new Map(batchIds.map((id) => [labelOf(id), id]));
  const filterCount = (filter !== "all" ? 1 : 0) + batchPick.length;
  const clearFilters = () => {
    setFilter("all");
    setBatchPick([]);
    setLimit(PAGE);
  };
  const chips = [
    ...(filter !== "all"
      ? [{ key: "event", label: "Status", value: FILTERS.find((f) => f.value === filter)!.label, remove: () => setFilter("all") }]
      : []),
    ...batchPick.map((b) => ({ key: `b-${b}`, label: "Batch", value: labelOf(b), remove: () => setBatchPick(batchPick.filter((x) => x !== b)) })),
  ];
  const shown = matched.slice(0, limit);
  const resendReason = sendBlockedReason(template, viewer, sendingBlocked);

  return (
    <Card size="sm" id="recipients" className="scroll-mt-20">
      {/* One line, as the Leads card headers: title left; search, Filter, Export on the right. Chips under it; the total
          only in the footer. Resend is a note above the table: it sends real email, so it sits next to who it reaches, and
          only shows while someone is left to resend to. */}
      <CardHeader className="grid-cols-[auto_minmax(0,1fr)]">
        <CardTitle className="self-center">
          <h2>All recipients</h2>
        </CardTitle>
        <CardAction className="row-span-1 flex min-w-0 items-center gap-2 self-center">
          {/* Nothing to search or filter before the first batch. */}
          {rows.length > 0 && (
          <>
          <InputGroup className="h-7 w-64 min-w-28 shrink">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search recipients"
              placeholder="Search name or email"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
            />
          </InputGroup>
          {/* Filter: Status (one select with counts) and Batch (MultiSelect). Active values show as chips below. */}
          <FilterPopover count={filterCount} onClearAll={clearFilters}>
            <FilterSelect
              // "Status" like the column it filters, "Any status" like Leads.
              label="Status"
              allLabel="Any status"
              allCount={counts.all}
              value={filter === "all" ? undefined : filter}
              options={FILTERS.filter((f) => f.value !== "all").map((f) => ({ value: f.value, label: f.label, count: counts[f.value] }))}
              onChange={(v) => {
                setFilter((v ?? "all") as EventFilter);
                setLimit(PAGE);
              }}
            />
            {batchIds.length > 1 && (
              <FilterMultiSelect
                label="Batch"
                options={batchIds.map(labelOf)}
                value={batchPick.map(labelOf)}
                onChange={(v) => {
                  setBatchPick(v.map((l) => idOf.get(l)).filter((x): x is string => Boolean(x)));
                  setLimit(PAGE);
                }}
                placeholder="Any batch"
                searchPlaceholder="Search batches"
              />
            )}
          </FilterPopover>
          </>
          )}
          {rows.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={matched.length === 0}
              onClick={() =>
                toast.success(`Exporting ${n(matched.length)} recipients`, { description: "The .xlsx file downloads when it's ready." })
              }
            >
              <FileSpreadsheetIcon data-icon="inline-start" />
              Export
            </Button>
          )}
        </CardAction>
      </CardHeader>

      {rows.length === 0 ? (
        <CardContent className="text-sm text-muted-foreground">People show here after the first batch.</CardContent>
      ) : (
        <CardContent className="flex flex-col gap-2">
          <FilterChips
            className="mb-1"
            chips={chips.map((chip) => ({
              ...chip,
              onRemove: () => {
                chip.remove();
                setLimit(PAGE);
              },
            }))}
            onClearAll={clearFilters}
          />
          {eligible.length > 0 && (
            // Warning amber: mail bounced, worth a look; not an error.
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-warning/40 bg-warning-soft py-2 dark:border-border dark:bg-muted pr-2 pl-3 text-sm">
              <MailXIcon aria-hidden className="size-4 shrink-0 text-warning-soft-foreground" />
              <p className="min-w-0 flex-1 text-muted-foreground tabular-nums">
                <span className="font-medium text-foreground">
                  {n(eligible.length)} {eligible.length === 1 ? "person" : "people"} didn&apos;t get this email.
                </span>{" "}
                {dead > 0 ? "Their mail bounced; addresses that don't exist are left out." : "Their mail bounced."}
              </p>
              <LockedTip reason={resendReason}>
                <Button
                  variant="outline"
                  size="sm"
                  className="tabular-nums"
                  disabled={Boolean(resendReason)}
                  onClick={() => setResending(true)}
                >
                  <SendIcon data-icon="inline-start" />
                  Resend to {n(eligible.length)}
                </Button>
              </LockedTip>
            </div>
          )}
          {matched.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border py-10 text-sm text-muted-foreground">
              No results.
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("");
                  clearFilters();
                }}
              >
                Clear filters
              </Button>
            </div>
          ) : (
            // Scrolls inside the card at the card-table height (lib/scroll.ts); the next page loads near the bottom.
            <div
              className={cn(tableFrame, SCROLL_CARD_TABLE_BOX)}
              onScroll={(e) => {
                const el = e.currentTarget;
                if (el.scrollTop + el.clientHeight > el.scrollHeight - 120 && limit < matched.length) setLimit((l) => l + PAGE);
              }}
            >
              <Table aria-label="Recipients of this template" className={cn("min-w-[56rem] min-[1440px]:min-w-[60rem] table-fixed [&_td]:px-3 [&_th]:px-3", stickyRules)}>
                {/* Email takes the rest; the others at content width (px-3); Note is mostly empty and wraps. */}
                <colgroup>
                  <col />
                  <col className="w-36" />
                  <col className="w-36" />
                  <col className="w-30" />
                  <col className="w-18" />
                  <col className="w-18" />
                  <col className="w-46" />
                  <col className="w-32" />
                </colgroup>
                <TableHeader>
                  <TableRow>
                    <TableHead className={divider}>Email</TableHead>
                    <TableHead className={divider}>Name</TableHead>
                    <TableHead className={divider}>Batch</TableHead>
                    <TableHead className={divider}>Status</TableHead>
                    <TableHead className={divider}>Opens</TableHead>
                    <TableHead className={divider}>Clicks</TableHead>
                    <TableHead className={divider}>Last activity ({WORKSPACE_TZ_LABEL})</TableHead>
                    <TableHead className={divider}>Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((r) => {
                    const s = EVENT_BADGE[r.status];
                    return (
                      <TableRow key={r.id}>
                        <TableCell className={divider}>
                          <span className="block truncate font-medium" title={r.email}>
                            {r.email}
                          </span>
                        </TableCell>
                        <TableCell className={divider}>
                          <span className="block truncate" title={r.name}>
                            {r.name}
                          </span>
                        </TableCell>
                        <TableCell className={divider}>
                          <Link
                            href={`/batches/${r.batchId}/report`}
                            className="-mx-0.5 block truncate rounded-sm px-0.5 font-medium tabular-nums hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            {r.batchName}
                          </Link>
                        </TableCell>
                        <TableCell className={divider}>
                          <Badge variant={s.variant}>{s.label}</Badge>
                        </TableCell>
                        <TableCell className={cn(divider, "tabular-nums")}>{r.opens ? n(r.opens) : ""}</TableCell>
                        <TableCell className={cn(divider, "tabular-nums")}>{r.clicks ? n(r.clicks) : ""}</TableCell>
                        <TableCell className={cn(divider, "text-muted-foreground tabular-nums")}>
                          {r.lastActivity ? formatDateTime(r.lastActivity) : ""}
                        </TableCell>
                        <TableCell className={cn(divider, "text-sm whitespace-normal text-muted-foreground")}>
                          {isDead(r) ? "Address doesn't exist" : ""}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {matched.length > 0 && (
            <p className="text-sm text-muted-foreground tabular-nums">
              Showing {n(shown.length)} of {n(matched.length)}
            </p>
          )}
        </CardContent>
      )}

      {resending && <ResendDialog template={template} batches={batches} rows={eligible} dead={dead} onOpenChange={setResending} />}
    </Card>
  );
}

function ResendDialog({
  template,
  batches,
  rows,
  dead,
  onOpenChange,
}: {
  template: Template;
  batches: ReportBatch[];
  /** Bounced addresses that still exist, one per mailbox. */
  rows: Row[];
  /** Bounced addresses that don't exist: left out, only counted. */
  dead: number;
  onOpenChange: (open: boolean) => void;
}) {
  const [picked, setPicked] = useState(() => new Set(rows.map((r) => r.id)));
  const toggle = (id: string, on: boolean) =>
    setPicked((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  // The Resend button leaves with the last person to resend to.
  const focus = useFocusReturn(() => document.querySelector<HTMLElement>("#recipients input[type=search]"));
  const done = useRef(false);

  function resend() {
    if (done.current) return;
    done.current = true;
    const people = rows.filter((r) => picked.has(r.id));
    const from = batches.filter((b) => people.some((r) => r.batchId === b.id));
    addCreatedBatch({
      id: `n${Date.now().toString(36)}`,
      name: "Resend",
      templateId: template.id,
      campaignId: from[0].campaignId,
      senderId: from[0].senderId,
      tags: [...new Set(from.flatMap((b) => b.tags))],
      status: "sending",
      recipients: people.length,
      sent: 0,
      createdOn: NOW.slice(0, 10),
      sentAt: NOW,
      operatorId: CURRENT_USER_ID,
      email: emailSnapshot(template.id),
      resentTo: people.map(({ name, company, email, domain }) => ({ name, company, email, domain })),
      metrics: {
        delivered: 0,
        opens: 0,
        clicks: 0,
        bounces: 0,
        unsubs: 0,
        replies: 0,
        complaints: 0,
        botOpens: 0,
        botClicks: 0,
        totalOpens: 0,
        totalClicks: 0,
        forwarded: 0,
      },
    });
    toast.success(`Resend queued for ${n(people.length)} ${people.length === 1 ? "person" : "people"}`, {
      description: "Unsubscribed or blocked addresses are skipped.",
    });
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" {...focus}>
        <DialogHeader>
          <DialogTitle>Resend to people it didn&apos;t reach</DialogTitle>
          <DialogDescription className="tabular-nums">
            It goes out as a new batch.
            {dead > 0 && ` ${n(dead)} ${dead === 1 ? "address doesn't" : "addresses don't"} exist and ${dead === 1 ? "is" : "are"} left out.`}
          </DialogDescription>
        </DialogHeader>
        <ul className={cn("-mx-1 flex flex-col", SCROLL_DIALOG_LIST)}>
          {rows.map((r) => (
            <li key={r.id}>
              <Label className="flex items-center gap-3 rounded-md px-1 py-2 font-normal hover:bg-muted/50">
                <Checkbox checked={picked.has(r.id)} onCheckedChange={(v) => toggle(r.id, v === true)} />
                <span className="min-w-0 flex-1 truncate">{r.email}</span>
              </Label>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button disabled={picked.size === 0} onClick={resend}>
            Resend {n(picked.size)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------

// The Automation card: the shared AutomationPanel (same as the Automate dialog on the Templates list).
function AutomationCard({ templateId, viewer }: { templateId: string; viewer: Viewer }) {
  return (
    <Card size="sm" id="automation" className="scroll-mt-20">
      <CardContent>
        <AutomationPanel templateId={templateId} viewer={viewer} title={<h2 className="font-medium">Automation</h2>} />
      </CardContent>
    </Card>
  );
}

function LinksCard({ links, sent }: { links: { url: string; clicks: number }[]; sent: boolean }) {
  // Live app "Link performance": a table of every link with its clicks. Share = this link's part of all clicks.
  const total = links.reduce((x, l) => x + l.clicks, 0);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <h2>Link performance</h2>
        </CardTitle>
      </CardHeader>
      {links.length === 0 ? (
        <CardContent className="text-sm text-muted-foreground">{sent ? "No link was clicked yet." : "Clicked links show here after the first batch."}</CardContent>
      ) : (
        <CardContent>
        <div className={tableFrame}>
          <Table aria-label="Clicks per link" className="table-fixed">
            <colgroup>
              <col />
              <col className="w-28" />
              <col className="w-28" />
            </colgroup>
            <TableHeader className="bg-table-head">
              <TableRow>
                <TableHead className={divider}>Link</TableHead>
                <TableHead className={divider}>Clicks</TableHead>
                <TableHead className={divider}>Share</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {links.map((l) => {
                const short = l.url.replace(/^https?:\/\//, "");
                return (
                  <TableRow key={l.url}>
                    <TableCell className={divider}>
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="-mx-0.5 block truncate rounded-sm px-0.5 font-medium hover:bg-muted" title={short}>
                        {short}
                      </a>
                    </TableCell>
                    <TableCell className={cn(divider, "tabular-nums")}>{n(l.clicks)}</TableCell>
                    <TableCell className={cn(divider, "tabular-nums text-muted-foreground")}>{total ? `${((l.clicks / total) * 100).toFixed(1)}%` : ""}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        </CardContent>
      )}
    </Card>
  );
}

function GoneState() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchIcon />
        </EmptyMedia>
        <EmptyTitle>This template isn&apos;t here any more</EmptyTitle>
        <EmptyDescription>It was deleted, or it was a copy that wasn&apos;t saved.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="sm" asChild>
          <Link href="/templates">Back to Templates</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
