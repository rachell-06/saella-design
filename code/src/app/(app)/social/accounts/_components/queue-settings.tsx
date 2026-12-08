"use client";

import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { CheckIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChipRemove } from "@/components/saella/chip-remove";
import { TimePicker } from "@/components/saella/date-picker";
import { ACCOUNT_TZ, type QueueSlots, type SocialAccount } from "@/lib/mock/social";
import { socialActions } from "@/lib/mock/social-store";

const DAYS = [
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
  { value: 7, short: "Sun", label: "Sunday" },
];
/** Day sets people actually use; anything else is Custom (which shows the seven day toggles). */
const PRESETS = [
  { value: "every", label: "Every day", days: [1, 2, 3, 4, 5, 6, 7] },
  { value: "weekdays", label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { value: "weekends", label: "Weekends", days: [6, 7] },
] as const;
const EMPTY: QueueSlots = { days: [], times: [] };
const same = (a: QueueSlots, b: QueueSlots) => a.days.join() === b.days.join() && a.times.join() === b.times.join();
/** "09:00" → "9:00 AM". */
const clock = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const presetOf = (days: number[]) => PRESETS.find((p) => p.days.join() === [...days].sort().join())?.value ?? "custom";

// Unsaved posting times, per page (M7, QC 2026-12-07): kept while switching "Settings for" and while the sheet is
// closed and opened again, until saved or discarded. The sheet asks before closing with any left (NetworkSheet).
const drafts = new Map<number, QueueSlots>();
const listeners = new Set<() => void>();
let version = 0;
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const useDraftsVersion = () => useSyncExternalStore(subscribe, () => version, () => 0);
/** The pages among these with posting times not saved yet. Re-renders when a draft changes. */
export function useUnsavedSlots(accounts: SocialAccount[]) {
  useDraftsVersion();
  return accounts.filter((a) => drafts.has(a.id));
}
/** Saves (or drops) every unsaved posting time of these pages. */
export function settleSlots(accounts: SocialAccount[], save: boolean) {
  for (const a of accounts) {
    const d = drafts.get(a.id);
    if (!d) continue;
    if (save) socialActions.updateAccount(a.id, (x) => ({ ...x, slots: d }));
    drafts.delete(a.id);
  }
  emit();
}

// One page's weekly posting times (PRD-12 AC-SOC-S-02: weekday + time slots per account, in its zone) and, as a
// separate setting, whether its posts wait for a teammate's approval (approval_required).
// Clean pass (designer 2026-12-04): one line says what the times are for ("Next free slot"); days are a preset
// (Every day / Weekdays / Weekends / Custom) with the seven toggles only under Custom; "+ Add time" opens a small
// picker instead of a picker always on screen; the count reads "Up to N posts a week"; Approval is its own block.
// Times save like the writing style above (Unsaved changes · Save → Saving… → ✓ Saved); the approval switch saves at once.
export function QueueSettings({ accounts }: { accounts: SocialAccount[] }) {
  const [id, setId] = useState(accounts[0]?.id);
  const unsaved = useUnsavedSlots(accounts);
  const account = accounts.find((a) => a.id === id) ?? accounts[0];
  if (!account) return null;
  // The page picker rides on the Posting times title line (designer 2026-12-08: a "Settings for" row of its own was one
  // more element); Posting times and Approval below are that page's.
  const picker =
    accounts.length > 1 ? (
          <Select value={String(account.id)} onValueChange={(v) => setId(Number(v))}>
            <SelectTrigger size="sm" className="w-52" aria-label="Settings for page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              <SelectGroup>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.name}
                    {unsaved.includes(a) && <span className="text-muted-foreground">· Unsaved</span>}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
    ) : null;
  return (
    <>
      <Times key={`t-${account.id}`} account={account} picker={picker} />
      <Approval key={`a-${account.id}`} account={account} />
    </>
  );
}

function Times({ account, picker }: { account: SocialAccount; picker: React.ReactNode }) {
  const saved = account.slots ?? EMPTY;
  useDraftsVersion();
  const draft = drafts.get(account.id) ?? saved;
  const setDraft = (next: QueueSlots) => {
    if (same(next, saved)) drafts.delete(account.id);
    else drafts.set(account.id, next);
    emit();
  };
  const [custom, setCustom] = useState(presetOf(saved.days) === "custom" && saved.days.length > 0);
  const [adding, setAdding] = useState("12:00");
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const changed = !same(draft, saved);
  const preset = custom ? "custom" : presetOf(draft.days);
  const perWeek = draft.days.length * draft.times.length;
  const edit = (next: QueueSlots) => {
    setDraft({ days: [...next.days].sort(), times: [...new Set(next.times)].sort() });
    setJustSaved(false);
  };
  const save = () => {
    setSaving(true);
    window.setTimeout(() => {
      socialActions.updateAccount(account.id, (a) => ({ ...a, slots: draft }));
      drafts.delete(account.id);
      emit();
      setSaving(false);
      setJustSaved(true);
    }, 600);
  };

  return (
    // Leaner, same build as Pages & accounts (designer 2026-12-08): the title and one short grey line outside; the
    // controls in a frame; the weekly count and the save state in the frame's foot, under a rule.
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h3 className="text-sm font-medium">Posting times</h3>
          {picker}
        </div>
        <p className="text-xs text-muted-foreground">
          For &ldquo;Next free slot&rdquo; · {ACCOUNT_TZ.match(/\(([^)]+)\)/)?.[1] ?? ACCOUNT_TZ}
        </p>
      </div>

      <div className="flex flex-col divide-y rounded-lg border">
        <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={preset === "custom" && !custom ? "custom" : preset}
            onValueChange={(v) => {
              if (v === "custom") return setCustom(true);
              setCustom(false);
              edit({ ...draft, days: [...PRESETS.find((p) => p.value === v)!.days] });
            }}
          >
            <SelectTrigger size="sm" className="w-32" aria-label="Days">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectGroup>
                {PRESETS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
                <SelectItem value="custom">Custom days</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">at</span>
          {draft.times.map((t) => (
            <span key={t} className="inline-flex h-7 items-center gap-1 rounded-md border border-primary-soft bg-primary-subtle pr-0.5 pl-2 text-sm tabular-nums">
              {clock(t)}
              <ChipRemove label={`Remove ${clock(t)}`} onClick={() => edit({ ...draft, times: draft.times.filter((x) => x !== t) })} className="hover:bg-primary-soft" />
            </span>
          ))}
          <Popover open={addOpen} onOpenChange={setAddOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm">
                <PlusIcon data-icon="inline-start" />
                Add time
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="flex w-auto items-end gap-2 p-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`qs-add-${account.id}`}>New time</Label>
                <TimePicker id={`qs-add-${account.id}`} value={adding} onChange={setAdding} className="h-8 w-32" />
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (draft.times.includes(adding)) return toast.info(`${clock(adding)} is already there`);
                  edit({ ...draft, times: [...draft.times, adding] });
                  setAddOpen(false);
                }}
              >
                Add
              </Button>
            </PopoverContent>
          </Popover>
        </div>

        {custom && (
          <ToggleGroup
            type="multiple"
            variant="outline"
            size="sm"
            spacing={1}
            aria-label="Days"
            value={draft.days.map(String)}
            onValueChange={(v) => edit({ ...draft, days: v.map(Number) })}
            className="flex-wrap"
          >
            {DAYS.map((d) => (
              <ToggleGroupItem key={d.value} value={String(d.value)} aria-label={d.label} className="w-11">
                {d.short}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        </div>

        <div className="flex min-h-11 items-center justify-between gap-3 px-3 py-1.5 text-sm" aria-live="polite">
          <span className="text-xs text-muted-foreground tabular-nums">
            {perWeek ? `Up to ${perWeek} ${perWeek === 1 ? "post" : "posts"} a week` : "No posting times yet: posts here need a picked time"}
          </span>
          {saving ? (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Spinner className="size-3.5" />
              Saving…
            </span>
          ) : changed ? (
            <span className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">Unsaved changes</span>
              <Button variant="outline" size="sm" onClick={save}>
                Save
              </Button>
            </span>
          ) : (
            justSaved && (
              <span className="flex items-center gap-1.5 text-success-soft-foreground">
                <CheckIcon className="size-3.5" aria-hidden />
                Saved
              </span>
            )
          )}
        </div>
      </div>
    </section>
  );
}

function Approval({ account }: { account: SocialAccount }) {
  return (
    // Same build as the sections above: title outside, the row in a frame.
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">Approval</h3>
      <div className="flex items-center gap-3 rounded-lg border p-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Label htmlFor={`qs-approval-${account.id}`} className="leading-snug font-normal">
            Require approval before posting
          </Label>
          <span className="text-sm text-muted-foreground">A teammate approves each post before it goes to {account.name}.</span>
        </span>
        <Switch
          id={`qs-approval-${account.id}`}
          checked={!!account.approval}
          onCheckedChange={(on) => {
            socialActions.updateAccount(account.id, (a) => ({ ...a, approval: on }));
            toast.success(on ? `Posts to ${account.name} now need approval` : `Posts to ${account.name} go without approval`);
          }}
        />
      </div>
    </section>
  );
}
