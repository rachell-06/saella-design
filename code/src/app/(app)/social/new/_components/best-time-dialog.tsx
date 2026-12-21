"use client";

import { useState } from "react";
import { InfoIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SocialNetwork } from "@/lib/mock/social";
import { useFocusReturn } from "@/lib/use-focus-return";
import {
  apartText,
  blockLevel,
  blockPeak,
  BLOCKS,
  BT_DAYS,
  hasShared,
  isBestNet,
  LEVEL_WORD,
  nextAt,
  thinOf,
  topPicks,
  type BestNet,
  type Level,
  type Slot,
  type View,
} from "../../_components/best-times";
import { whenShort } from "../../_components/model";
import { NetworkIcon } from "../../_components/network-icon";
import { brand } from "../../_components/rules";
import { pickedOf, type PickedAt } from "./compose-model";

/** Heatmap colours, one per level: quiet = muted, good / best = teal (tokens.css `--heat-*`; not brand orange, which read
 *  as the primary button, designer 2026-12-17). */
const FILL: Record<Level, string> = { 0: "bg-muted", 1: "bg-heat-good", 2: "bg-heat-best" };
/** A cell keeps its colour on hover (a ghost button would turn grey); the hover shows as a thin ring. */
const CELL: Record<Level, string> = { 0: "bg-muted hover:bg-muted", 1: "bg-heat-good hover:bg-heat-good", 2: "bg-heat-best hover:bg-heat-best" };
/** "9 AM", "12 PM", "12 AM" (midnight). */
const hourText = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "AM" : "PM"}`;
const clockText = (h: number) => `${h % 12 || 12}:00 ${h % 24 < 12 ? "AM" : "PM"}`;
/** "6–9 AM", "9 AM–12 PM": one AM/PM when both ends share it. */
function blockText(b: number) {
  const [from, to] = [hourText(b), hourText(b + 3)];
  return from.slice(-2) === to.slice(-2) ? `${from.slice(0, -3)}–${to}` : `${from}–${to}`;
}

// Best time (designer 2026-12-17 sketch, PATTERNS.md §9.24): when people react most on each network the post goes to, from
// published studies, as a week of 3-hour blocks in Vietnam time. One dialog for both ways of scheduling (designer
// 2026-12-18): each tab keeps its own pick, opening on its strongest hour. On "All N" the button sets one time for all;
// on a network's tab it sets a time per network, every network at its tab's pick, listed in the footer. Nothing the map
// already shows is said again in text (designer 2026-12-17: no description, top picks, night line or sources; the source
// sits in the ⓘ tooltip).
export function BestTimeDialog({
  open,
  onOpenChange,
  networks,
  start,
  onUseAll,
  onUsePerNet,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The networks the post goes to, in order. */
  networks: readonly SocialNetwork[];
  /** The tab it opens on: "all" from Same time for all, the first network from A time per network. */
  start: "all" | "net";
  onUseAll: (at: PickedAt) => void;
  onUsePerNet: (times: Partial<Record<SocialNetwork, PickedAt>>) => void;
}) {
  const focus = useFocusReturn();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        {...focus}
        tabIndex={-1}
        // Nothing to type: the dialog itself takes focus, so no tab or cell shows a ring on open (dialog.meta).
        onOpenAutoFocus={(e) => {
          focus.onOpenAutoFocus();
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        className="sm:max-w-3xl"
      >
        {open && <Body networks={networks.filter(isBestNet)} start={start} onClose={() => onOpenChange(false)} onUseAll={onUseAll} onUsePerNet={onUsePerNet} />}
      </DialogContent>
    </Dialog>
  );
}

/** "Tue 9 AM": a pick in the footer's per-network list. */
const slotText = (s: Slot) => `${BT_DAYS[s.d]} ${hourText(s.h)}`;

function Body({
  networks,
  start,
  onClose,
  onUseAll,
  onUsePerNet,
}: {
  networks: BestNet[];
  start: "all" | "net";
  onClose: () => void;
  onUseAll: (at: PickedAt) => void;
  onUsePerNet: (times: Partial<Record<SocialNetwork, PickedAt>>) => void;
}) {
  const many = networks.length > 1;
  const [view, setView] = useState<View>(many && start === "all" ? "all" : (networks[0] ?? "all"));
  // Each tab's own pick; a tab not touched yet stands on its first top pick.
  const [picked, setPicked] = useState<Partial<Record<View, Slot | null>>>({});
  const pickOf = (v: View) => (v in picked ? (picked[v] ?? null) : (topPicks(v, networks)[0] ?? null));
  const shared = hasShared(networks);
  const sel = pickOf(view);
  const atOf = (s: Slot | null) => (s ? nextAt(s.d, s.h) : null);
  const perNet = view !== "all" && many;
  const ready = perNet ? networks.every((n) => pickOf(n)) : !!sel;

  const use = () => {
    if (perNet) {
      onUsePerNet(Object.fromEntries(networks.map((n) => [n, pickedOf(atOf(pickOf(n))!)])));
    } else onUseAll(pickedOf(atOf(sel)!));
    onClose();
  };

  const views: View[] = many ? ["all", ...networks] : networks;
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-1">
          {many || !networks[0] ? "Best time to post" : `Best time on ${brand(networks[0])}`}
          <Hint label={view !== "all" && thinOf(view) ? "Few studies on Threads. A rough guide." : "From public studies, in Vietnam time."}>
            <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label="Where this comes from">
              <InfoIcon />
            </Button>
          </Hint>
        </DialogTitle>
        <DialogDescription className="sr-only">When people react most, from public studies, in Vietnam time.</DialogDescription>
      </DialogHeader>

      <Tabs value={view} onValueChange={(v) => setView(v as View)} className="gap-4">
        {/* One network: its name is in the title, no tab row. */}
        {many && (
          <TabsList aria-label="Network" className="w-full justify-start border-b">
            {views.map((v) => (
              <TabsTrigger key={v} value={v} className="flex-none">
                {v === "all" ? (
                  `All ${networks.length}`
                ) : (
                  <>
                    <NetworkIcon network={v} size={14} />
                    {brand(v)}
                  </>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
        {views.map((v) => (
          <TabsContent key={v} value={v} className="flex flex-col gap-3.5">
            {v === "all" && !shared ? (
              <Empty className="border border-input py-8">
                <EmptyHeader>
                  <EmptyTitle>No one time suits all {networks.length} networks</EmptyTitle>
                  {apartText(networks, brand) && <EmptyDescription>{apartText(networks, brand)}</EmptyDescription>}
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" onClick={() => setView(networks[0])}>
                    Set a time per network
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <Heatmap view={v} networks={networks} sel={pickOf(v)} onPick={(s) => setPicked((p) => ({ ...p, [v]: s }))} />
            )}
          </TabsContent>
        ))}
      </Tabs>

      <DialogFooter className="sm:items-center">
        {perNet ? (
          // Every network's pick, so the times can be checked without opening each tab.
          <ul aria-label="Time per network" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:mr-auto">
            {networks.map((n) => {
              const s = pickOf(n);
              return (
                <li key={n} className={cn("flex items-center gap-1.5", n === view ? "font-medium text-foreground" : "text-muted-foreground")}>
                  <NetworkIcon network={n} size={14} />
                  <span className="sr-only">{brand(n)}: </span>
                  {s ? slotText(s) : "No time yet"}
                </li>
              );
            })}
          </ul>
        ) : sel && (view !== "all" || shared) ? (
          <p className="text-base font-medium sm:mr-auto">{whenShort(atOf(sel)!)}</p>
        ) : (
          <p className="text-sm text-muted-foreground sm:mr-auto">Pick a time on a network tab</p>
        )}
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {ready && (view !== "all" || shared) && <Button onClick={use}>{perNet ? "Use these times" : many ? "Use for all" : "Use this time"}</Button>}
      </DialogFooter>
    </>
  );
}

function Heatmap({ view, networks, sel, onPick }: { view: View; networks: BestNet[]; sel: Slot | null; onPick: (s: Slot) => void }) {
  return (
    <>
      <div role="group" aria-label="Week" className="flex flex-col gap-1">
        <div aria-hidden className="grid grid-cols-[2.5rem_repeat(6,minmax(0,1fr))] gap-1 text-center text-xs text-muted-foreground">
          <span />
          {BLOCKS.map((b) => (
            <span key={b}>{blockText(b)}</span>
          ))}
        </div>
        {BT_DAYS.map((day, d) => (
          <div key={day} className="grid grid-cols-[2.5rem_repeat(6,minmax(0,1fr))] items-center gap-1">
            <span className="text-xs text-muted-foreground">{day}</span>
            {BLOCKS.map((b) => {
              const lv = blockLevel(view, networks, d, b);
              const on = !!sel && sel.d === d && sel.h >= b && sel.h < b + 3;
              return (
                <Button
                  key={b}
                  variant="ghost"
                  aria-pressed={on}
                  aria-label={`${day} ${clockText(b)}–${clockText(b + 3)} · ${view === "all" && lv === 2 ? "Best for all" : LEVEL_WORD[lv]}`}
                  onClick={() => onPick({ d, h: blockPeak(view, networks, d, b) })}
                  className={cn(
                    "h-8.5 w-full rounded-md p-0 hover:ring-1 hover:ring-muted-foreground aria-pressed:z-10 aria-pressed:ring-2 aria-pressed:ring-foreground aria-pressed:ring-offset-2 aria-pressed:ring-offset-popover",
                    CELL[lv]
                  )}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
        {([2, 1] as const).map((lv) => (
          <span key={lv} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("size-3 rounded-sm", FILL[lv])} />
            {LEVEL_WORD[lv]}
          </span>
        ))}
      </div>
    </>
  );
}
