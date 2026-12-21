"use client";

// One date button, one popover (design "L1", PATTERNS.md 9.26): left a list (Month · Quarter · Custom) and the Compare
// switch; right a grid (Month, Quarter: two years side by side) or a 2-month day calendar; a legend and Cancel / Apply
// at the bottom. Nothing applies before Apply. Compare has no default (designer 2026-12-11): turned on, the next click
// in the grid or calendar picks what to compare with, and Apply waits for it. Two chips "[■ Q1 2026] vs [□ Q4 2025]"
// choose which side the next click sets (A1). The draft lives in one reducer (A2): a picked compare start is dropped when the range
// kind changes, when Compare is turned on again, and when it no longer ends before the range. Nothing before the first
// day with numbers can be picked (A6).

import { useReducer, useState } from "react";
import { CalendarIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { LockedTip } from "@/components/saella/locked-tip";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { D } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import {
  LAST_DAY,
  type CmpMode,
  type Page,
  type Per,
  type RangePick,
  dayCounts,
  dayOfMonth,
  fd,
  fr,
  isUnit,
  monthName,
  monthOf,
  rangeLabel,
  spanOf,
  unitName,
  unitRg,
  vsLabel,
  yearOf,
  yi,
} from "./insights-model";

type Mode = Exclude<CmpMode, "off">;
type Draft = {
  per: Per;
  s: number;
  e: number;
  /** The first day picked of a new day range, until the second click. */
  a: number | null;
  on: boolean;
  mode: Mode;
  /** Custom compare: the first day of the range (or month, or quarter) compared with. */
  cs: number | null;
  /** Which side the next click sets. */
  tgt: "view" | "cmp";
  /** Month / Quarter: the right one of the two years shown. */
  py: number;
  /** Day calendar: the left month's first day. */
  month: number;
};
type Action =
  | { t: "per"; v: Per }
  | { t: "unit"; y: number; i: number }
  | { t: "day"; x: number }
  | { t: "tgt"; v: "view" | "cmp" }
  | { t: "year"; d: number }
  | { t: "month"; v: number }
  | { t: "on" };

const PERS: { v: Per; label: string }[] = [
  { v: "month", label: "Month" },
  { v: "quarter", label: "Quarter" },
  { v: "custom", label: "Custom" },
];
const firstOfMonth = (n: number) => D(yearOf(n), monthOf(n), 1);
/** The left month of the day calendar, so that `n` shows in the right one. */
const leftMonthFor = (n: number) => D(yearOf(n), monthOf(n) - 1, 1);
const MAX_DAYS = 365;

function draftOf(o: RangePick): Draft {
  return { per: o.per, s: o.s, e: o.e, a: null, on: o.cmp !== "off", mode: o.cmp === "off" ? "prev" : o.cmp, cs: o.cs, tgt: "view", py: yearOf(o.s), month: leftMonthFor(o.e) };
}
const pickOf = (d: Draft): RangePick => ({ per: d.per, s: d.s, e: d.e, cmp: d.on ? d.mode : "off", cs: d.on && d.mode === "custom" ? d.cs : null });

/** A custom compare start that no longer ends before the range is dropped. */
function fixCs(d: Draft): Draft {
  if (d.cs === null) return d;
  const late = isUnit(d.per) ? d.cs >= d.s : d.cs + (d.e - d.s) >= d.s;
  return late ? { ...d, cs: null } : d;
}
/** Month / Quarter: move the two years so the range and the one compared with both show (Q1 next to last year's Q4). */
function showBoth(d: Draft, pages: Page[]): Draft {
  if (!isUnit(d.per) || d.a !== null) return d;
  let py = d.py;
  const S = spanOf(pickOf(d), pages);
  if (d.on && !S.bad && yearOf(S.cs) < py - 1) py = yearOf(S.cs) + 1;
  // The range itself always shows.
  const ys = yearOf(d.s);
  if (ys > py) py = ys;
  else if (ys < py - 1) py = ys + 1;
  return py === d.py ? d : { ...d, py };
}

function reduce(pages: Page[]) {
  return (d: Draft, x: Action): Draft => {
    let n: Draft = d;
    switch (x.t) {
      case "per": {
        // A new kind of range: start on the one with the last day in it, and forget a picked compare (A2).
        n = { ...d, per: x.v, a: null, cs: null, mode: d.on ? "custom" : d.mode, tgt: d.on ? "cmp" : "view" };
        if (isUnit(x.v)) {
          const r = unitRg(x.v, ...yi(x.v, LAST_DAY));
          n = { ...n, s: r.s, e: r.e, py: yearOf(LAST_DAY) };
        }
        n = { ...n, month: leftMonthFor(n.e) };
        break;
      }
      case "unit": {
        const r = unitRg(d.per as "month" | "quarter", x.y, x.i);
        n = d.on && d.tgt === "cmp" ? { ...d, mode: "custom", cs: r.s } : fixCs({ ...d, s: r.s, e: r.e, a: null });
        // The one compared with no longer comes before: the next click picks another.
        if (n.on && n.mode === "custom" && n.cs === null) n = { ...n, tgt: "cmp" };
        break;
      }
      case "day":
        if (d.on && d.tgt === "cmp") n = { ...d, mode: "custom", cs: x.x };
        else if (d.a === null) n = { ...d, a: x.x, per: "custom" };
        else {
          n = fixCs({ ...d, s: Math.min(d.a, x.x), e: Math.max(d.a, x.x), a: null });
          // Comparing with a custom range not picked yet: the next click picks it.
          if (n.on && n.mode === "custom" && n.cs === null) n = { ...n, tgt: "cmp" };
        }
        break;
      case "tgt":
        n = { ...d, tgt: x.v };
        break;
      case "year":
        return { ...d, py: d.py + x.d };
      case "month":
        return { ...d, month: x.v };
      case "on":
        // Turned on: nothing picked yet, the next click picks what to compare with.
        n = d.on ? { ...d, on: false, tgt: "view" } : { ...d, on: true, mode: "custom", cs: null, tgt: "cmp" };
        break;
    }
    return showBoth(n, pages);
  };
}

export function DatePicker({ pick, pages, first, onApply }: { pick: RangePick; pages: Page[]; first: number; onApply: (p: RangePick) => void }) {
  const [open, setOpen] = useState(false);
  const S = spanOf(pick, pages);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="font-normal tabular-nums aria-expanded:bg-background">
          <CalendarIcon data-icon="inline-start" className="text-muted-foreground" />
          <span className="font-medium">{rangeLabel(pick)}</span>
          {pick.cmp !== "off" && !S.bad && <span className="text-muted-foreground">vs {vsLabel(pick, S)}</span>}
          <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto gap-0 p-0">
        {open && (
          <Panel
            pick={pick}
            pages={pages}
            first={first}
            onCancel={() => setOpen(false)}
            onApply={(p) => {
              onApply(p);
              setOpen(false);
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

function Panel({ pick, pages, first, onCancel, onApply }: { pick: RangePick; pages: Page[]; first: number; onCancel: () => void; onApply: (p: RangePick) => void }) {
  const [d, send] = useReducer(reduce(pages), pick, (p) => showBoth(draftOf(p), pages));
  const S = d.a === null ? spanOf(pickOf(d), pages) : null;
  const cmpOk = !!S && d.on && !S.bad;
  const ready = !!S && !(d.on && S.bad);
  const unit = isUnit(d.per);

  return (
    <div className="grid grid-cols-[10rem_auto]" role="group" aria-label="Dates">
      <div className="flex flex-col gap-0.5 border-r p-2">
        {PERS.map((p) => {
          const on = d.per === p.v;
          return (
            <Button key={p.v} variant="ghost" size="sm" aria-pressed={on} className={cn("justify-start font-normal", on && "bg-accent font-medium")} onClick={() => send({ t: "per", v: p.v })}>
              {on ? <CheckIcon data-icon="inline-start" className="text-primary-soft-foreground" /> : <span aria-hidden className="size-4" />}
              {p.label}
            </Button>
          );
        })}
        <Separator className="my-1.5" />
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <Switch id="ins-compare" checked={d.on} onCheckedChange={() => send({ t: "on" })} />
          <Label htmlFor="ins-compare" className="font-medium">
            Compare
          </Label>
        </div>
      </div>

      <div className="flex min-w-108 flex-col gap-3 p-3">
        {d.on && <Sides d={d} S={S} cmpOk={cmpOk} send={send} />}
        {unit ? <Units d={d} S={S} cmpOk={cmpOk} first={first} send={send} /> : <Days d={d} S={S} cmpOk={cmpOk} first={first} send={send} />}
      </div>

      <div className="col-span-2 flex items-center gap-3 border-t px-3 py-2.5 text-sm text-muted-foreground tabular-nums">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1" aria-live="polite">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 shrink-0 rounded-xs bg-primary" />
            {S ? (
              <>
                {fr(S.s, S.e)}
              </>
            ) : (
              <>{fd(d.a!)} – pick the last day</>
            )}
          </span>
          {d.on && S && (
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 shrink-0 rounded-xs border border-dashed border-subtle-foreground bg-muted" />
              {S.bad ? `vs: pick ${unit ? `a ${d.per}` : "a start day"}` : `vs ${fr(S.cs, S.ce)}`}
            </span>
          )}
          {S && <span>{d.on && !S.bad && dayCounts(S) ? dayCounts(S) : `${S.L} days`}</span>}
        </div>
        <span className="ml-auto flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <LockedTip reason={ready ? undefined : S ? `Pick a ${unit ? d.per : "start day"} to compare with` : "Pick the last day"}>
            <Button size="sm" disabled={!ready} onClick={() => onApply(pickOf(d))}>
              Apply
            </Button>
          </LockedTip>
        </span>
      </div>
    </div>
  );
}

/** "[■ Q1 2026] vs [□ Q4 2025]": which side the next click sets. */
function Sides({ d, S, cmpOk, send }: { d: Draft; S: ReturnType<typeof spanOf> | null; cmpOk: boolean; send: (a: Action) => void }) {
  const unit = isUnit(d.per);
  const view = d.a !== null ? `${fd(d.a)} – …` : unit ? unitName(d.per as "month" | "quarter", d.s) : fr(d.s, d.e);
  const cmp = cmpOk && S ? (unit ? unitName(d.per as "month" | "quarter", S.cs) : fr(S.cs, S.ce)) : "Pick one";
  const chip = (on: boolean) => cn("h-8 font-medium tabular-nums", on && "border-primary ring-1 ring-primary");
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Button variant="outline" size="sm" aria-pressed={d.tgt === "view"} className={chip(d.tgt === "view")} onClick={() => send({ t: "tgt", v: "view" })}>
        <span aria-hidden className="size-2.5 shrink-0 rounded-xs bg-primary" />
        {view}
      </Button>
      vs
      <Button variant="outline" size="sm" aria-pressed={d.tgt === "cmp"} className={chip(d.tgt === "cmp")} onClick={() => send({ t: "tgt", v: "cmp" })}>
        <span aria-hidden className="size-2.5 shrink-0 rounded-xs border border-dashed border-subtle-foreground bg-muted" />
        {cmp}
      </Button>
      <span className="ml-auto text-xs whitespace-nowrap">{d.tgt === "cmp" ? "Pick to compare" : "Pick what to see"}</span>
    </div>
  );
}

/** Month / Quarter: two years at once, so last year's months are there to compare with. */
function Units({ d, S, cmpOk, first, send }: { d: Draft; S: ReturnType<typeof spanOf> | null; cmpOk: boolean; first: number; send: (a: Action) => void }) {
  const per = d.per as "month" | "quarter";
  const k = per === "month" ? 12 : 4;
  const setCmp = d.on && d.tgt === "cmp";
  const firstYear = yearOf(first);
  const cell = (y: number, i: number) => {
    const r = unitRg(per, y, i);
    const on = d.s === r.s && d.e === r.e;
    const cm = cmpOk && S?.cs === r.s;
    const now = r.s <= LAST_DAY && !r.full;
    const why = r.s > LAST_DAY ? "No data yet" : r.e < first ? "No data this far back" : setCmp && r.s >= d.s ? `Must be before ${unitName(per, d.s)}` : undefined;
    const label = per === "month" ? monthName(i) : `Q${i}`;
    const sub = per === "month" ? "" : `${monthName(i * 3 - 2)} – ${monthName(i * 3)}`;
    return (
      <LockedTip key={`${y}-${i}`} reason={why}>
        <Button
          variant="outline"
          disabled={!!why && !on && !cm}
          aria-pressed={on || cm}
          aria-label={`${unitName(per, r.s)}${on ? ", showing" : cm ? ", compared with" : ""}`}
          onClick={() => !why && send({ t: "unit", y, i })}
          className={cn(
            "flex h-9 w-full flex-col gap-0 px-1 font-normal tabular-nums",
            per === "quarter" && "h-14 text-sm font-medium",
            now && "font-medium",
            on && "border-primary bg-primary-soft font-medium text-primary-soft-foreground hover:bg-primary-soft",
            cm && "border-dashed border-subtle-foreground bg-muted",
            why && (on || cm) && "pointer-events-none"
          )}
        >
          {label}
          {sub && <span className={cn("text-xs font-normal", on ? "text-primary-soft-foreground" : "text-muted-foreground")}>{sub}</span>}
        </Button>
      </LockedTip>
    );
  };
  // Two years side by side, arrows on the outer edges as in the day calendar; months in rows of a quarter.
  return (
    <div className="grid grid-cols-2 gap-5">
      {[d.py - 1, d.py].map((y, col) => (
        <div key={y} className="flex flex-col gap-2">
          <div className="relative flex h-7 items-center justify-center text-sm font-medium tabular-nums">
            {col === 0 && (
              <Button variant="ghost" size="icon-sm" aria-label="Earlier" className="absolute left-0" disabled={d.py - 1 <= firstYear} onClick={() => send({ t: "year", d: -1 })}>
                <ChevronLeftIcon />
              </Button>
            )}
            {y}
            {col === 1 && (
              <Button variant="ghost" size="icon-sm" aria-label="Later" className="absolute right-0" disabled={d.py >= yearOf(LAST_DAY)} onClick={() => send({ t: "year", d: 1 })}>
                <ChevronRightIcon />
              </Button>
            )}
          </div>
          <div className={cn("grid gap-1.5", per === "month" ? "grid-cols-3" : "grid-cols-2")}>{Array.from({ length: k }, (_, i) => cell(y, i + 1))}</div>
        </div>
      ))}
    </div>
  );
}

// The Calendar works in local Dates; the model in day numbers.
const toDate = (n: number) => new Date(yearOf(n), monthOf(n) - 1, dayOfMonth(n));
const fromDate = (x: Date) => D(x.getFullYear(), x.getMonth() + 1, x.getDate());

/** Custom: a 2-month day calendar. Up to a year; with Compare on and the compare side picked, a click sets its start. */
function Days({ d, S, cmpOk, first, send }: { d: Draft; S: ReturnType<typeof spanOf> | null; cmpOk: boolean; first: number; send: (a: Action) => void }) {
  const setCmp = d.on && d.tgt === "cmp" && d.a === null;
  const L = d.e - d.s + 1;
  const off = (x: Date) => {
    const n = fromDate(x);
    if (n > LAST_DAY || n < first) return true;
    if (d.a !== null) return Math.abs(n - d.a) > MAX_DAYS - 1;
    if (setCmp) return n + L - 1 >= d.s;
    return false;
  };
  const inCmp = (x: Date) => cmpOk && !!S && fromDate(x) >= S.cs && fromDate(x) <= S.ce;
  const cmpEdge = (x: Date) => cmpOk && !!S && (fromDate(x) === S.cs || fromDate(x) === S.ce);
  return (
    <Calendar
      mode="range"
      numberOfMonths={2}
      weekStartsOn={1}
      showOutsideDays={false}
      fixedWeeks
      selected={d.a !== null ? { from: toDate(d.a), to: undefined } : { from: toDate(d.s), to: toDate(d.e) }}
      onDayClick={(x, m) => !m.disabled && send({ t: "day", x: fromDate(x) })}
      // Never before the first month with numbers, never past the month of the last day.
      month={toDate(Math.max(firstOfMonth(first), Math.min(d.month, leftMonthFor(LAST_DAY))))}
      onMonthChange={(x) => send({ t: "month", v: firstOfMonth(fromDate(x)) })}
      startMonth={toDate(first)}
      endMonth={toDate(LAST_DAY)}
      today={toDate(LAST_DAY)}
      disabled={off}
      modifiers={{ cmp: inCmp, cmpEdge }}
      modifiersClassNames={{
        cmp: "bg-muted [&>button]:text-muted-foreground",
        cmpEdge: "rounded-(--cell-radius) [&>button]:outline-1 [&>button]:-outline-offset-1 [&>button]:outline-subtle-foreground [&>button]:outline-dashed",
      }}
      className="p-0 [--cell-size:--spacing(7.5)]"
    />
  );
}
