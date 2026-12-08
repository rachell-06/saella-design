// Social posts read the way the screens need them: which list a post sits in (derived from its pages, PRD-12
// BR-RULE-SOC-03), days and times in workspace time (GMT+7, PATTERNS.md §9.8), and the next free posting slot.
import type { Status } from "@/components/saella/status-badge";
import { NOW } from "@/lib/mock/constants";
import { localIso, type SocialAccount, type SocialPost, type SocialTarget } from "@/lib/mock/social";
import { members } from "@/lib/mock/workspace";
import { formatTime, WORKSPACE_TZ_LABEL } from "@/lib/time";
import { brand, failNote } from "./rules";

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
/** The Sunday that starts the week of a day: weeks start on Sunday, as in the app's date pickers (react-day-picker). */
export const weekStartOf = (key: string) => addDays(key, -(weekday(key) % 7));
/** The weeks that show a month on the calendar, each 7 day keys from Sunday. */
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

/** Which list a post sits in: Drafts, Upcoming (still to go out, or waiting for review) or Published. */
export type Phase = "draft" | "upcoming" | "published";
/** A page that hasn't gone out yet: scheduled (or delayed by the network), going out now, or waiting for review. */
const ON_ITS_WAY: SocialTarget["status"][] = ["queued", "publishing", "pending_review"];
/** One rule for the Status filter (PATTERNS.md 9.24, QC 2026-12-07 L9): a post stays upcoming while any of its pages is still
 *  on its way, and moves to Published once every page has finished (published, failed or removed). */
export function phaseOf(p: SocialPost): Phase {
  const s = p.targets.map((t) => t.status);
  // Draft only for a post never scheduled or sent (PRD-12 BR-RULE-SOC-28): a cancelled one has finished, as Failed.
  if (!s.length || s.every((x) => x === "draft")) return "draft";
  if (s.some((x) => ON_ITS_WAY.includes(x))) return "upcoming";
  return "published";
}
export const needsReview = (p: SocialPost) => p.targets.some((t) => t.status === "pending_review");
export const failedOf = (p: SocialPost) => p.targets.filter((t) => t.status === "failed");
/** A page that went out (a copy the network later removed keeps its Published status, PRD-12 BR-RULE-SOC-03). */
const isOut = (t: SocialTarget) => t.status === "published" || t.status === "removed";
/** Some page already went out or was tried: the post can't be edited or moved back to drafts any more. */
export const startedOf = (p: SocialPost) => p.targets.some((t) => t.status === "publishing" || t.status === "published" || t.status === "failed" || t.status === "removed");

/** A page's status when a post is sent to it (PRD-12 AC-SOC-A-02, approval_required): a page that needs approval waits
 *  for a teammate's review; the others go now or on schedule. One rule for New post and the agent. */
export const sendStatus = (a: Pick<SocialAccount, "approval">, now: boolean): SocialTarget["status"] =>
  a.approval ? "pending_review" : now ? "publishing" : "queued";

/** When it goes or went out: the planned time, else when its pages went live; null on a draft without a time. */
export function whenOf(p: SocialPost): string | null {
  if (p.scheduledAt) return p.scheduledAt;
  const out = p.targets.map((t) => t.publishedAt).filter((x): x is string => !!x).sort();
  return out[out.length - 1] ?? null;
}

/** Being sent now (AC-SOC-P-13 "Publishing…"): a page is going out, or the post's time has come and a page waits for
 *  nothing but its turn (a page held by the network's posting limit is "Delayed", not publishing). */
export const publishingNow = (p: SocialPost) =>
  p.targets.some((t) => t.status === "publishing") ||
  ((!p.scheduledAt || Date.parse(p.scheduledAt) <= NOW_MS) && p.targets.some((t) => t.status === "queued" && !t.issue));

/**
 * The post's own status word, derived from its pages, with the note that says why when it isn't plain. PRD-12
 * BR-RULE-SOC-28 (AC-SOC-P-13), four words: Published when every page went out (a TikTok draft counts, noted "In TikTok
 * drafts"); Scheduled while pages wait or go out, noted "Publishing…" or "Delayed by Instagram's posting limit"; Failed
 * as soon as a page failed or was cancelled, even with pages still going ("1 page failed"); once finished it is noted
 * "Published n/m" when some went out, else the network's reason or "Cancelled". Draft only for a post never scheduled.
 * Review keeps the designer's words until PO decides (decisions.md): Waiting for review, Sent back.
 */
export function postStatus(p: SocialPost): { status: Status; label: string; note?: string } {
  const phase = phaseOf(p);
  if (phase === "draft") return { status: "draft", label: p.review?.state === "sent_back" ? "Sent back" : "Draft" };
  if (needsReview(p)) return { status: "paused", label: "Waiting for review" };
  const s = p.targets.map((t) => t.status);
  const failed = failedOf(p);
  if (phase === "upcoming") {
    // Pages still going out, one already failed: Failed now, so it isn't missed (designer 2026-12-08, Q5).
    if (failed.length) return { status: "failed", label: "Failed", note: `${failed.length} ${failed.length === 1 ? "page" : "pages"} failed` };
    // A page going out says so first; once only pages held by the network's limit are left, the delay is the news.
    const held = p.targets.find((t) => t.status === "queued" && t.issue === "rate_limited");
    const note = publishingNow(p) ? "Publishing…" : held ? `Delayed by ${brand(held.network)}'s posting limit` : undefined;
    return { status: "scheduled", label: "Scheduled", note };
  }
  if (!failed.length && !s.includes("cancelled"))
    return { status: "sent", label: "Published", note: p.targets.some((t) => t.tiktokDraft) ? "In TikTok drafts" : undefined };
  const out = p.targets.filter(isOut).length;
  const note = out
    ? `Published ${out}/${p.targets.length}`
    : failed.length > 1
      ? `${failed.length} pages failed`
      : failed.length
        ? failNote(failed[0])
        : "Cancelled";
  return { status: "failed", label: "Failed", note };
}

/** The Status filter on Posts (designer 2026-12-07). Needs review and Failed are things to act on, so a post may
 *  sit in one of those as well as in its own list (a scheduled post with one failed page is in Scheduled and Failed). */
export type PostFilter = "review" | "scheduled" | "drafts" | "published" | "failed";
export const POST_FILTERS: { value: PostFilter; label: string }[] = [
  { value: "review", label: "Needs review" },
  { value: "scheduled", label: "Scheduled" },
  { value: "drafts", label: "Drafts" },
  { value: "published", label: "Published" },
  { value: "failed", label: "Failed" },
];
export function inFilter(p: SocialPost, f: PostFilter) {
  if (f === "review") return needsReview(p);
  // A cancelled page counts as failed (BR-RULE-SOC-28).
  if (f === "failed") return p.targets.some((t) => t.status === "failed" || t.status === "cancelled");
  const phase = phaseOf(p);
  if (f === "drafts") return phase === "draft";
  if (f === "scheduled") return phase === "upcoming" && !needsReview(p);
  // Published: finished with at least one page live (a post whose every page failed is only under Failed).
  return phase === "published" && p.targets.some(isOut);
}

/**
 * The next posting slot free on every chosen page (PRD-12 AC-SOC-S-01 "next queue slot"): the earliest of the pages'
 * weekly slots after `fromMs` that none of them already has a post in. Null when none of the pages has slots.
 */
export function nextFreeSlot(accounts: SocialAccount[], posts: readonly SocialPost[], fromMs = NOW_MS, skipPost?: number): string | null {
  if (!accounts.some((a) => a.slots?.times.length && a.slots.days.length)) return null;
  const ids = new Set(accounts.map((a) => a.id));
  const taken = new Set<string>();
  for (const p of posts) {
    if (!p.scheduledAt || p.id === skipPost) continue;
    for (const t of p.targets)
      if (ids.has(t.accountId) && (t.status === "queued" || t.status === "pending_review")) taken.add(`${t.accountId}@${p.scheduledAt}`);
  }
  const start = dayKey(fromMs);
  for (let i = 0; i < 28; i++) {
    const day = addDays(start, i);
    const wd = weekday(day);
    const times = new Set<string>();
    for (const a of accounts) if (a.slots?.days.includes(wd)) a.slots.times.forEach((t) => times.add(t));
    for (const hm of [...times].sort()) {
      const iso = localIso(day, hm);
      if (Date.parse(iso) <= fromMs) continue;
      if (accounts.some((a) => taken.has(`${a.id}@${iso}`))) continue;
      return iso;
    }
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

/** A teammate's name from their email, for "Minh Pham" under a post (lib/mock/workspace.ts members). */
export const personName = (email: string) => members.find((m) => m.email === email)?.name ?? email.split("@")[0];
/** Teammates who can take an inbox item or review a post: the workspace's active members. */
export const TEAM = members.filter((m) => m.status === "active");
