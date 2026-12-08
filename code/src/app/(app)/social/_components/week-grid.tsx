"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/saella/status-badge";
import { localIso, SUPPORTED_NETWORKS, type SocialAccount, type SocialPost, type SocialTarget } from "@/lib/mock/social";
import { SCROLL_TIME_GRID } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { dayKey, dayLabel, hhmm, minuteOfDay, NOW_MS, phaseOf, postStatus, publishingNow, timeOf, TODAY_KEY, whenOf, whenShort } from "./model";
import { PageMark, PageMarks } from "./page-marks";
import { moveBlocked, reschedule } from "./post-ops";
import { postName } from "./rules";

// Posts › Schedule › Week (designer 2026-12-07, after Outlook's week view): the day split into hours, each post placed
// at its time, drag a post that hasn't gone out to another day or time (PRD-12 AC-SOC-S-03). Built in-house with
// pointer events, no calendar library. References: Microsoft Teams / ClickUp week (gutter, now line), Klaviyo campaign
// calendar (a block per send), Superhuman / Trello (a dashed ghost at the drop target), DESIGN.md §11.

const HOUR_PX = 72;
const PX = HOUR_PX / 60;
const DAY_MIN = 24 * 60;
/** A post's height on the grid: an hour, shorter when the next post comes sooner. */
const BLOCK_MIN = 60;
/** Posts that start less than this apart sit side by side. */
const LANE_MIN = 30;
/** A dragged post lands on the quarter hour. */
const SNAP_MIN = 15;
/** A click on free space writes a post at the half hour under it. */
const SLOT_MIN = 30;
/** A block this tall shows time and pages, name, status tag; a shorter one is a single line. */
const FULL_PX = 56;
/** The pointer travels this far before a press becomes a drag (a click stays a click). */
const DRAG_PX = 4;
/** The grid opens on 7 AM, or earlier when the week has an earlier post. */
const OPEN_MIN = 7 * 60;

/** The page status that matches the post's own word (`postStatus`): one mark per post where there's room for one, in
 *  the same glyphs as the page marks on List. */
export function markStatus(p: SocialPost): SocialTarget["status"] {
  const { status } = postStatus(p);
  if (status === "draft") return "draft";
  if (status === "paused") return "pending_review";
  if (status === "sent") return "published";
  if (status === "failed") return "failed";
  // Scheduled: the ↑ mark while it is being sent ("Publishing…").
  return publishingNow(p) ? "publishing" : "queued";
}

/** What a screen reader hears for a post on the calendar. */
export function postLabel(p: SocialPost) {
  const at = whenOf(p);
  const pages = p.targets.length;
  const { label, note } = postStatus(p);
  return `${postName(p) || "Untitled post"}, ${at ? timeOf(at) : ""}, ${label}${note ? ` (${note})` : ""}, ${pages} ${pages === 1 ? "page" : "pages"}`;
}

type Placed = { p: SocialPost; start: number; lane: number; lanes: number; length: number };

/** One day's posts on the grid: posts less than LANE_MIN apart share the width; each is BLOCK_MIN tall unless the next
 *  post starts sooner, so a block never hides the one after it. */
function layoutDay(list: SocialPost[]): Placed[] {
  const sorted = list.map((p) => ({ p, start: minuteOfDay(whenOf(p)!) })).sort((a, b) => a.start - b.start);
  const clusters: (typeof sorted)[] = [];
  for (const x of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && x.start - last[0].start < LANE_MIN) last.push(x);
    else clusters.push([x]);
  }
  return clusters.flatMap((c, i) => {
    const next = clusters[i + 1]?.[0].start ?? DAY_MIN;
    return c.map((x, lane) => ({ ...x, lane, lanes: c.length, length: Math.max(SNAP_MIN, Math.min(BLOCK_MIN, next - x.start)) }));
  });
}

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const weekdayOf = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const isFuture = (day: string, min: number) => Date.parse(localIso(day, hhmm(min))) > NOW_MS;

type Drag = { id: number; day: string; min: number; length: number; past: boolean };

export function WeekGrid({
  days,
  posts,
  accounts,
  label,
  onOpenPost,
  onNewPost,
}: {
  /** The 7 day keys of the week, Sunday first. */
  days: string[];
  /** The posts after every filter; those without a time are left out here. */
  posts: SocialPost[];
  accounts: readonly SocialAccount[];
  label: string;
  onOpenPost: (id: number) => void;
  onNewPost: (day: string, time?: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  /** The click that ends a drag (or a refused drag) doesn't open the post or write a new one. */
  const afterDrag = useRef(false);
  const stopDrag = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<{ day: string; min: number } | null>(null);

  const byDay = new Map<string, SocialPost[]>();
  for (const p of posts) {
    const at = whenOf(p);
    if (at) byDay.set(dayKey(at), [...(byDay.get(dayKey(at)) ?? []), p]);
  }
  const inWeek = days.flatMap((d) => byDay.get(d) ?? []);
  const earliest = Math.min(OPEN_MIN, ...inWeek.map((p) => minuteOfDay(whenOf(p)!) - SLOT_MIN));
  const nowMin = minuteOfDay(NOW_MS);
  const showNow = days.includes(TODAY_KEY);
  const weekStart = days[0];

  // Opens on the morning (or the week's first post) once per week shown; a move doesn't scroll the grid.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = Math.max(0, earliest) * PX;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on arrival in a week only, not after each move
  }, [weekStart]);
  useEffect(() => () => stopDrag.current?.(), []);

  /** The day column and quarter hour under the pointer, for a block grabbed `grab` px below its top. */
  const targetAt = (x: number, y: number, grab: number, id: number, length: number): Drag | null => {
    const cols = [...(bodyRef.current?.querySelectorAll<HTMLElement>("[data-day]") ?? [])];
    if (!cols.length) return null;
    const col =
      cols.find((c) => {
        const r = c.getBoundingClientRect();
        return x >= r.left && x < r.right;
      }) ?? (x < cols[0].getBoundingClientRect().left ? cols[0] : cols[cols.length - 1]);
    const top = col.getBoundingClientRect().top;
    const min = Math.max(0, Math.min(DAY_MIN - SNAP_MIN, Math.round((y - grab - top) / PX / SNAP_MIN) * SNAP_MIN));
    const day = col.dataset.day!;
    return { id, day, min, length, past: !isFuture(day, min) };
  };

  /** Near the top or bottom edge while dragging, the grid scrolls on. */
  const edgeScroll = (y: number) => {
    const s = scrollRef.current;
    if (!s) return;
    const r = s.getBoundingClientRect();
    const top = r.top + (headRef.current?.offsetHeight ?? 0);
    if (y < top + 24) s.scrollTop -= 12;
    else if (y > r.bottom - 24) s.scrollTop += 12;
  };

  const startDrag = (e: React.PointerEvent<HTMLElement>, p: SocialPost, length: number) => {
    if (e.button !== 0) return;
    const blocked = moveBlocked(p);
    const grab = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let moving = false;
    let last: Drag | null = null;
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      stopDrag.current = null;
    };
    const release = () => window.setTimeout(() => (afterDrag.current = false), 0);
    function move(ev: PointerEvent) {
      if (!moving) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_PX) return;
        moving = true;
        afterDrag.current = true;
        setHover(null);
        // Gone out, going out, or someone else's to review: it stays put and says why.
        if (blocked) toast(`This post can't move. ${blocked}`, { id: "soc-move-blocked" });
      }
      if (blocked) return;
      edgeScroll(ev.clientY);
      const t = targetAt(ev.clientX, ev.clientY, grab, p.id, length);
      if (t && (t.day !== last?.day || t.min !== last?.min)) {
        last = t;
        setDrag(t);
      }
    }
    function up() {
      stop();
      if (!moving) return;
      release();
      setDrag(null);
      if (blocked || !last) return;
      const at = localIso(last.day, hhmm(last.min));
      if (last.past) toast("Posts can't move into the past.", { id: "soc-move-past" });
      else if (Date.parse(at) !== Date.parse(p.scheduledAt!)) reschedule(p, at);
    }
    function cancel() {
      stop();
      if (moving) release();
      setDrag(null);
    }
    function key(ev: KeyboardEvent) {
      if (ev.key === "Escape") cancel();
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    stopDrag.current = stop;
  };

  /** The half hour under the pointer in a day column, when it is still ahead; null in the past. */
  const slotAt = (day: string, e: React.MouseEvent<HTMLElement>) => {
    const min = Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / PX / SLOT_MIN) * SLOT_MIN;
    return min >= 0 && min < DAY_MIN && isFuture(day, min) ? min : null;
  };
  const onBlock = (e: React.MouseEvent) => !!(e.target as HTMLElement).closest("[data-cal-post]");

  const dragged = drag ? posts.find((p) => p.id === drag.id) : undefined;

  const block = ({ p, start, lane, lanes, length }: Placed) => {
    const name = postName(p) || "Untitled post";
    const status = postStatus(p);
    const movable = !moveBlocked(p);
    const height = length * PX - 2;
    const first = SUPPORTED_NETWORKS.find((n) => p.targets.some((t) => t.network === n));
    return (
      <Button
        key={p.id}
        variant="outline"
        data-cal-post={p.id}
        data-movable={movable || undefined}
        aria-label={postLabel(p)}
        className={cn(
          "@container absolute z-10 h-auto min-w-0 flex-col items-stretch justify-start gap-0.5 overflow-hidden rounded-md bg-card px-1.5 py-1 text-left font-normal whitespace-normal hover:bg-muted active:translate-y-0",
          // Still to go out: a brand bar on the left edge (Teams, Klaviyo); a draft has a dashed edge, nothing booked yet.
          phaseOf(p) === "upcoming" && "border-l-2 border-l-primary",
          phaseOf(p) === "draft" && "border-dashed",
          movable ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-default",
          drag?.id === p.id && "opacity-40"
        )}
        style={{ top: start * PX + 1, height, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
        onPointerDown={(e) => startDrag(e, p, length)}
        onClick={() => {
          if (!afterDrag.current) onOpenPost(p.id);
        }}
      >
        {height >= FULL_PX ? (
          <>
            <span className="flex w-full min-w-0 items-center justify-between gap-1">
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeOf(whenOf(p)!)}</span>
              {/* Side by side in a narrow lane the pages give way to the time and name; the sheet lists them. */}
              <PageMarks
                still
                targets={p.targets}
                accounts={accounts}
                size={16}
                className="hidden min-w-0 flex-nowrap justify-end gap-1.5 overflow-hidden p-0.5 @min-[8rem]:flex"
              />
            </span>
            <span className="w-full truncate text-sm font-medium" title={name}>
              {name}
            </span>
            {/* The word only when it isn't the usual one for its day (DESIGN.md §2): review, a draft, failed. */}
            {status.label !== "Scheduled" && status.label !== "Published" && (
              <StatusBadge status={status.status} label={status.label} className="max-w-full self-start truncate" />
            )}
          </>
        ) : (
          <span className="flex w-full min-w-0 items-center gap-1.5">
            {first && <PageMark still size={16} target={{ network: first, status: markStatus(p) }} />}
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeOf(whenOf(p)!)}</span>
            <span className="min-w-0 truncate text-sm font-medium" title={name}>
              {name}
            </span>
          </span>
        )}
      </Button>
    );
  };

  return (
    <div ref={scrollRef} className={cn(SCROLL_TIME_GRID, drag && "cursor-grabbing select-none")}>
      <div ref={headRef} className="sticky top-0 z-40 grid grid-cols-[4rem_repeat(7,minmax(0,1fr))] border-b bg-card">
        <span aria-hidden />
        {days.map((d) => {
          const today = d === TODAY_KEY;
          return (
            <div key={d} className={cn("group/day flex items-center justify-between gap-1 border-l px-2 py-1.5", today && "bg-primary-subtle")}>
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                {weekdayOf(d)}
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-sm tabular-nums",
                    today ? "bg-primary-soft font-medium text-primary-soft-foreground" : "text-foreground"
                  )}
                >
                  {Number(d.slice(8))}
                </span>
              </span>
              {d >= TODAY_KEY && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`New post on ${dayLabel(d)}`}
                  className="opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100"
                  onClick={() => onNewPost(d)}
                >
                  <PlusIcon />
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <div ref={bodyRef} role="group" aria-label={label} className="relative grid grid-cols-[4rem_repeat(7,minmax(0,1fr))]" style={{ height: 24 * HOUR_PX }}>
        {/* Hour labels on the line they name; the one next to the now line gives way to it. */}
        <div aria-hidden className="relative">
          {Array.from({ length: 23 }, (_, i) => i + 1)
            .filter((h) => !showNow || Math.abs(h * 60 - nowMin) >= 20)
            .map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums" style={{ top: h * HOUR_PX }}>
                {hourLabel(h)}
              </span>
            ))}
          {showNow && (
            <span className="absolute right-2 -translate-y-1/2 text-xs font-medium text-primary-soft-foreground tabular-nums" style={{ top: nowMin * PX }}>
              {timeOf(new Date(NOW_MS).toISOString())}
            </span>
          )}
        </div>

        {days.map((d) => {
          const today = d === TODAY_KEY;
          const list = layoutDay(byDay.get(d) ?? []);
          return (
            <div
              key={d}
              role="group"
              aria-label={`${dayLabel(d)}${list.length ? `, ${list.length} ${list.length === 1 ? "post" : "posts"}` : ""}`}
              data-day={d}
              className={cn("relative border-l", today && "bg-primary-subtle", hover?.day === d && "cursor-pointer")}
              onPointerMove={(e) => {
                if (drag) return;
                const min = onBlock(e) ? null : slotAt(d, e);
                if (min === null ? hover !== null : hover?.day !== d || hover.min !== min) setHover(min === null ? null : { day: d, min });
              }}
              onPointerLeave={() => setHover(null)}
              onClick={(e) => {
                if (afterDrag.current || onBlock(e)) return;
                const min = slotAt(d, e);
                if (min !== null) onNewPost(d, hhmm(min));
              }}
            >
              {/* Free time ahead: the half hour under the pointer, what a click writes. */}
              {hover?.day === d && !drag && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-1 flex items-start gap-1 rounded-md bg-muted px-1.5 py-1 text-xs text-muted-foreground tabular-nums"
                  style={{ top: hover.min * PX + 1, height: SLOT_MIN * PX - 2 }}
                >
                  <PlusIcon className="size-3.5 shrink-0" />
                  {timeOf(localIso(d, hhmm(hover.min)))}
                </div>
              )}
              {list.map(block)}
              {today && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-primary" style={{ top: nowMin * PX - 1 }}>
                  <span className="absolute -top-0.75 -left-1 size-2 rounded-full bg-primary" />
                </div>
              )}
              {drag?.day === d && dragged && (
                <div
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute inset-x-1 z-30 flex flex-col gap-0.5 overflow-hidden rounded-md border-2 border-dashed px-1.5 py-1",
                    drag.past ? "border-destructive bg-destructive-soft text-destructive-soft-foreground" : "border-primary bg-primary-soft text-primary-soft-foreground"
                  )}
                  style={{ top: drag.min * PX + 1, height: drag.length * PX - 2 }}
                >
                  <span className="text-xs font-medium tabular-nums">{drag.past ? "Can't move into the past" : timeOf(localIso(d, hhmm(drag.min)))}</span>
                  <span className="truncate text-sm">{postName(dragged) || "Untitled post"}</span>
                </div>
              )}
            </div>
          );
        })}

        {/* Hour lines, half hours fainter, over the day tints and under the posts. */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-16">
          {Array.from({ length: 48 }, (_, i) =>
            i === 0 ? null : (
              <div key={i} className={cn("absolute inset-x-0 border-t", i % 2 && "border-dashed border-border/60")} style={{ top: (i * HOUR_PX) / 2 }} />
            )
          )}
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {drag && !drag.past ? `Move to ${whenShort(localIso(drag.day, hhmm(drag.min)))}` : drag?.past ? "Can't move into the past" : ""}
      </p>
    </div>
  );
}
