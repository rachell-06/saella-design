"use client";

// Overview: the email metrics dashboard, matched to the live app (app/dashboard/email/metrics/page.tsx +
// components/email/EmailMetricsDashboard.tsx), in Saella's look.
//   Gate: until every Get started step is done (by data or by a tick) the page shows the checklist, not numbers.
//   Toolbar: Campaign / Template / Sender view on the left; campaign and period on the right (default all, 30 days).
//   Campaign view: 4 KPIs (2×2) + See more (6) beside the Funnel (Sent → Replied), a bounce warning when a recipient
//   domain is flagged, Send volume, Campaign leaderboard (every campaign, up to 10, no chart), or with a campaign picked
//   its details and Templates in this campaign. No template leaderboard here.
//   Template view: 4 KPIs + See more, a chart of the same ranked rows as the leaderboard (same order and metric), then
//   the full Template leaderboard.
//   Sender view: 4 KPIs + See more, Sender board, Deliverability by recipient domain (only here; the live app shows
//   it on the Campaign view too). The Campaign view links to it when a domain's bounce rate is flagged (RATE_BANDS:
//   5% or more, 20+ sent; PATTERNS 9.1).
// Toolbar filters (designer 2026-12-01), one searchable picker each: Campaign view "All campaigns"; Template view
//   "All campaigns" + "All templates" (the list narrowed by the campaign); Sender view "All senders" only. A picked
//   template or sender scopes the whole view: KPIs, the chart and the boards count only its sends, its row highlighted.
// URL: ?view=campaign|template|sender &window=7|14|30|90|180|year|range (&from=&to=) &campaign=<id> &template=<id>
//   &sender=<id>.
// Preview states (?state=): new (fresh workspace), empty (set up, nothing sent: checklist on its last step),
// paused (workspace auto-paused), bounce (two recipient domains past the bounce warning), loading, error (Saella
// states; the live app has neither).
// Loading (PATTERNS.md §9.17): the header and toolbar render at once; KPIs, Send volume and the boards each load on
// their own (SectionLoader), each showing its real frame with the numbers missing. ?slow=1 simulates a slow
// workspace (KPIs 1.5s, chart 4s, boards 8s); ?slow=fail makes Send volume fail and the boards pass 15s on the first
// try, Retry then works.
// Saella over the live app: the paused alert, Template view rates pooled over all templates.

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDownIcon, ChevronUpIcon, CircleAlertIcon, CirclePauseIcon, InboxIcon, PlusIcon, RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import { type Campaign, TODAY } from "@/lib/mock/campaigns";
import { isArchived } from "@/lib/mock/campaign-store";
import { addCampaign, useCampaignStore, useCurrentCampaigns } from "@/lib/mock/created-campaigns";
import { senders } from "@/lib/mock/workspace";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NewCampaignDialog, starterHref } from "@/components/features/new-campaign-dialog";
import { ChartCard } from "@/components/saella/chart-card";
import { cn } from "@/lib/utils";
import { usePageScrolled } from "@/lib/use-page-scrolled";
import { KpiStrip, KpiStripItem } from "@/components/saella/kpi-strip";
import { UpdatedIndicator } from "@/components/saella/loading-status";
import { rateBand, rateKpi } from "@/components/saella/rate-meter";
import { SectionLoader, combineLoads, useSectionLoad } from "@/components/saella/section-loader";
import { slowDelay, slowModeOf } from "@/lib/mock/delay";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CampaignPicker, FilterPicker, type PickerItem } from "./campaign-picker";
import { FunnelCard, FunnelFrame } from "./funnel-card";
import {
  CampaignDetailCard,
  CampaignLeaderboard,
  DeliverabilityCard,
  SenderBoard,
  TemplateLeaderboard,
  TemplatesInCampaign,
} from "./leaderboards";
import {
  type GroupRow,
  type Totals,
  WINDOWS,
  type WindowKey,
  type DomainRow,
  byRecipientDomain,
  groupBy,
  ratio,
  resolveSpan,
  sentIn,
  sum,
  trend,
  workspaceCounts,
} from "./metrics";
import { BOARD_COLUMNS, BoardSkeleton } from "./overview-skeletons";
import { PeriodPicker } from "@/components/saella/period-picker";
import { DEFAULT_SERIES, SERIES, SendTrend, SendTrendFrame, SeriesPicker, type SeriesKey } from "./send-trend";
import { NothingSentYet, useSetupHidden } from "./nothing-sent";
import { SetupStepsDialog, type SetupStepKey } from "./setup-guide";
import { REQUIRED_STEPS, useSetupDone } from "@/lib/mock/setup-progress";

const VIEWS = [
  { value: "campaign", label: "Campaign" },
  { value: "template", label: "Template" },
  { value: "sender", label: "Sender" },
] as const;
type View = (typeof VIEWS)[number]["value"];
const PRESETS = WINDOWS.filter((w) => w.value !== "range");

const n = (x: number) => x.toLocaleString("en-US");
const pct = (r: number | null) => (r === null ? undefined : `${(r * 100).toFixed(1)}%`);
/** Fewer than 20 sends: too few to judge (DESIGN §2), so such rows can't be "best". */
const LOW = 20;

// Every sending domain of the workspace, for the Sender board's domain filter (live app senderDomains).
const SENDER_DOMAINS = [...new Set(senders.map((s) => s.email.split("@")[1]))].sort();

// Recipient domains whose bounce rate the Deliverability card colours (RATE_BANDS warning or danger), worst first.
// Under 20 sent is "too few to judge" there, so not flagged here either; "Others" is not a domain.
function flaggedDomains(rows: DomainRow[]) {
  return rows
    .filter((d) => !d.others && d.totals.sends >= 20 && rateBand("bounce", d.totals.bounces / d.totals.sends) !== "good")
    .sort((a, b) => b.totals.bounces / b.totals.sends - a.totals.bounces / a.totals.sends);
}

// ?state=bounce: two domains past the 5% bounce warning (the mock data has none).
const BOUNCE_PREVIEW: Record<string, number> = { "outlook.com": 0.061, "kinabalu-trading.my": 0.054 };
function withBouncePreview(rows: DomainRow[]): DomainRow[] {
  return rows.map((d) => {
    const r = BOUNCE_PREVIEW[d.name];
    if (!r) return d;
    const bounces = Math.round(d.totals.sends * r);
    return { ...d, totals: { ...d.totals, bounces, delivered: d.totals.sends - bounces } };
  });
}

// Which Get started steps the workspace already has, per preview state; none for ?state=new. Undefined: the shared
// progress decides (all six, unless the workspace is fresh after onboarding).
function baseSteps(state: string | null): Set<SetupStepKey> | undefined {
  if (state === "new") return new Set();
  if (state === "empty") return new Set(["company", "data", "campaign", "template", "domain"]);
  return undefined;
}

export function OverviewScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const state = params.get("state");
  const view: View = VIEWS.some((v) => v.value === params.get("view")) ? (params.get("view") as View) : "campaign";
  const windowKey: WindowKey = WINDOWS.some((w) => w.value === params.get("window"))
    ? (params.get("window") as WindowKey)
    : "30";
  const from = params.get("from");
  const to = params.get("to");
  // Campaigns as of now (this session's creates, edits, archive, deletes, template moves and status; PATTERNS 9.7 one
  // data source). Archived ones stay for their sends (a board row reads Archived) but leave the picker and the lists.
  const campaigns = useCurrentCampaigns();
  const campaignState = useCampaignStore();
  const listed = useMemo(() => campaigns.filter((c) => !isArchived(c.id, campaignState)), [campaigns, campaignState]);
  const campaign = campaigns.find((c) => c.id === params.get("campaign"));
  // Template filter: the templates of the picked campaign, or of every listed one (each named with its campaign).
  const templateItems = useMemo<PickerItem[]>(
    () =>
      (campaign ? [campaign] : listed).flatMap((c) =>
        c.templates.map((t) => ({ id: t.id, name: t.name, sub: campaign ? undefined : c.name }))
      ),
    [campaign, listed]
  );
  const senderItems = useMemo<PickerItem[]>(() => senders.map((s) => ({ id: s.id, name: s.name || s.email })), []);
  // Each applies on its own tab only; one the list no longer has (another campaign picked) reads as all.
  const template = view === "template" ? templateItems.find((t) => t.id === params.get("template")) : undefined;
  const sender = view === "sender" ? senderItems.find((x) => x.id === params.get("sender")) : undefined;

  function setParam(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  // Gate (live app metrics/page.tsx): done by data or ticked by hand. Progress and ticks are shared with the agent's
  // guided start (lib/mock/setup-progress.ts), so a tick here moves the guide on.
  const base = useMemo(() => baseSteps(state), [state]);
  const { proven, marked, done } = useSetupDone(base);
  const [creating, setCreating] = useState(false);
  // The optional Social step never holds the numbers back.
  const gated = REQUIRED_STEPS.some((s) => !done.has(s.key));
  const [setupHidden, setSetupHidden] = useSetupHidden();
  const neverSent = state === "new" || state === "empty";

  const span = useMemo(() => resolveSpan(windowKey, from, to), [windowKey, from, to]);
  // The Sender view is always the whole workspace (designer 2026-12-01): a sender's health is counted over every
  // campaign, so it has no campaign filter and ignores one picked on another tab.
  // A picked template or sender narrows every section of its view to its own sends.
  const list = useMemo(
    () =>
      neverSent
        ? []
        : sentIn(campaigns, span, view === "sender" ? undefined : campaign?.id).filter(
            (b) => (!template || b.templateId === template.id) && (!sender || b.senderId === sender.id)
          ),
    [neverSent, campaigns, span, campaign, view, template, sender]
  );
  const totals = sum(list);
  const loading = state === "loading";
  const failed = state === "error";
  const [series, setSeries] = useState<SeriesKey[]>(DEFAULT_SERIES);
  const [more, setMore] = useState(false);
  const scrolled = usePageScrolled();

  const campaignRows = useMemo(() => groupBy(list, "campaign", campaigns, campaignState.archived), [list, campaigns, campaignState]);
  const templateRows = useMemo(() => groupBy(list, "template", campaigns), [list, campaigns]);
  const senderRows = useMemo(() => groupBy(list, "sender", campaigns), [list, campaigns]);
  const points = useMemo(() => trend(list, span), [list, span]);
  // Recipient-level rows are heavy: only built on the views that show them.
  const domains = useMemo(() => {
    const rows = view === "template" ? [] : byRecipientDomain(list);
    return state === "bounce" ? withBouncePreview(rows) : rows;
  }, [view, list, state]);
  const flagged = useMemo(() => flaggedDomains(domains), [domains]);

  /** Campaign view warning → Sender view, same filters, scrolled to the Deliverability card once it has loaded. */
  function viewDomainsInSender() {
    setParam({ view: "sender" });
    const until = Date.now() + 15000;
    const timer = window.setInterval(() => {
      const el = document.getElementById("deliverability");
      if (el || Date.now() > until) window.clearInterval(timer);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 200);
  }

  // Each section loads on its own, keyed by the filters it depends on (PATTERNS.md §9.17).
  const slow = slowModeOf(params.get("slow"));
  const filterKey = [view, windowKey, from, to, campaign?.id ?? "all", template?.id ?? "all", sender?.id ?? "all"].join(":");
  const kpiLoad = useSectionLoad(`overview:kpis:${filterKey}`, { delayMs: slowDelay(slow, "quick"), forceLoading: loading });
  const chartLoad = useSectionLoad(`overview:chart:${filterKey}`, {
    delayMs: slowDelay(slow, "chart"),
    fail: slow === "fail" ? "error" : undefined,
    forceLoading: loading,
  });
  const boardLoad = useSectionLoad(`overview:boards:${filterKey}`, {
    delayMs: slowDelay(slow, "table"),
    fail: slow === "fail" ? "stall" : undefined,
    forceLoading: loading,
  });
  const updating = combineLoads([kpiLoad, chartLoad, boardLoad]);

  if (gated) {
    return (
      <>
        <PageHeader title="Overview" description="Your email performance at a glance." />
        {/* Overview, empty; the steps over it in a modal until the user closes it (designer 2026-12-08). */}
        <NothingSentYet onShowSteps={() => setSetupHidden(false)} />
        <SetupStepsDialog open={!setupHidden} onOpenChange={(o) => setSetupHidden(!o)} proven={proven} marked={marked} />
      </>
    );
  }

  const hasData = totals.batches > 0;

  return (
    <>
      {/* New campaign sits in the filter row, not the header. */}
      <PageHeader title="Overview" description="Your email performance at a glance." />
      <NewCampaignDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={(c, starter) => {
          const id = addCampaign(c);
          setCreating(false);
          // With a starter (live finishCampaign): straight into the editor on its first template.
          if (starter) {
            toast.success("Campaign created");
            router.push(starterHref(id, starter));
            return;
          }
          toast.success(`Created “${c.name}”`, { description: "Add a template to start sending." });
          router.push(`/campaigns?c=${encodeURIComponent(id)}`);
        }}
      />

      {/* Workspace auto-pause (PRD-02 BR-RULE-EC-18; Saella). No Resume: Saella lifts it and
          the held emails go out then. The same alert as the batch report (warning, as the amber
          "Auto-paused" badge); its action is what the user can do: remove the bounced addresses (decisions.md). */}
      {state === "paused" && (
        <Alert variant="warning">
          <CirclePauseIcon />
          <AlertTitle>Sending is paused for this workspace</AlertTitle>
          <AlertDescription>
            Bounces reached 10.4% over the last 7 days. Remove the addresses that bounced; Saella reviews and lifts the
            pause.
          </AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" asChild>
              <Link href="/contacts">Review lists</Link>
            </Button>
          </AlertAction>
        </Alert>
      )}

      {/* The views are the tabs' panels (TabsContent below), so each tab's aria-controls points at a real region. */}
      <Tabs
        value={view}
        onValueChange={(v) => setParam({ view: v === "campaign" ? null : v })}
        // Pulled up to the header (designer 2026-12-01: too much space between them): the page gap plus the toolbar's own
        // padding read as a gap of their own.
        className="-mt-3 gap-2 md:-mt-2 md:gap-2"
      >
      {/* Toolbar (live app): view tabs on the left, aligned with the filters on the right. It stays at the top while the
          views scroll under it (designer 2026-12-01: switching tabs no longer means scrolling back up). Its line spans the content column, flush with the cards. Was: full bleed to
          the page padding so the content doesn't show past its edges. */}
      <div
        className={cn(
          "sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b bg-background py-2 shadow-[-1.5rem_0_0_var(--background),1.5rem_0_0_var(--background)] transition-colors",
          // The line only once the views scroll under it (usePageScrolled).
          !scrolled && "border-transparent"
        )}
      >
          <TabsList aria-label="View">
            {VIEWS.map((v) => (
              <TabsTrigger key={v.value} value={v.value} className="px-4">
                {v.label}
              </TabsTrigger>
            ))}
          </TabsList>
        <div className="flex flex-wrap items-center gap-2">
          <UpdatedIndicator {...updating} className="mr-2" />
          {view !== "sender" && (
            <CampaignPicker
              // An archived campaign opened from its board row stays named in the picker.
              campaigns={campaign && !listed.includes(campaign) ? [...listed, campaign] : listed}
              value={campaign?.id ?? null}
              // A picked template outside the new campaign is dropped with it.
              onChange={(id) => {
                const t = params.get("template");
                const keep = !id || !t || campaigns.find((c) => c.id === id)?.templates.some((x) => x.id === t);
                setParam({ campaign: id, ...(keep ? {} : { template: null }) });
              }}
            />
          )}
          {view === "template" && (
            <FilterPicker
              items={templateItems}
              value={template?.id ?? null}
              onChange={(id) => setParam({ template: id })}
              noun="templates"
              label="Template"
            />
          )}
          {view === "sender" && (
            <FilterPicker
              items={senderItems}
              value={sender?.id ?? null}
              onChange={(id) => setParam({ sender: id })}
              noun="senders"
              label="Sender"
            />
          )}
          <PeriodPicker
            presets={PRESETS}
            value={span.key}
            from={from}
            to={to}
            label={span.key === "range" ? span.label : (WINDOWS.find((w) => w.value === span.key)?.label ?? "Last 30 days")}
            today={TODAY}
            className="w-44"
            onPreset={(v) => setParam({ window: v === "30" ? null : v, from: null, to: null })}
            onRange={(f, t) => setParam({ window: "range", from: f, to: t })}
          />
          {/* The page's one solid button, on the Campaign tab only (designer 2026-12-01: creating a campaign has nothing to
              do with the Template or Sender views). Creating adds the campaign to the shared session store and opens it
              on Campaigns (/campaigns?c=<id>). */}
          {view === "campaign" && (
            <Button size="sm" onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" />
              New campaign
            </Button>
          )}
        </div>
      </div>

      {/* Keyed by the view so switching tabs plays the panel's entrance (TabsContent). */}
      <TabsContent key={view} value={view} data-enter-list className="flex flex-col gap-4 text-base md:gap-6">
      {failed ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Couldn&apos;t load your metrics</AlertTitle>
          <AlertDescription>Your emails are still sending. Try again in a moment.</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => setParam({ state: null })}>
              <RotateCwIcon data-icon="inline-start" />
              Retry
            </Button>
          </AlertAction>
        </Alert>
      ) : (
        <>
          {view === "campaign" && campaign && (
            <CampaignDetailCard campaign={campaign} />
          )}

          {kpiLoad.status === "ready" && !hasData ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <InboxIcon />
                </EmptyMedia>
                <EmptyTitle>No batches in the selected window</EmptyTitle>
                <EmptyDescription>Nothing was sent {span.key === "range" ? `from ${span.label.replace(" – ", " to ")}` : `in the ${span.label}`}. Pick a longer period or another {template ? "template" : sender ? "sender" : "campaign"}.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {/* Campaign view: KPIs 2×2 on the left (2/3), Funnel on the right (1/3), same data and filters. */}
              <div className={cn(view === "campaign" && "grid items-start gap-4 md:gap-6 xl:grid-cols-3")}>
                <div className="flex flex-col gap-3 xl:col-span-2">
                  <SectionLoader
                    load={kpiLoad}
                    label="Key numbers"
                    skeleton={<Kpis view={view} totals={totals} templates={templateRows} senders={senderRows} campaigns={listed} loading more={more} />}
                  >
                    <Kpis view={view} totals={totals} templates={templateRows} senders={senderRows} campaigns={listed} loading={false} more={more} />
                  </SectionLoader>
                  <div className="flex justify-center">
                    <Button variant="ghost" size="sm" className="text-muted-foreground" aria-expanded={more} onClick={() => setMore((v) => !v)}>
                      {more ? "See less" : "See more"}
                      {more ? <ChevronUpIcon data-icon="inline-end" /> : <ChevronDownIcon data-icon="inline-end" />}
                    </Button>
                  </div>
                </div>
                {view === "campaign" && (
                  <SectionLoader
                    load={kpiLoad}
                    label="Funnel"
                    // In line with the card title.
                    noteClassName="top-5"
                    skeleton={<FunnelFrame />}
                  >
                    <FunnelCard totals={totals} />
                  </SectionLoader>
                )}
              </div>

              {view === "campaign" && (
                <>
                  {flagged.length > 0 && (
                    <Alert variant="warning">
                      <TriangleAlertIcon />
                      <AlertTitle>
                        High bounce at {flagged.length} recipient {flagged.length === 1 ? "domain" : "domains"} (
                        {flagged
                          .slice(0, 2)
                          .map((d) => `${d.name} ${pct(d.totals.bounces / d.totals.sends)}`)
                          .join(", ")}
                        {flagged.length > 2 ? `, +${flagged.length - 2}` : ""})
                      </AlertTitle>
                      <AlertAction>
                        <Button variant="outline" size="sm" onClick={viewDomainsInSender}>
                          View in Sender
                        </Button>
                      </AlertAction>
                    </Alert>
                  )}
                  {/* No period line under the title: the period picker above already says it. */}
                  <ChartCard
                    title="Send volume"
                    action={
                      <SeriesPicker
                        value={series}
                        onChange={(v) => setSeries((Object.keys(SERIES) as SeriesKey[]).filter((k) => v.includes(k)))}
                      />
                    }
                  >
                    <SectionLoader
                      load={chartLoad}
                      label="Send volume"
                      // On the top gridline, which it hides behind it.
                      noteClassName="top-0 right-0 bg-card pl-2"
                      skeleton={<SendTrendFrame points={points} />}
                    >
                      <SendTrend points={points} series={series} />
                    </SectionLoader>
                  </ChartCard>
                  <SectionLoader
                    load={boardLoad}
                    label="Leaderboards"
                    className="flex flex-col gap-4 md:gap-6"
                    note="placed"
                    skeleton={
                      <div className="flex flex-col gap-4 md:gap-6">
                        {campaign ? (
                          <BoardSkeleton title="Templates in this campaign" columns={BOARD_COLUMNS.templatesInCampaign} rows={3} note />
                        ) : (
                          <>
                            <BoardSkeleton
                              title="Campaign leaderboard"
                              columns={BOARD_COLUMNS.campaignLeaderboard}
                              // Every campaign shows, up to 10 (CampaignLeaderboard lists idle ones too).
                              rows={Math.min(listed.length, 10)}
                              ranked
                              controls
                              footer
                              note
                            />
                          </>
                        )}
                      </div>
                    }
                  >
                    {!campaign && campaignRows.length > 0 && (
                      <CampaignLeaderboard rows={campaignRows} campaigns={listed} onPick={(id) => setParam({ campaign: id })} />
                    )}
                    {/* No template leaderboard here: the Template tab has the full one. */}
                    {campaign && templateRows.length > 0 && <TemplatesInCampaign rows={templateRows} />}
                  </SectionLoader>
                </>
              )}

              {view === "template" && (
                <SectionLoader
                  load={boardLoad}
                  label="Template boards"
                  className="flex flex-col gap-4 md:gap-6"
                  note="placed"
                  stalledAt="top"
                  skeleton={
                    <div className="flex flex-col gap-4 md:gap-6">
                      <BoardSkeleton title="Top 6 by click rate" columns={[]} chartHeight={228} note />
                      <BoardSkeleton
                        title="Template leaderboard"
                        columns={BOARD_COLUMNS.templateLeaderboardFull}
                        rows={Math.min(templateRows.length, 10)}
                        ranked
                        controls
                        footer
                      />
                    </div>
                  }
                >
                  <TemplateLeaderboard rows={templateRows} full chart picked={template?.id} />
                </SectionLoader>
              )}

              {view === "sender" && (
                <SectionLoader
                  load={boardLoad}
                  label="Sender boards"
                  className="flex flex-col gap-4 md:gap-6"
                  note="placed"
                  stalledAt="top"
                  skeleton={
                    <div className="flex flex-col gap-4 md:gap-6">
                      <BoardSkeleton title="Sender board" columns={BOARD_COLUMNS.senders} rows={senderRows.length} pie note />
                      <BoardSkeleton title="Deliverability by recipient domain" columns={BOARD_COLUMNS.deliverability} rows={domains.length} />
                    </div>
                  }
                >
                  <SenderBoard rows={senderRows} domains={SENDER_DOMAINS} picked={sender?.id} />
                  <DeliverabilityCard rows={domains} />
                </SectionLoader>
              )}
            </>
          )}
        </>
      )}
      </TabsContent>
      </Tabs>
    </>
  );
}

/** nameNote: the note is a name (best template or sender), not words around numbers. */
type Cell = { label: string; value?: string; note?: string; nameNote?: boolean; muted?: boolean; tone?: "warning" | "danger"; detail?: string };

/** KpiStripItem props; while loading, the note keeps its words with "—" for its numbers ("—/— sent"), a name is "—"
 *  (PATTERNS.md §9.17). */
function cellProps({ nameNote, ...c }: Cell, loading: boolean) {
  if (!loading || !c.note) return { ...c, loading };
  return { ...c, loading, note: nameNote ? "—" : c.note.replace(/\d[\d,.]*/g, "—") };
}

/** KPI cells per view, as the live app lists them: four on top, the rest under "See more". */
function kpiCells(view: View, t: Totals, templates: GroupRow[], senders: GroupRow[], campaigns: Campaign[]): [Cell[], Cell[]] {
  if (view === "campaign") {
    const c = workspaceCounts(templates, campaigns);
    return [
      [
        { label: "Delivery rate", ...rateKpi("delivery", t.delivered, t.sends) },
        { label: "Open rate", ...rateKpi("open", t.opens, t.delivered) },
        { label: "Click rate", ...rateKpi("click", t.clicks, t.delivered) },
        { label: "Reply rate", ...rateKpi("reply", t.replies, t.delivered) },
      ],
      [
        { label: "Bounce rate", ...rateKpi("bounce", t.bounces, t.sends) },
        { label: "Unsubscribe rate", ...rateKpi("unsub", t.unsubs, t.delivered) },
        { label: "Total campaigns", value: n(c.totalCampaigns) },
        { label: "Active campaigns", value: n(c.activeCampaigns) },
        { label: "Total templates", value: n(c.totalTemplates) },
        { label: "Active templates", value: n(c.activeTemplates) },
      ],
    ];
  }
  if (view === "template") {
    // Pooled over all templates (sum of parts ÷ sum of wholes; PATTERNS 9.7), not the
    // live app's mean of each template's rate.
    const judged = templates.filter((r) => r.totals.delivered >= LOW);
    const best = judged.reduce<GroupRow | null>(
      (b, r) => ((ratio(r.totals.opens, r.totals.delivered) ?? -1) > (b ? (ratio(b.totals.opens, b.totals.delivered) ?? -1) : -1) ? r : b),
      null,
    );
    const sends = templates.reduce((x, r) => x + r.totals.sends, 0);
    return [
      [
        // Templates with a send in the period. Not "Active templates": on the Campaign tab that means status Active.
        { label: "Templates sent", value: n(templates.length), note: `${n(sends)} sends` },
        { label: "Open rate", ...rateKpi("open", t.opens, t.delivered) },
        { label: "Click rate", ...rateKpi("click", t.clicks, t.delivered) },
        { label: "Bounce rate", ...rateKpi("bounce", t.bounces, t.sends) },
      ],
      [
        { label: "Unsubscribe rate", ...rateKpi("unsub", t.unsubs, t.delivered) },
        {
          label: "Click-to-open",
          value: pct(ratio(t.clicks, t.opens)),
          note: `${n(t.clicks)}/${n(t.opens)} opened`,
        },
        { label: "Best open rate", value: best ? pct(ratio(best.totals.opens, best.totals.delivered)) : undefined, note: best?.name, nameNote: true },
      ],
    ];
  }
  const sendersSent = senders.length;
  const domainCount = new Set(senders.map((s) => s.domain).filter(Boolean)).size;
  const judged = senders.filter((r) => r.totals.sends >= LOW);
  const best = judged.reduce<GroupRow | null>(
    (b, r) => ((ratio(r.totals.delivered, r.totals.sends) ?? -1) > (b ? (ratio(b.totals.delivered, b.totals.sends) ?? -1) : -1) ? r : b),
    null,
  );
  return [
    [
      { label: "Active senders", value: n(sendersSent), note: `${domainCount} ${domainCount === 1 ? "domain" : "domains"}` },
      { label: "Total sent", value: n(t.sends) },
      { label: "Delivery rate", ...rateKpi("delivery", t.delivered, t.sends) },
      { label: "Bounce rate", ...rateKpi("bounce", t.bounces, t.sends) },
    ],
    [
      { label: "Open rate", ...rateKpi("open", t.opens, t.delivered) },
      { label: "Recipients", value: n(t.recipients) },
      { label: "Best delivery", value: best ? pct(ratio(best.totals.delivered, best.totals.sends)) : undefined, note: best?.name, nameNote: true },
    ],
  ];
}

function Kpis({
  view,
  totals,
  templates,
  senders,
  campaigns,
  loading,
  more,
}: {
  view: View;
  totals: Totals;
  templates: GroupRow[];
  senders: GroupRow[];
  /** The campaigns Overview lists (as of now, archived left out), for the workspace counts. */
  campaigns: Campaign[];
  loading: boolean;
  more: boolean;
}) {
  const [top, rest] = kpiCells(view, totals, templates, senders, campaigns);
  // Campaign view sits beside the Funnel: one strip in two columns, hairlines between cells and rows.
  if (view === "campaign") {
    return (
      <KpiStrip className="grid-flow-row grid-cols-2 divide-x-0 [&>*:nth-child(odd)]:border-r [&>*:not(:nth-last-child(-n+2))]:border-b">
        {(more ? [...top, ...rest] : top).map((c) => (
          <KpiStripItem key={c.label} {...cellProps(c, loading)} />
        ))}
      </KpiStrip>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <KpiStrip>
        {top.map((c) => (
          <KpiStripItem key={c.label} {...cellProps(c, loading)} />
        ))}
      </KpiStrip>
      {more && (
        <KpiStrip>
          {rest.map((c) => (
            <KpiStripItem key={c.label} {...cellProps(c, loading)} />
          ))}
        </KpiStrip>
      )}
    </div>
  );
}
