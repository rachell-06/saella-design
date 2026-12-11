// Insights maths (PATTERNS.md 9.26, prototype approved 2026-12-10). One place for every number on the screen, so KPIs,
// network cards, chart and table agree (PATTERNS.md 9.7 "One source"):
//   - A period counts only the posts that went out in it. A post's numbers stop growing at day 30.
//   - A comparison reads each older post at the age the matching new post has now ("same post age"), so a post sent
//     yesterday isn't held against one that had 30 days to grow.
//   - Never adds numbers of two networks (AC-SOC-M-03, BR-SOC-04).
//   - "Too few to judge yet": fewer than 20 posts or fewer than 100 seen behind a number (designer 2026-12-10, one
//     threshold for cards, table and KPIs).
import type { SocialAccount } from "@/lib/mock/social";
import { DATA_START, LAST_DAY, NETWORK_STATS, NOW_DAY, followersOn, targetsOf, type InsightPage, type InsightTarget } from "@/lib/mock/social-insights";

export const MIN_POSTS = 20;
export const MIN_SEEN = 100;
export const FEW = "Too few to judge yet";

/** A page with its live account (name, kind, whether it's connected now). */
export type Page = InsightPage & { account: SocialAccount };

// ── Formatting
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateOf = (n: number) => new Date(n * 86_400_000);
const yearOf = (n: number) => dateOf(n).getUTCFullYear();
export const dayOfMonth = (n: number) => dateOf(n).getUTCDate();
/** "Oct 12", or "Oct 12, 2025" with the year. */
export const fd = (n: number, withYear = false) => `${MON[dateOf(n).getUTCMonth()]} ${dateOf(n).getUTCDate()}${withYear ? `, ${yearOf(n)}` : ""}`;
/** "Sep 28 – Oct 27"; the year only when it isn't this year. */
export function fr(a: number, b: number) {
  if (yearOf(a) !== yearOf(b)) return `${fd(a, true)} – ${fd(b, true)}`;
  return `${fd(a)} – ${fd(b)}${yearOf(a) !== yearOf(LAST_DAY) ? `, ${yearOf(a)}` : ""}`;
}
export const int = (v: number) => Math.round(v).toLocaleString("en-US");
export const signed = (v: number) => (v >= 0 ? `+${int(v)}` : `−${int(-v)}`);
export const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;
export const pct0 = (v: number) => `${Math.round(v * 100)}%`;
export function duration(min: number) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h < 24) return `${h} h${r ? ` ${r} min` : ""}`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}
export const compact = (v: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);

/** Change from b to a: "▲ 12%", "▼ 9%", or "About the same" under 1%. Empty when there's nothing to compare. */
export function change(a: number | null, b: number | null) {
  if (a === null || b === null || b === 0) return "";
  const p = ((a - b) / b) * 100;
  if (Math.abs(p) < 1) return "About the same";
  return `${p > 0 ? "▲" : "▼"} ${Math.round(Math.abs(p))}%`;
}

// ── Periods
export type CompareMode = "prev" | "year" | "custom" | "off";
export type Span = {
  /** First and last day of the period, and its length. */
  s: number;
  e: number;
  L: number;
  /** First and last day of the compare range (same length). */
  cs: number;
  ce: number;
  /** Comparing: on, and the compare range has data. */
  on: boolean;
  /** Compare is on, but no page has numbers that far back. */
  noData: boolean;
  /** Days per point on the chart: day up to 31 days, week up to 120, month beyond (PATTERNS.md 9.7). */
  B: number;
};

/** The same day a year back (Feb 29 → Feb 28). */
export function minusYear(n: number) {
  const d = dateOf(n);
  const y = d.getUTCFullYear() - 1;
  const m = d.getUTCMonth();
  const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Math.round(Date.UTC(y, m, Math.min(d.getUTCDate(), dim)) / 86_400_000);
}

export function spanOf(s: number, e: number, mode: CompareMode, customStart: number | null, pages: Page[]): Span {
  const L = e - s + 1;
  let cs: number;
  if (mode === "year") cs = minusYear(s);
  else if (mode === "custom" && customStart !== null && customStart + L - 1 < s) cs = customStart;
  else cs = s - L;
  const ce = cs + L - 1;
  const noData = mode !== "off" && (pages.length === 0 || pages.every((p) => p.conn > ce) || ce < DATA_START);
  return { s, e, L, cs, ce, on: mode !== "off" && !noData, noData, B: L <= 31 ? 1 : L <= 120 ? 7 : 30 };
}

// ── Post numbers at an age
/** Share of its day-30 number a post has at `age` days (a network's own pace). */
const grow = (age: number, tau: number) => (1 - Math.exp(-age / tau)) / (1 - Math.exp(-30 / tau));
/** Snapshots: daily to day 7, weekly to day 30, then they stop (AC-SOC-M-02). */
const snap = (age: number) => (age >= 30 ? 30 : age >= 7 ? Math.floor(age / 7) * 7 : age);
/** How old a post's numbers are: up to 30 days, and never past the day its page stopped. */
export const ageOf = (t: InsightTarget, p: InsightPage) => Math.min(30, NOW_DAY - t.day, p.disc !== undefined ? Math.max(0, p.disc - t.day) : 99);
/** A post's number at `age` days (capped at the post's own age). */
export function valueAt(t: InsightTarget, p: InsightPage, key: string, age = 99) {
  const v = t.m?.[key];
  if (v === undefined) return null;
  return Math.round(v * grow(snap(Math.min(age, ageOf(t, p))), NETWORK_STATS[p.network].tau));
}
/** The day-30 share at `age` days, for a post's growth list. */
export const grownAt = (v: number, age: number, p: InsightPage) => Math.round(v * grow(age, NETWORK_STATS[p.network].tau));
export const interactionsOf = (t: InsightTarget, p: InsightPage, age = 99) =>
  t.m ? NETWORK_STATS[p.network].rate.reduce((s, k) => s + (valueAt(t, p, k, age) ?? 0), 0) : null;

export type Totals = {
  posts: number;
  failed: number;
  /** Posts with numbers. */
  n: number;
  /** null = the network gives none for these pages. */
  seen: number | null;
  rows: Record<string, number>;
  inter: number | null;
  need: number;
  rep: number;
  mins: number;
  /** Some page here has no Inbox (TikTok). */
  noInbox: boolean;
};

/**
 * Totals of the posts that went out from `a` to `b`. With `match` (the current period's first day), each post is read
 * at the age the post on the same day of the current period has now: same post age.
 */
export function sum(pages: Page[], a: number, b: number, match?: number): Totals {
  const r: Totals = { posts: 0, failed: 0, n: 0, seen: 0, rows: {}, inter: 0, need: 0, rep: 0, mins: 0, noInbox: false };
  let unknown = false;
  for (const p of pages) {
    const net = NETWORK_STATS[p.network];
    if (!net.inbox) r.noInbox = true;
    for (const t of targetsOf(p.accountId)) {
      if (t.day < a || t.day > b) continue;
      if (!t.ok) {
        r.failed++;
        continue;
      }
      r.posts++;
      const age = match === undefined ? 99 : Math.min(30, NOW_DAY - (match + (t.day - a)));
      if (t.m) {
        r.n++;
        r.seen! += valueAt(t, p, "seen", age) ?? 0;
        for (const [k] of net.rows) {
          const v = valueAt(t, p, k, age) ?? 0;
          r.rows[k] = (r.rows[k] ?? 0) + v;
          if (net.rate.includes(k)) r.inter! += v;
        }
      } else unknown = true;
      if (t.need !== null) {
        r.need += t.need;
        r.rep += t.rep ?? 0;
        r.mins += t.mins ?? 0;
      }
    }
  }
  if (pages.length && pages.every((p) => !p.stats)) unknown = true;
  if (unknown && !r.n) {
    r.seen = null;
    r.inter = null;
  }
  return r;
}

/** Followers at the end of the period and gained over it; `newer` = a page came in during it. */
export function followersOf(pages: Page[], a: number, b: number) {
  let end = 0;
  let start = 0;
  let any = false;
  let newer = false;
  for (const p of pages) {
    const fe = followersOn(p.accountId, b);
    if (fe === null) continue;
    any = true;
    end += fe;
    const fs = followersOn(p.accountId, a - 1);
    if (fs === null) {
      newer = true;
      start += followersOn(p.accountId, Math.max(a, p.conn)) ?? fe;
    } else start += fs;
  }
  return any ? { end, gain: end - start, newer } : null;
}

export const stopped = (p: InsightPage, S: Span) => p.disc !== undefined && p.disc <= S.e;
/** "Stopped Oct 12"; the date never splits over two lines. */
export const stoppedText = (p: InsightPage) => `Stopped ${fd(p.disc!).replace(" ", "\u00a0")}`;

export type Verdict =
  | { k: "none" }
  | { k: "stop"; text: string; tip: string }
  | { k: "new"; tip: string }
  | { k: "few"; tip: string }
  | { k: "ok"; fresh: number };

/** Can these pages' numbers be compared, and if not, what to say instead of a change. */
export function judge(pages: Page[], cur: Totals, cmp: Totals | null, S: Span): Verdict {
  if (!S.on || !cmp) return { k: "none" };
  if (pages.length === 1 && stopped(pages[0], S)) return { k: "stop", text: stoppedText(pages[0]), tip: `Disconnected ${fd(pages[0].disc!)}, numbers stop there` };
  const fresh = pages.filter((p) => p.conn > S.cs);
  if (fresh.length === pages.length) return { k: "new", tip: `Connected ${fd(Math.min(...pages.map((p) => p.conn)))}` };
  // Both ranges need enough posts, so one row never shows a % next to "Too few".
  if (cur.n < MIN_POSTS) return { k: "few", tip: `${fr(S.s, S.e)} had ${cur.n} post${cur.n === 1 ? "" : "s"}` };
  if (cmp.n < MIN_POSTS) return { k: "few", tip: `${fr(S.cs, S.ce)} had ${cmp.n} post${cmp.n === 1 ? "" : "s"}` };
  if ((cmp.seen ?? 0) < MIN_SEEN) return { k: "few", tip: `${fr(S.cs, S.ce)} had ${int(cmp.seen ?? 0)} seen` };
  return { k: "ok", fresh: fresh.length };
}

// ── Over time
export type ChartMetric = "seen" | "inter" | "followers";

/**
 * One line's points from `a` to `b`, one per `B` days. Seen and interactions: running total by the day each post went
 * out. Followers: the count at the end of each point. null before the first page came in; null for the whole line
 * when the network gives no numbers for these pages.
 */
export function seriesOf(pages: Page[], metric: ChartMetric, a: number, b: number, B: number, match?: number): (number | null)[] | null {
  if (!pages.length || pages.every((p) => !p.stats)) return null;
  const nb = Math.ceil((b - a + 1) / B);
  if (metric === "followers") {
    return Array.from({ length: nb }, (_, i) => {
      const d = Math.min(a + (i + 1) * B - 1, b);
      let s = 0;
      let any = false;
      for (const p of pages) {
        const f = followersOn(p.accountId, d);
        if (f !== null) {
          s += f;
          any = true;
        }
      }
      return any ? s : null;
    });
  }
  const v: number[] = Array(nb).fill(0);
  const first = Math.min(...pages.map((p) => p.conn));
  for (const p of pages) {
    for (const t of targetsOf(p.accountId)) {
      if (t.day < a || t.day > b || !t.ok || !t.m) continue;
      const age = match === undefined ? 99 : Math.min(30, NOW_DAY - (match + (t.day - a)));
      v[Math.floor((t.day - a) / B)] += metric === "seen" ? (valueAt(t, p, "seen", age) ?? 0) : (interactionsOf(t, p, age) ?? 0);
    }
  }
  let run = 0;
  return v.map((x, i) => {
    if (Math.min(a + (i + 1) * B - 1, b) < first) return null;
    run += x;
    return run;
  });
}

/** A round step for about four grid lines. */
export function niceStep(r: number) {
  const p = Math.pow(10, Math.floor(Math.log10(r || 1)));
  const f = r / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
