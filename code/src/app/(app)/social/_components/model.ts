// Social posts read the way the screens need them: which list a post sits in (derived from its pages, PRD-12
// BR-RULE-SOC-03), days and times in workspace time (GMT+7, PATTERNS.md §9.8), and the next free posting slot.
import type { Status } from "@/components/saella/status-badge";
import { NOW } from "@/lib/mock/constants";
import { localIso, type SocialAccount, type SocialNetwork, type SocialPost, type SocialTarget } from "@/lib/mock/social";
import { members } from "@/lib/mock/workspace";
import { formatTime, WORKSPACE_TZ_LABEL } from "@/lib/time";
import { failNote, isDue, pageMoving, pageState } from "./rules";

export const NOW_MS = Date.parse(NOW);
const DAY_MS = 86_400_000;
const OFFSET_MS = 7 * 3_600_000; // the workspace zone, GMT+7

/** "2026-10-28": the workspace-time day an instant falls on. */
export const dayKey = (at: string | number) => new Date((typeof at === "number" ? at : Date.parse(at)) + OFFSET_MS).toISOString().slice(0, 10);
export const addDays = (key: string, n: number) => new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** Minutes since midnight in workspace time: 2:30 PM → 870. */
export const minuteOfDay = (at: string | number) => Math.floor((((typeof at === "number" ? at : Date.parse(at)) + OFFSET_MS) % DAY_MS) / 60_000);
/** 870 → "14:30", the form `localIso` and the time picker take. */
export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** ISO weekday of a day key: 1 = Mon … 7 = Sun. */
export const weekday = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay() || 7;

export const TODAY_KEY = dayKey(NOW_MS);
/** This week, Monday to Sunday, around the mock clock. */
export const WEEK_START = addDays(TODAY_KEY, 1 - weekday(TODAY_KEY));
export const WEEK_END = addDays(WEEK_START, 6);
export const inThisWeek = (iso: string) => {
  const k = dayKey(iso);
  return k >= WEEK_START && k <= WEEK_END;
};

/** A real day key ("2026-10-29"), or null for anything else in a URL. */
export const asDayKey = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? s : null);
/** The Monday that starts the week of a day: weeks start on Monday on every calendar and picker (designer 2026-12-16). */
export const weekStartOf = (key: string) => addDays(key, 1 - weekday(key));
/** The weeks that show a month on the calendar, each 7 day keys from Monday. */
export function monthWeeks(month: string) {
  const first = `${month}-01`;
  const weeks: string[][] = [];
  for (let start = weekStartOf(first); start.slice(0, 7) <= month; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}
/** "October 2026". */
export const monthLabel = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
/** The month before or after: "2026-10" → "2026-11". */
export const addMonths = (month: string, n: number) => {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

/** "Today", "Tomorrow", "Yesterday", else "Thu, Oct 29". */
export function dayLabel(key: string) {
  if (key === TODAY_KEY) return "Today";
  if (key === addDays(TODAY_KEY, 1)) return "Tomorrow";
  if (key === addDays(TODAY_KEY, -1)) return "Yesterday";
  return new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
/** "9:00 AM" in workspace time. */
export const timeOf = (iso: string) => formatTime(new Date(iso));
/** "Tomorrow, 9:00 AM GMT+7": a time tied to an action always carries the zone (PATTERNS.md §9.8). */
export const whenText = (iso: string) => `${dayLabel(dayKey(iso))}, ${timeOf(iso)} ${WORKSPACE_TZ_LABEL}`;
/** "Today, 12:00 PM": the same without the time zone, for tight spots that put the zone in a tooltip. */
export const whenShort = (iso: string) => `${dayLabel(dayKey(iso))}, ${timeOf(iso)}`;
/** After "Edited": "just now", "3 h ago", "2 days ago"; past a week, "on Thu, Oct 1". */
export function agoText(iso: string) {
  const min = Math.max(0, Math.round((NOW_MS - Date.parse(iso)) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  return `on ${dayLabel(dayKey(iso))}`;
}

/** Which list a post sits in: Drafts, Upcoming (still to go out) or Published. */
export type Phase = "draft" | "upcoming" | "published";
/** A page that hasn't gone out yet: scheduled (or delayed by the network) or going out now. */
const ON_ITS_WAY: SocialTarget["status"][] = ["queued", "publishing"];
/** One rule for the Status filter (PATTERNS.md 9.24, QC 2026-12-07 L9): a post stays upcoming while any of its pages is still
 *  on its way, and moves to Published once every page has finished (published, failed or removed). */
export function phaseOf(p: SocialPost): Phase {
  const s = p.targets.map((t) => t.status);
  // Draft only for a post never scheduled or sent (PRD-12 BR-RULE-SOC-28): a cancelled one has finished, as Failed.
  if (!s.length || s.every((x) => x === "draft")) return "draft";
  if (s.some((x) => ON_ITS_WAY.includes(x))) return "upcoming";
  return "published";
}
export const failedOf = (p: SocialPost) => p.targets.filter((t) => t.status === "failed");
/** A page that went out (a copy the network later removed keeps its Published status, PRD-12 BR-RULE-SOC-03). */
const isOut = (t: SocialTarget) => t.status === "published" || t.status === "removed";
/** Some page already went out or was tried: the post can't be edited or moved back to drafts any more. */
export const startedOf = (p: SocialPost) => p.targets.some((t) => t.status === "publishing" || t.status === "published" || t.status === "failed" || t.status === "removed");

/** A page's status when a post is sent to it: out now or on schedule. There is no review step (PRD-12 BR-RULE-SOC-28,
 *  US-SOC-A dropped 2026-12-08). One rule for New post and the agent. */
export const sendStatus = (now: boolean): SocialTarget["status"] => (now ? "publishing" : "queued");

/** When it goes or went out: the planned time, else when its pages went live; null on a draft without a time. */
export function whenOf(p: SocialPost): string | null {
  if (p.scheduledAt) return p.scheduledAt;
  const out = p.targets.map((t) => t.publishedAt).filter((x): x is string => !!x).sort();
  return out[out.length - 1] ?? null;
}

/** A page's own time: its `scheduledAt` when the post's pages go at different times, else the post's. */
export const targetAt = (p: Pick<SocialPost, "scheduledAt">, t: Pick<SocialTarget, "scheduledAt">) => t.scheduledAt ?? p.scheduledAt;

/** The post with each page at its own time (New post › "A time per network", a moved piece of the calendar): the post
 *  takes the earliest, a page keeps its own only when it differs (`SocialTarget.scheduledAt`), so a post whose pages
 *  all go at once stores one time. */
export function withTimes(p: SocialPost, timeOf: (t: SocialTarget) => string | null): SocialPost {
  const times = p.targets.map(timeOf);
  const set = times.filter((x): x is string => !!x);
  const at = set.length ? set.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a)) : null;
  return {
    ...p,
    scheduledAt: at,
    targets: p.targets.map((t, i) => ({ ...t, scheduledAt: at && times[i] && Date.parse(times[i]!) !== Date.parse(at) ? times[i] : undefined })),
  };
}

/**
 * The post as List and Calendar show it (designer 2026-12-09): one piece per time when its pages go at different
 * times, each with only the pages going then, so every time on the calendar is true. A piece keeps the post's id (it
 * opens the whole post); `partKey` tells pieces apart. A post that goes at one time is one piece.
 */
export function timeParts(p: SocialPost): SocialPost[] {
  if (!p.scheduledAt || p.sentNow || !p.targets.some((t) => t.scheduledAt && Date.parse(t.scheduledAt) !== Date.parse(p.scheduledAt!))) return [p];
  const by = new Map<number, SocialTarget[]>();
  for (const t of p.targets) {
    const k = Date.parse(targetAt(p, t)!);
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([k, targets]) => ({ ...p, scheduledAt: new Date(k).toISOString(), targets }));
}
/** A piece's key on List and Calendar: the post and its time. */
export const partKey = (p: SocialPost) => `${p.id}@${p.scheduledAt ?? ""}`;
/** A later piece of a post (its pages carry their own time): the first piece alone carries the row's DOM id. */
export const laterPart = (p: SocialPost) => p.targets.some((t) => !!t.scheduledAt);

/** Something of the post is moving right now (`pageMoving`): a page going out, or due and waiting only for its turn.
 *  A page the network holds back is waiting, not moving. */
export const publishingNow = (p: SocialPost) => p.targets.some((t) => pageMoving(t, isDue(p, t)));

/** The post's word on screen: Draft, or one of the four page states (PATTERNS.md "Trạng thái bài và trang"). */
export type PostWord = "Draft" | "Scheduled" | "Sending" | "Published" | "Failed";

/**
 * The post's own status, rolled up from its pages' states (`pageState`), so the post's word never contradicts its page
 * marks. PRD-12 BR-RULE-SOC-28 (AC-SOC-P-13) plus Sending (designer 2026-12-09), first match wins:
 * 1. Failed: any page failed or was cancelled, even while others still go (PRD: "at least one account failed").
 *    `count` ("1 of 3 pages") says how many when the post has several pages and not all failed; `note` keeps the PRD's
 *    reason, after "Published n/m" when some went out ("Published 1/3 · Instagram needs reconnecting").
 * 2. Sending: any page is Sending (its time came, not out yet). `moving` only when one really moves now; a page the
 *    network holds back is just Sending, no note (designer 2026-12-10) and no turning mark.
 * 3. Scheduled: pages wait for their time.
 * 4. Published: every page went out (a TikTok draft counts, noted "In TikTok drafts").
 * Draft only for a post never scheduled or sent.
 */
export function postStatus(p: SocialPost): { status: Status; label: PostWord; note?: string; count?: string; moving?: boolean; tag?: "Draft" | "Sending" } {
  if (phaseOf(p) === "draft") return { status: "draft", label: "Draft", tag: "Draft" };
  const states = p.targets.map((t) => pageState(t, isDue(p, t)));
  const bad = states.filter((s) => s === "failed").length;
  if (bad) {
    const failed = failedOf(p);
    const reason = failed.length > 1 ? `${failed.length} pages failed` : failed.length ? failNote(failed[0]) : "Cancelled";
    const out = p.targets.filter(isOut).length;
    const total = p.targets.length;
    return {
      status: "failed",
      label: "Failed",
      note: out ? `Published ${out}/${total} · ${reason}` : reason,
      count: total > 1 && bad < total ? `${bad} of ${total} pages` : undefined,
      // A page still going out keeps the Sending tag beside Retry (designer 2026-12-10): the post isn't done yet.
      tag: states.includes("sending") ? "Sending" : undefined,
    };
  }
  if (states.includes("sending")) return { status: "post-sending", label: "Sending", moving: publishingNow(p) || undefined, tag: "Sending" };
  if (states.includes("scheduled")) return { status: "scheduled", label: "Scheduled" };
  return { status: "sent", label: "Published", note: p.targets.some((t) => t.tiktokDraft) ? "In TikTok drafts" : undefined };
}

/** The Status filter on Posts (designer 2026-12-07). Failed is something to act on, so a post may sit there as well
 *  as in its own list (a scheduled post with one failed page is in Scheduled and Failed). Drafts are a Status again,
 *  not a tab (designer 2026-12-09): on List they show every draft, no date window. */
export type PostFilter = "drafts" | "scheduled" | "published" | "failed";
export const POST_FILTERS: { value: PostFilter; label: string }[] = [
  { value: "drafts", label: "Drafts" },
  { value: "scheduled", label: "Scheduled" },
  { value: "published", label: "Published" },
  { value: "failed", label: "Failed" },
];
export function inFilter(p: SocialPost, f: PostFilter) {
  // A cancelled page counts as failed (BR-RULE-SOC-28).
  if (f === "failed") return p.targets.some((t) => t.status === "failed" || t.status === "cancelled");
  const phase = phaseOf(p);
  if (f === "drafts") return phase === "draft";
  if (f === "scheduled") return phase === "upcoming";
  // Published: finished with at least one page live (a post whose every page failed is only under Failed).
  return phase === "published" && p.targets.some(isOut);
}

/**
 * The next posting slot free on every chosen page (PRD-12 AC-SOC-S-01 "next queue slot"): the earliest of the pages'
 * weekly slots after `fromMs` that none of them already has a post in. Null when none of the pages has slots.
 */
export function nextFreeSlot(accounts: SocialAccount[], posts: readonly SocialPost[], fromMs = NOW_MS, skipPost?: number): string | null {
  if (!accounts.some((a) => a.slots?.times.length && a.slots.days.length)) return null;
  const taken = takenTimes(accounts, posts, skipPost);
  const start = dayKey(fromMs);
  for (let i = 0; i < 28; i++) {
    const day = addDays(start, i);
    const wd = weekday(day);
    const times = new Set<string>();
    for (const a of accounts) if (a.slots?.days.includes(wd)) a.slots.times.forEach((t) => times.add(t));
    for (const hm of [...times].sort()) {
      const iso = localIso(day, hm);
      if (Date.parse(iso) <= fromMs) continue;
      if (accounts.some((a) => taken.has(`${a.id}@${Date.parse(iso)}`))) continue;
      return iso;
    }
  }
  return null;
}

/** "accountId@ms" for every time these pages already have a post scheduled (each page at its own time). */
function takenTimes(accounts: SocialAccount[], posts: readonly SocialPost[], skipPost?: number) {
  const ids = new Set(accounts.map((a) => a.id));
  const taken = new Set<string>();
  for (const p of posts) {
    if (p.id === skipPost) continue;
    for (const t of p.targets) {
      const at = targetAt(p, t);
      if (at && ids.has(t.accountId) && t.status === "queued") taken.add(`${t.accountId}@${Date.parse(at)}`);
    }
  }
  return taken;
}

/** The pages (of `accounts`) that already have another post at `at`: the composer's clash, said, never blocking. */
export const clashAt = (accounts: SocialAccount[], posts: readonly SocialPost[], at: string, skipPost?: number) => {
  const taken = takenTimes(accounts, posts, skipPost);
  return accounts.filter((a) => taken.has(`${a.id}@${Date.parse(at)}`));
};

/** A good hour per network for pages without posting times (mock of common advice). */
const USUAL_TIME: Partial<Record<SocialNetwork, string>> = { facebook: "09:00", instagram: "19:00", threads: "11:00", linkedin: "09:00", tiktok: "18:00" };

/**
 * A network's best time on New post › "Use best times" (designer 2026-12-09): the next posting time of its pages
 * (Accounts › Posting times) free on all of them. Pages without posting times take the network's usual good hour, the
 * first day it's free (`guessed`, said in the toast).
 */
export function bestTime(n: SocialNetwork, accounts: SocialAccount[], posts: readonly SocialPost[], skipPost?: number): { at: string; guessed: boolean } | null {
  const slot = nextFreeSlot(accounts, posts, NOW_MS, skipPost);
  if (slot) return { at: slot, guessed: false };
  const taken = takenTimes(accounts, posts, skipPost);
  for (let i = 0; i < 28; i++) {
    const iso = localIso(addDays(TODAY_KEY, i), USUAL_TIME[n] ?? "09:00");
    if (Date.parse(iso) > NOW_MS && !accounts.some((a) => taken.has(`${a.id}@${Date.parse(iso)}`))) return { at: iso, guessed: true };
  }
  return null;
}

/** The first free slot of the pages on one day (a day picked on the calendar), only after now; null when that day has
 *  none left. */
export function freeSlotOn(day: string, accounts: SocialAccount[], posts: readonly SocialPost[], skipPost?: number): string | null {
  const from = Math.max(NOW_MS, Date.parse(localIso(day, "00:00")) - 1);
  const iso = nextFreeSlot(accounts, posts, from, skipPost);
  return iso && dayKey(iso) === day ? iso : null;
}

/** List shows at most this many days at once (designer 2026-12-08). */
export const MAX_WINDOW_DAYS = 30;
/** List's dates for a post past its next 30 days, so the post just scheduled is there to see; null when it already is. */
export function listRange(at: string | null): { range: string; from: string; to: string } | null {
  const day = at ? dayKey(at) : null;
  return day && day > addDays(TODAY_KEY, MAX_WINDOW_DAYS - 1) ? { range: "custom", from: addDays(day, 1 - MAX_WINDOW_DAYS), to: day } : null;
}
/** Posts with this post lit up on List. */
export const postHref = (id: number, at: string | null) => `/social?${new URLSearchParams({ highlight: String(id), ...listRange(at) })}`;

/** A teammate's name from their email, for "Minh Pham" under a post (lib/mock/workspace.ts members). */
export const personName = (email: string) => members.find((m) => m.email === email)?.name ?? email.split("@")[0];
/** Teammates who can take an inbox item: the workspace's active members. */
export const TEAM = members.filter((m) => m.status === "active");
