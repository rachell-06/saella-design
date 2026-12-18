"use client";

import { useEffect, useState } from "react";
import { CircleAlertIcon, ClockIcon, RotateCwIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

// The words of a long wait (PATTERNS.md §9.17), used by SectionLoader and by pages that show the
// "Updating…" state of a revisit.

const fmt = (x: number) => x.toLocaleString("en-US");

/**
 * The quiet note in a loading section's top-right corner after 1s (PATTERNS.md §9.17; designer 2026-12-18, was an
 * orange box with a spinner, a bar and a percent). Small grey words, no icon: the pulsing frame already says
 * "loading", the note says how long.
 * - usual case: "Loading · ~4s", from the usual duration (`estimateMs`).
 * - `total` set (rows arriving page by page): "Loading · 1,500 of 4,675". The demo has no real pages, so it advances
 *   one page at a time over `estimateMs`; in production the count is the rows received. No percent.
 * - past the usual duration: "Taking longer than usual".
 * The live region is always mounted, so screen readers announce "Loading <section>" when it appears and the switch to
 * "Taking longer than usual"; the ticking numbers sit outside it and are not announced.
 */
export function LoadingStatus({
  show,
  estimateMs = 8000,
  total,
  label,
  className,
}: {
  show: boolean;
  estimateMs?: number;
  total?: { count: number; unit: string; page?: number };
  /** The section, for screen readers only: "Loading key numbers". */
  label?: string;
  className?: string;
}) {
  const elapsed = useElapsed();
  const late = elapsed > estimateMs;
  let detail: string | null = null;
  if (!late && total && total.count > 0) {
    const page = total.page ?? 500;
    const pages = Math.ceil(total.count / page);
    const done = Math.min(total.count, Math.floor((elapsed / estimateMs) * pages) * page);
    detail = `${fmt(done)} of ${fmt(total.count)}`;
  } else if (!late) detail = `~${Math.max(1, Math.round(estimateMs / 1000))}s`;
  return (
    <p className={cn("text-xs whitespace-nowrap text-subtle-foreground tabular-nums", !show && "sr-only", className)}>
      <span aria-live="polite">
        {show && late && (
          <>
            {label && <span className="sr-only">{label}: </span>}
            Taking longer than usual
          </>
        )}
        {show && !late && (
          <>
            Loading
            {label && <span className="sr-only"> {label.toLowerCase()}</span>}
          </>
        )}
      </span>
      {show && detail && ` · ${detail}`}
    </p>
  );
}

/** Milliseconds since mount, ticking every 200ms. Starts at 0 on the server and on hydration. */
function useElapsed() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - start), 200);
    return () => window.clearInterval(id);
  }, []);
  return elapsed;
}

/** Over 15s: the request may still finish, but say so and offer Retry. Sits over the frame. */
export function SectionStalled({ label, onRetry, className }: { label: string; onRetry: () => void; className?: string }) {
  return (
    <Alert variant="warning" className={cn("max-w-lg shadow-card", className)}>
      <ClockIcon />
      <AlertTitle>Still loading {label.toLowerCase()}</AlertTitle>
      <AlertDescription>Other sections still work. Try again, or keep waiting.</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCwIcon data-icon="inline-start" />
          Retry
        </Button>
      </AlertAction>
    </Alert>
  );
}

/** The request failed: an Alert in place of the section. */
export function SectionError({ title, onRetry, className }: { title: string; onRetry: () => void; className?: string }) {
  return (
    <Alert variant="destructive" className={className}>
      <CircleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>The rest of the page is up to date. Try again in a moment.</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCwIcon data-icon="inline-start" />
          Retry
        </Button>
      </AlertAction>
    </Alert>
  );
}

/** "Updating… · Updated 2 min ago": a revisit shows the earlier copy at once while a fresh one loads. */
export function UpdatedIndicator({
  refreshing,
  updatedAt,
  className,
}: {
  refreshing: boolean;
  updatedAt: number | null;
  className?: string;
}) {
  const now = useNow(refreshing);
  return (
    <p aria-live="polite" className={cn("flex items-center gap-1.5 text-sm text-muted-foreground", className)}>
      {refreshing && (
        <>
          <Spinner aria-hidden role={undefined} aria-label={undefined} className="size-3.5 text-brand motion-reduce:animate-none" />
          <span>Updating…</span>
          {updatedAt !== null && now !== null && <span>· Updated {ago(now - updatedAt)}</span>}
        </>
      )}
    </p>
  );
}

/** The time now, ticking every 30s while `on`; null until mounted (the server render has no clock). */
function useNow(on: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const every = window.setInterval(tick, 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [on]);
  return now;
}

function ago(ms: number) {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return `${h} h ago`;
}
