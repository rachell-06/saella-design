"use client";

// "Compare to" (Insights, prototype 2026-12-10): a short list like PeriodPicker's. Previous period and Same period last
// year show their dates; Custom… opens a calendar where you pick only the first day: the range keeps the period's
// length and must end before the period starts. Off hides every change on the screen.

import { useState } from "react";
import { CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { DATA_START } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { type CompareMode, type Span, fr, minusYear } from "./insights-model";

const LABEL: Record<CompareMode, string> = { prev: "Previous period", year: "Same period last year", custom: "Custom", off: "Off" };

// Whole days <-> local dates for the Calendar.
const toLocal = (n: number) => {
  const d = new Date(n * 86_400_000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
const fromLocal = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

export function ComparePicker({ mode, span, onMode, onCustom }: { mode: CompareMode; span: Span; onMode: (m: CompareMode) => void; onCustom: (start: number) => void }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState<number | null>(null);
  const L = span.L;
  const prevStart = span.s - L;
  const yearStart = minusYear(span.s);
  // The last first day that still ends before the period starts.
  const latest = span.s - L;

  function onOpenChange(next: boolean) {
    if (next) {
      setCustom(false);
      setDraft(mode === "custom" ? span.cs : null);
    }
    setOpen(next);
  }
  const pick = (m: CompareMode) => {
    onMode(m);
    setOpen(false);
  };
  const item = "w-full justify-between gap-6 font-normal";
  const dates = (a: number) => <span className="text-xs text-muted-foreground tabular-nums">{fr(a, a + L - 1)}</span>;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Compare to: ${LABEL[mode]}`} className="w-44 justify-between font-normal aria-expanded:bg-background aria-expanded:text-foreground">
          {LABEL[mode]}
          <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className={cn("gap-0 p-0", custom ? "w-auto" : "w-72")}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        {!custom ? (
          <div className="flex flex-col gap-0.5 p-1" role="group" aria-label="Compare to">
            <Button variant="ghost" size="sm" aria-pressed={mode === "prev"} className={cn(item, mode === "prev" && "bg-accent")} onClick={() => pick("prev")}>
              Previous period
              {dates(prevStart)}
            </Button>
            <Button variant="ghost" size="sm" aria-pressed={mode === "year"} className={cn(item, mode === "year" && "bg-accent")} onClick={() => pick("year")}>
              Same period last year
              {dates(yearStart)}
            </Button>
            <Button variant="ghost" size="sm" aria-pressed={mode === "custom"} className={cn(item, mode === "custom" && "bg-accent")} onClick={() => setCustom(true)}>
              Custom…
              {mode === "custom" ? dates(span.cs) : <ChevronRightIcon data-icon="inline-end" className="text-muted-foreground" />}
            </Button>
            <Separator className="my-1" />
            <Button variant="ghost" size="sm" aria-pressed={mode === "off"} className={cn(item, mode === "off" && "bg-accent")} onClick={() => pick("off")}>
              Off
              {mode === "off" && <CheckIcon data-icon="inline-end" />}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col">
            <div className="flex items-center px-2 pt-2">
              <Button variant="ghost" size="sm" className="font-normal text-muted-foreground" onClick={() => setCustom(false)}>
                <ChevronLeftIcon data-icon="inline-start" />
                Back
              </Button>
            </div>
            <Calendar
              mode="range"
              // The range is the first day picked plus the period's length.
              selected={draft !== null ? { from: toLocal(draft), to: toLocal(draft + L - 1) } : undefined}
              onSelect={(_, day) => setDraft(fromLocal(day))}
              defaultMonth={toLocal(draft ?? Math.max(DATA_START, latest - 20))}
              startMonth={toLocal(DATA_START)}
              endMonth={toLocal(latest)}
              disabled={[{ before: toLocal(DATA_START) }, { after: toLocal(latest) }]}
              showOutsideDays={false}
              fixedWeeks
              className="px-3"
            />
            <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5">
              <span className={cn("text-sm tabular-nums", draft === null && "text-muted-foreground")} aria-live="polite">
                {draft !== null ? fr(draft, draft + L - 1) : "Pick the first day"} · {L} days
              </span>
              <Button
                size="sm"
                disabled={draft === null}
                onClick={() => {
                  if (draft === null) return;
                  onCustom(draft);
                  setOpen(false);
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
