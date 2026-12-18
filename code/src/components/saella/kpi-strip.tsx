import Link from "next/link";
import { ArrowDownRightIcon, ArrowRightIcon, ArrowUpRightIcon, CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/saella/hint";

export type MetricDelta = {
  /** Already formatted, e.g. "+4.2 pts" or "−12%". */
  value: string;
  direction: "up" | "down";
  /** Whether this change is good news. A falling bounce rate is good. */
  good: boolean;
  /** Grey, whatever the direction: for rates with no threshold (Open, Click, Reply, Unsub are never coloured,
   *  DESIGN.md §2 "Số liệu"). */
  neutral?: boolean;
  /** Comparison period, e.g. "vs last 30 days". */
  period: string;
};

// Joined KPI strip: one bordered row of cells divided by hairlines, for headline numbers (Studio Admin analytics). A
// small delta can sit next to the number. A value from too small a sample is greyed and its note says so
// (BR-RULE-EC-21). The one KPI pattern for Overview, Campaigns and the batch report. Rates come from rateKpi()
// (rate-meter.tsx): note "2,349 of 5,968 delivered", counts and threshold in a tooltip, warning/danger in
// soft-foreground text with an icon (only Bounce and Delivery, DESIGN.md §2).
export function KpiStrip({ children, className }: { children: React.ReactNode; className?: string }) {
  // data-enter-list: the tiles come in one after another with the page (globals.css "Page entrance").
  return (
    <dl data-enter-list className={cn("grid auto-cols-fr grid-flow-col divide-x rounded-lg border", className)}>
      {children}
    </dl>
  );
}

export function KpiStripItem({
  label,
  value,
  note,
  delta,
  detail,
  muted = false,
  tone,
  loading = false,
  href,
  hrefLabel,
  action,
}: {
  label: string;
  /** Formatted value; undefined shows a dash. */
  value?: string;
  /** One short line under the number, e.g. "466 opened". */
  note?: string;
  /** Change vs a previous period, shown small next to the number; its period goes in the tooltip. */
  delta?: MetricDelta;
  /** Counts behind the number, shown on hover instead of an extra line (e.g. "2,349 opened"). */
  detail?: string;
  /** Grey number: too few to judge, or not available yet. */
  muted?: boolean;
  /** A value past a threshold (e.g. bounce ≥ 5% warning, ≥ 10% danger); shown with an icon, never colour alone. */
  tone?: "warning" | "danger";
  /** The frame while the numbers load: the real label, a pulsing "—", and `note` as passed (its numbers as "—"). */
  loading?: boolean;
  /** Makes the whole cell a link, e.g. to the people behind the number (learned from Mailchimp). */
  href?: string;
  /** Accessible name for the link; defaults to the label. */
  hrefLabel?: string;
  /** One small button for the next step, at the cell's bottom right (Insights: "See posts", "Reply"). */
  action?: React.ReactNode;
}) {
  const flagged = tone && !muted && value;
  const Flag = tone === "danger" ? CircleAlertIcon : TriangleAlertIcon;
  const cell = (
    <div
      className={cn(
        "group/kpi relative flex min-w-0 flex-col gap-1 px-4 py-3",
        href && "transition-colors first:rounded-l-lg last:rounded-r-lg hover:bg-muted/50",
        // With an action: the button takes a column of its own at the bottom right, beside value and note.
        action && "grid grid-cols-[minmax(0,1fr)_auto] content-start gap-x-3 [&>dd]:col-start-1 [&>dt]:col-start-1"
      )}
    >
      {href && (
        // A stretched link keeps dt/dd direct children of the cell (an <a> may not wrap them inside a <dl>).
        <Link href={href} scroll={false} aria-label={hrefLabel ?? label} className="absolute inset-0 rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-ring/50" />
      )}
      <dt className="truncate text-sm text-muted-foreground">{label}</dt>
      {loading ? (
        // The real frame while the numbers load (PATTERNS.md §9.17): a light "—" that pulses, the value's line height.
        <dd className="text-2xl font-semibold tracking-title text-subtle-foreground/70 animate-pulse motion-reduce:animate-none">
          —
        </dd>
      ) : (
        <dd className="flex flex-wrap items-baseline gap-x-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-2xl font-semibold tracking-title tabular-nums",
              (muted || !value) && "text-subtle-foreground",
              flagged && (tone === "danger" ? "text-destructive-soft-foreground" : "text-warning-soft-foreground")
            )}
          >
            {flagged && <Flag aria-hidden className="size-5 shrink-0" />}
            {value ?? "–"}
            {flagged && <span className="sr-only">{tone === "danger" ? ", danger" : ", warning"}</span>}
          </span>
          {delta && value && !muted && <Delta delta={delta} />}
        </dd>
      )}
      {/* While loading the caller passes the note with "—" for its numbers ("—/— sent"): its words stay, and the
          strip does not move when the numbers arrive (PATTERNS.md §9.17). */}
      {note && loading && <dd className="min-w-0 text-sm text-muted-foreground">{note}</dd>}
      {note && !loading && (
        // Wraps rather than truncates, so a narrow strip keeps the whole note.
        <dd className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
          <span className="min-w-0">{note}</span>
          {/* R7: a linked cell says so before hover, with a small arrow that nudges on hover. */}
          {href && <ArrowRightIcon aria-hidden className="size-3.5 shrink-0 transition-transform group-hover/kpi:translate-x-0.5" />}
        </dd>
      )}
      {action && !loading && <dd className="relative z-10 col-start-2! row-span-3 row-start-1 self-end">{action}</dd>}
    </div>
  );
  if (!detail || loading) return cell;
  // Counts and threshold on hover or focus (shadcn Tooltip, not a native title).
  return (
    <Tooltip>
      <TooltipTrigger asChild>{cell}</TooltipTrigger>
      <TooltipContent className="max-w-64">{detail}</TooltipContent>
    </Tooltip>
  );
}

function Delta({ delta }: { delta: MetricDelta }) {
  const Arrow = delta.direction === "down" ? ArrowDownRightIcon : ArrowUpRightIcon;
  return (
    <Hint label={delta.period}>
      <span
        className={cn(
          "inline-flex items-center gap-0.5 text-sm font-medium tabular-nums",
          delta.neutral ? "text-muted-foreground" : delta.good ? "text-success-soft-foreground" : "text-destructive-soft-foreground"
        )}
      >
        <Arrow aria-hidden className="size-4" />
        {delta.value}
        <span className="sr-only">{delta.period}</span>
      </span>
    </Hint>
  );
}
