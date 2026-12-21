"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PlusIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChipRemove } from "@/components/saella/chip-remove";
import { TimePicker } from "@/components/saella/date-picker";
import type { QueueSlots, SocialAccount, SocialNetwork } from "@/lib/mock/social";
import { AccountAvatar } from "../../_components/shared";
import { cn } from "cn";

const DAYS = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 7, short: "Sun", label: "Sunday" },
];
const EMPTY: QueueSlots = { days: [], times: [] };
/** Saella's suggested times per network (mock: when followers are most active; the real numbers come from each
 *  network's audience insights). Offered first in "+ Add", one click each (designer 2026-12-10). */
const BEST: Partial<Record<SocialNetwork, string[]>> = {
  facebook: ["12:00", "20:00"],
  instagram: ["11:00", "19:00"],
  threads: ["08:00", "12:00"],
  linkedin: ["08:00", "17:00"],
  tiktok: ["18:00", "21:00"],
};
/** "09:00" → "9:00 AM". */
const clock = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

// One page's weekly posting times (PRD-12 AC-SOC-S-02: weekday + time slots per account, in its zone). No approval
// setting: PRD-12 dropped the review step (US-SOC-A, 2026-12-08).
// Plain two-row form (designer 2026-12-10, "still too busy"): Days = the seven toggles, no preset select; Times = the
// picked times + "+ Add", whose popover offers Saella's best times first, then any time. Neutral picked state, not
// orange. Changes are a draft held by the sheet and saved with its Save (designer 2026-12-10: a Save for the whole
// sheet); `drafts` holds the pages changed so far.
export function QueueSettings({
  accounts,
  initial,
  drafts,
  onChange,
}: {
  accounts: SocialAccount[];
  /** The page to start on (?slots= from New post). */
  initial?: number;
  /** Unsaved posting times, by page id. */
  drafts: Record<number, QueueSlots>;
  onChange: (id: number, slots: QueueSlots) => void;
}) {
  const [id, setId] = useState(accounts.some((a) => a.id === initial) ? initial : accounts[0]?.id);
  // Opened for one page from New post ("Set slots"): its posting times come into view.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (initial === undefined) return;
    const t = window.setTimeout(() => ref.current?.scrollIntoView({ block: "start" }), 300);
    return () => window.clearTimeout(t);
  }, [initial]);
  const account = accounts.find((a) => a.id === id) ?? accounts[0];
  if (!account) return null;
  // The page picker rides on the Posting times title line; the times below are that page's.
  const picker =
    accounts.length > 1 ? (
      <Select value={String(account.id)} onValueChange={(v) => setId(Number(v))}>
        <SelectTrigger size="sm" className="w-52" aria-label="Settings for page">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          <SelectGroup>
            {accounts.map((a) => (
              // With its avatar, as in Pages & accounts above (designer 2026-12-10); it shows in the trigger too.
              <SelectItem key={a.id} value={String(a.id)}>
                <AccountAvatar name={a.name} kind={a.kind} className="data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[9px]" />
                <span className="truncate">{a.name}</span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    ) : null;
  return (
    <div ref={ref} className="scroll-mt-4">
      <Times
        key={`t-${account.id}`}
        account={account}
        slots={drafts[account.id] ?? account.slots ?? EMPTY}
        onChange={(next) => onChange(account.id, next)}
        picker={picker}
      />
    </div>
  );
}

/** Picked time: ink border and text on white, no fill (designer 2026-12-10: less orange). */
const PICKED = "border-foreground/30 bg-transparent text-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground";
/** Days: a picked day must read as picked at a glance (designer 2026-12-10: "user can't tell which days are on"), in a
 *  neutral, not orange (designer 2026-12-10): light fill + ink border + medium ink; a day off is a plain light outline,
 *  grey text. */
const DAY_ON =
  "border-foreground/40 bg-muted font-medium text-foreground hover:bg-muted/70 hover:text-foreground data-[state=on]:bg-muted data-[state=on]:text-foreground";
const DAY_OFF = "font-normal text-subtle-foreground hover:text-foreground";

function Times({
  account,
  slots,
  onChange,
  picker,
}: {
  account: SocialAccount;
  slots: QueueSlots;
  onChange: (slots: QueueSlots) => void;
  picker: React.ReactNode;
}) {
  const [adding, setAdding] = useState("12:00");
  const [addOpen, setAddOpen] = useState(false);
  const save = (next: QueueSlots) => onChange({ days: [...next.days].sort(), times: [...new Set(next.times)].sort() });
  const addTime = (t: string) => {
    if (slots.times.includes(t)) return toast.info(`${clock(t)} is already there`);
    save({ ...slots, times: [...slots.times, t] });
    setAddOpen(false);
  };
  const best = (BEST[account.network] ?? []).filter((t) => !slots.times.includes(t));

  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Posting times</h3>
        {picker}
      </div>

      <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 rounded-lg border p-3">
        <span className="text-sm text-muted-foreground">Days</span>
        <ToggleGroup
          type="multiple"
          variant="outline"
          size="sm"
          spacing={1}
          aria-label="Days"
          value={slots.days.map(String)}
          onValueChange={(v) => save({ ...slots, days: v.map(Number) })}
          className="flex-wrap"
        >
          {DAYS.map((d) => (
            <ToggleGroupItem
              key={d.value}
              value={String(d.value)}
              aria-label={d.label}
              className={cn("w-11", slots.days.includes(d.value) ? DAY_ON : DAY_OFF)}
            >
              {d.short}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <span className="text-sm text-muted-foreground">Times</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {slots.times.map((t) => (
            <span key={t} className={cn("inline-flex h-7 items-center gap-1 rounded-md border pr-0.5 pl-2 text-sm tabular-nums", PICKED)}>
              {clock(t)}
              <ChipRemove label={`Remove ${clock(t)}`} onClick={() => save({ ...slots, times: slots.times.filter((x) => x !== t) })} />
            </span>
          ))}
          <Popover open={addOpen} onOpenChange={setAddOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm">
                <PlusIcon data-icon="inline-start" />
                Add
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="flex w-auto flex-col gap-3 p-3">
              {best.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <SparklesIcon className="size-3.5 text-brand" aria-hidden />
                    Best times
                  </span>
                  <div className="flex gap-1.5">
                    {best.map((t) => (
                      <Button key={t} variant="outline" size="sm" className="tabular-nums" onClick={() => addTime(t)}>
                        {clock(t)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              <div className={cn("flex items-end gap-2", best.length > 0 && "border-t pt-3")}>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`qs-add-${account.id}`}>Other time</Label>
                  <TimePicker id={`qs-add-${account.id}`} value={adding} onChange={setAdding} className="h-8 w-32" />
                </div>
                <Button size="sm" variant="outline" onClick={() => addTime(adding)}>
                  Add
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </section>
  );
}
