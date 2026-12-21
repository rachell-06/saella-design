"use client";

import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SUPPORTED_NETWORKS, type SocialAccount, type SocialPost } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { addDays, addMonths, dayKey, dayLabel, monthLabel, monthWeeks, partKey, phaseOf, timeOf, timeParts, TODAY_KEY, weekStartOf, whenOf } from "./model";
import { PageMark } from "./page-marks";
import { postName } from "./rules";
import { FILL, markStatus, NAME, postLabel, TIME, WeekGrid } from "./week-grid";

export type CalendarMode = "month" | "week";

// Posts › Schedule (designer 2026-12-07): the same posts as List on a calendar, built in-house (no FullCalendar).
// Layout after Studio Admin's calendar page: a header strip (‹ › and the period title; Month / Week is chosen in Posts' view switch),
// the grid below. Month: a day cell lists up to 3 posts, "+N more" opens that day's week. Week: an hour grid like
// Outlook's (week-grid.tsx): posts at their time, drag one that hasn't gone out to reschedule it. A click on today or a
// later day (in Week, a half hour still ahead) writes a post for it; the past is view only.

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** A click on these inside a day keeps its own meaning (open a post, the "+"), not "new post on this day". */
const CELL_CLICK_IGNORE = "button, a, [data-no-cell-click]";

const shortDay = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/** "Oct 25 – 31, 2026", or "Nov 29 – Dec 5, 2026" across months. */
function weekLabel(start: string) {
  const end = addDays(start, 6);
  const year = end.slice(0, 4);
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${shortDay(start)} – ${Number(end.slice(8))}, ${year}`
    : `${shortDay(start)} – ${shortDay(end)}, ${year}`;
}

export function ScheduleView({
  posts,
  accounts,
  mode,
  anchor,
  onNavigate,
  onOpenPost,
  onNewPost,
}: {
  /** The posts after the Network / Page / Collection filters. */
  posts: SocialPost[];
  accounts: readonly SocialAccount[];
  mode: CalendarMode;
  /** The day the view is around ("2026-10-27"): its month, or its week. */
  anchor: string;
  onNavigate: (mode: CalendarMode, anchor: string) => void;
  onOpenPost: (id: number) => void;
  /** Writes a post for a day, at `time` ("14:00") when a half hour on the week grid was clicked. */
  onNewPost: (day: string, time?: string) => void;
}) {
  const month = anchor.slice(0, 7);
  const weekStart = weekStartOf(anchor);
  const weeks = monthWeeks(month);
  const shownDays = mode === "month" ? weeks.flat() : Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  // A post whose pages go at different times shows at each time, with the pages going then (`timeParts`).
  const parts = posts.flatMap(timeParts);
  const byDay = new Map<string, SocialPost[]>();
  for (const p of parts) {
    const at = whenOf(p);
    if (!at) continue;
    const k = dayKey(at);
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }
  for (const list of byDay.values()) list.sort((a, b) => Date.parse(whenOf(a)!) - Date.parse(whenOf(b)!));

  const title = mode === "month" ? monthLabel(month) : weekLabel(weekStart);
  const showsToday = mode === "month" ? TODAY_KEY.startsWith(month) : shownDays.includes(TODAY_KEY);
  const step = (n: number) => onNavigate(mode, mode === "month" ? `${addMonths(month, n)}-01` : addDays(anchor, 7 * n));

  const pastDay = (d: string) => d < TODAY_KEY;
  /** A click on a day's free space writes a post for it; only today and later. */
  const cellClick = (d: string) => (e: React.MouseEvent<HTMLElement>) => {
    if (pastDay(d) || (e.target as HTMLElement).closest(CELL_CLICK_IGNORE)) return;
    onNewPost(d);
  };
  const addButton = (d: string) =>
    pastDay(d) ? null : (
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`New post on ${dayLabel(d)}`}
        className="opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100"
        onClick={() => onNewPost(d)}
      >
        <PlusIcon />
      </Button>
    );

  /** A post in a month cell: its first network with the post's status mark, time, name. Every page shows in Week and
   *  in the post sheet; a month cell has room for one mark. Same flat block and colours as Week (designer 2026-12-17):
   *  booked = soft blue, draft = striped, published = no fill, quiet text. */
  const chip = (p: SocialPost) => {
    const name = postName(p) || "Untitled post";
    const phase = phaseOf(p);
    const first = SUPPORTED_NETWORKS.find((n) => p.targets.some((t) => t.network === n));
    return (
      <Button
        key={partKey(p)}
        variant="ghost"
        data-cal-post={p.id}
        aria-label={postLabel(p)}
        className={cn("h-6 w-full justify-start gap-1.5 rounded-none px-1 text-dense font-normal", FILL[phase])}
        onClick={() => onOpenPost(p.id)}
      >
        {first && <PageMark still size={16} target={{ network: first, status: markStatus(p) }} />}
        <span className={cn("shrink-0 tabular-nums", TIME[phase])}>{timeOf(whenOf(p)!)}</span>
        <span className={cn("min-w-0 truncate", NAME[phase])} title={name}>
          {name}
        </span>
      </Button>
    );
  };

  // Today: a solid dot on the number plus the word, so it reads at a glance; days gone are muted (designer 2026-12-09).
  const dayNumber = (d: string, outside = false) => (
    <span className="flex items-center gap-1.5">
      <span
        className={cn(
          "flex size-6 items-center justify-center rounded-full text-sm tabular-nums",
          d === TODAY_KEY
            ? "bg-primary font-semibold text-primary-foreground"
            : outside || pastDay(d)
              ? "text-subtle-foreground"
              : "text-foreground"
        )}
      >
        {Number(d.slice(8))}
      </span>
      {d === TODAY_KEY && <span className="text-xs font-medium text-primary-soft-foreground">Today</span>}
    </span>
  );

  return (
    <div className="flex flex-col gap-3">
      <Tabs value={mode} onValueChange={(v) => onNavigate(v as CalendarMode, anchor)} className="gap-0 overflow-hidden rounded-card border bg-card">
        {/* Only moving through time here (designer 2026-12-10): Month / Week sit in the List · Month · Week switch above. */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex items-center">
              <Button variant="ghost" size="icon" aria-label={mode === "month" ? "Previous month" : "Previous week"} onClick={() => step(-1)}>
                <ChevronLeftIcon />
              </Button>
              <Button variant="ghost" size="icon" aria-label={mode === "month" ? "Next month" : "Next week"} onClick={() => step(1)}>
                <ChevronRightIcon />
              </Button>
            </div>
            <h2 className="truncate text-lg leading-none font-medium" aria-live="polite">
              {title}
            </h2>
            {/* Only away from today (designer 2026-12-09): a "Today" button always on read as a label. */}
            {!showsToday && (
              <Button variant="outline" size="sm" onClick={() => onNavigate(mode, TODAY_KEY)}>
                Back to today
              </Button>
            )}
          </div>
        </div>
        {/* No line for drafts without a time (designer 2026-12-09): they live under Filter › Status › Drafts. */}

        <TabsContent value="month" className="mt-0">
          <div className="grid grid-cols-7 border-b">
            {WEEKDAYS.map((w) => (
              <span key={w} className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                {w}
              </span>
            ))}
          </div>
          <div role="grid" aria-label={title} className="grid grid-cols-7">
            {weeks.flat().map((d) => {
              const list = byDay.get(d) ?? [];
              const outside = !d.startsWith(month);
              const past = pastDay(d);
              // At most three lines in a day: three posts, or two and "+N more".
              const visible = list.length > 3 ? list.slice(0, 2) : list;
              return (
                <div
                  key={d}
                  role="gridcell"
                  aria-label={`${dayLabel(d)}${list.length ? `, ${list.length} ${list.length === 1 ? "post" : "posts"}` : ""}`}
                  data-day={d}
                  data-past={past || undefined}
                  className={cn(
                    "group/day flex min-h-32 min-w-0 flex-col gap-0.5 border-r border-b p-1 nth-[7n]:border-r-0 nth-last-[-n+7]:border-b-0",
                    // Every day white, as in Week (designer 2026-12-17): today is its orange number, days gone their muted one.
                    !past && "cursor-pointer hover:bg-muted/50"
                  )}
                  onClick={cellClick(d)}
                >
                  <div className="flex items-center justify-between">
                    {dayNumber(d, outside)}
                    {addButton(d)}
                  </div>
                  {visible.map(chip)}
                  {list.length > visible.length && (
                    <Button
                      variant="link"
                      className="h-6 justify-start border-0 px-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground hover:no-underline"
                      onClick={() => onNavigate("week", d)}
                    >
                      +{list.length - visible.length} more
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="week" className="mt-0">
          <WeekGrid days={shownDays} posts={parts} accounts={accounts} label={title} onOpenPost={onOpenPost} onNewPost={onNewPost} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
