"use client";

import { useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRightIcon, UserRoundIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TrendPoint } from "./metrics";
import { DEFAULT_SERIES, SendTrend, SeriesPicker } from "./send-trend";

// Overview with nothing sent (designer 2026-12-08, third take, after Searchable / Reddit Ads and Rox on Mobbin): one
// frame, not three empty boxes. On top the KPI names with dashes, as the real strip; under them, two ways to start, as
// Rox offers "do it yourself" or "let the agent": the agent does it (Saella's own way, first), or follow the steps
// (opens the Get started modal). No chart, no table, no made-up numbers.

const KEY = "saella.setupHidden";
const EVENT = "saella:setup-hidden";
const read = () => {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

/** Whether the user closed the Get started steps (mock: for this browser session). */
export function useSetupHidden() {
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((on: boolean) => {
    try {
      if (on) sessionStorage.setItem(KEY, "1");
      else sessionStorage.removeItem(KEY);
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [hidden, set] as const;
}

const KPIS = ["Emails sent", "Open rate", "Reply rate", "Bounce rate"];
/** A start option: the whole card is the button; solid, so it sits clear of the blurred backdrop. */
const OPTION =
  "group h-auto w-full flex-col items-start justify-start gap-3 rounded-card bg-card p-5 text-left font-normal whitespace-normal shadow-xs";
/** The backdrop's month, shaped like a real workspace's (quiet weekdays, two big sends): opens per day; clicks and
 *  replies follow. Only ever seen blurred. */
const OPENS = [10, 70, 0, 90, 0, 60, 0, 0, 120, 130, 0, 80, 70, 0, 0, 170, 120, 0, 60, 80, 90, 0, 160, 1250, 0, 90, 100, 40, 450, 120];
const DAYS = ["Sep 28", "29", "30", "Oct 1", ...Array.from({ length: 26 }, (_, i) => String(i + 2))];
const BACKDROP: TrendPoint[] = OPENS.map((opens, i) => ({
  key: `d${i}`,
  label: DAYS[i],
  tip: "",
  sends: 0,
  delivered: 0,
  opens,
  clicks: Math.round(opens * 0.18),
  replies: Math.round(opens * 0.08),
}));

export function NothingSentYet({ onShowSteps }: { onShowSteps: () => void }) {
  return (
    <section aria-label="Your results" className="overflow-hidden rounded-card border bg-card">
      <dl className="grid grid-cols-2 divide-x border-b sm:grid-cols-4">
        {KPIS.map((k) => (
          <div key={k} className="flex flex-col gap-1 px-5 py-4">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="font-heading text-2xl text-subtle-foreground">—</dd>
          </div>
        ))}
      </dl>

      <div className="relative flex flex-col items-center gap-6 px-6 py-14">
        {/* Blurred backdrop (designer 2026-12-08: "blur the real chart"): Overview's own Send volume card, its title,
            series legend and line chart, with a month shaped like a real workspace's, blurred so no number reads; the
            middle fades to the card so the words and the two cards sit clear. */}
        <div aria-hidden inert className="pointer-events-none absolute inset-0 overflow-hidden select-none">
          <div className="flex flex-col gap-4 px-5 pt-4 opacity-40 blur-[4px]">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">Send volume</span>
              <SeriesPicker value={DEFAULT_SERIES} onChange={() => {}} />
            </div>
            <SendTrend points={BACKDROP} series={DEFAULT_SERIES} />
          </div>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_42%_50%_at_center,var(--card)_30%,transparent_100%)]" />
        </div>
        <div className="relative flex flex-col items-center gap-1 text-center">
          <h2 className="font-heading text-lg font-medium">No emails sent yet</h2>
          <p className="text-sm text-muted-foreground">Your numbers show here after your first send.</p>
        </div>
        <div className="relative grid w-full max-w-2xl gap-3 sm:grid-cols-2">
          <Button variant="outline" className={OPTION} asChild>
            <Link href="/agent?start=1">
              <SparklesIcon aria-hidden className="size-5 text-primary-soft-foreground" />
              <span className="flex flex-col gap-1">
                <span className="flex items-center gap-1.5 font-medium">
                  Let the agent do it
                  <ArrowRightIcon aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="text-sm text-muted-foreground">It finds buyers and writes the email. You send.</span>
              </span>
            </Link>
          </Button>
          <Button variant="outline" className={OPTION} onClick={onShowSteps}>
            <UserRoundIcon aria-hidden className="size-5 text-muted-foreground" />
            <span className="flex flex-col gap-1">
              <span className="flex items-center gap-1.5 font-medium">
                Set it up myself
                <ArrowRightIcon aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="text-sm text-muted-foreground">Follow the 6 steps, at your pace.</span>
            </span>
          </Button>
        </div>
      </div>
    </section>
  );
}
