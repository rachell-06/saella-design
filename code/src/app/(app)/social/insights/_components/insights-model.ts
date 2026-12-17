// Insights maths (PATTERNS.md 9.26, design "L1" approved 2026-12-11). One place for every number on the screen, so the
// KPI cards, the chart, the network cards, the top lists, the table and the sheets agree (PATTERNS.md 9.7 "One source"):
//   - A range counts only the posts that went out in it, each post once (B6). A post's numbers stop growing at day 30.
//   - A compare reads each older post at the age the matching new post has now ("same post age"); when the compare
//     range is longer, its extra days read at the age of the current range's last day (A5).
//   - Only pages that were there for BOTH ranges count in a change (B1): connected before the compare start and not
//     stopped. The others still add to the totals; the change says "2 of 3 accounts" (B2).
//   - "Too few to judge yet": under 20 posts or under 100 views on either range (A10).
//   - A change under 1% shows its number in grey (B4); unknown numbers are never 0 (A11, DESIGN.md §2).
import type { SocialAccount } from "@/lib/mock/social";
import {
  D,
  INSIGHT_NETWORKS,
  LAST_DAY,
  NETWORK_STATS,
  NOW_DAY,
  followersOn,
  type InsightNetwork,
  type InsightPageData,
  type InsightTarget,
  type MetricKind,
} from "@/lib/mock/social-insights";

export const MIN_POSTS = 20;
export const MIN_VIEWS = 100;
/** Replied: under 5 comments waiting for a reply is too few to judge (B10). */
export const MIN_REPLIES = 5;
export const FEW = "Too few to judge yet";

/** A page with its live account (name, kind, whether it's connected now). */
export type Page = InsightPageData & { account: SocialAccount };

// ── Formatting
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateOf = (n: number) => new Date(n * 86_400_000);
export const yearOf = (n: number) => dateOf(n).getUTCFullYear();
export const monthOf = (n: number) => dateOf(n).getUTCMonth() + 1;
export const dayOfMonth = (n: number) => dateOf(n).getUTCDate();
/** 0 = Monday … 6 = Sunday. */
export const weekday = (n: number) => (dateOf(n).getUTCDay() + 6) % 7;
export const monthName = (m: number) => MON[m - 1];
/** "Oct 12", or "Oct 12, 2025" with the year. */
export const fd = (n: number, withYear = false) => `${MON[monthOf(n) - 1]} ${dayOfMonth(n)}${withYear ? `, ${yearOf(n)}` : ""}`;
/** "Sep 28 – Oct 27"; the year only when it isn't this year. */
export function fr(a: number, b: number) {
  if (yearOf(a) !== yearOf(b)) return `${fd(a, true)} – ${fd(b, true)}`;
  return `${fd(a)} – ${fd(b)}${yearOf(a) !== yearOf(LAST_DAY) ? `, ${yearOf(a)}` : ""}`;
}
/** Like fr, one month written once: "Sep 1 – 27" (B9). */
export function frShort(a: number, b: number) {
  if (yearOf(a) !== yearOf(b) || monthOf(a) !== monthOf(b)) return fr(a, b);
  return `${fd(a)} – ${dayOfMonth(b)}${yearOf(a) !== yearOf(LAST_DAY) ? `, ${yearOf(a)}` : ""}`;
}
export const int = (v: number) => Math.round(v).toLocaleString("en-US");
export const signed = (v: number) => (v >= 0 ? `+${int(v)}` : `−${int(-v)}`);
/** Net followers in a range: "+312", "−12", "0". */
export const netNum = (v: number) => (v === 0 ? "0" : signed(v));
export const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;
export const pct0 = (v: number) => `${Math.round(v * 100)}%`;
export const plural = (n: number, w: string) => `${int(n)} ${w}${n === 1 ? "" : "s"}`;
export const compact = (v: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
/** "1:05" for a video. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// ── Networks and metrics
export const NET_NAME: Record<InsightNetwork, string> = { facebook: "Facebook", instagram: "Instagram", threads: "Threads", linkedin: "LinkedIn", tiktok: "TikTok" };
/** The four post numbers, under the KPI names; each network calls them its own way (netLabel). */
export type Metric = "views" | MetricKind;
export type KpiMetric = Metric | "followers";
export const POST_METRICS: { key: Metric; label: string }[] = [
  { key: "views", label: "Views" },
  { key: "likes", label: "Reactions" },
  { key: "comments", label: "Comments" },
  { key: "shares", label: "Shares" },
];
export const KPI_METRICS: { key: KpiMetric; label: string }[] = [...POST_METRICS, { key: "followers", label: "Followers" }];
export const metricLabel = (k: KpiMetric) => KPI_METRICS.find((m) => m.key === k)!.label;
/** A network's own name for a KPI number: Instagram "Likes", Threads "Replies". */
export function netLabel(n: InsightNetwork, k: KpiMetric) {
  if (k === "views" || k === "followers") return metricLabel(k);
  return NETWORK_STATS[n].rows.find((r) => r[3] === k)![1];
}
/** LinkedIn counts impressions; they show as Views with this note (AC-SOC-M-03). */
export const LINKEDIN_VIEWS = "LinkedIn impressions count as views";

/** "3 Pages", "2 Pages · 1 account" (a LinkedIn profile is an account), "2 accounts". */
export function countOf(n: InsightNetwork, ps: Page[]) {
  const prof = ps.filter((p) => p.profile).length;
  const rest = ps.length - prof;
  const unit = NETWORK_STATS[n].unit;
  return [rest || !prof ? `${int(rest)} ${unit}${rest === 1 ? "" : "s"}` : "", prof ? plural(prof, "account") : ""].filter(Boolean).join(" · ");
}
/** What one connection is called: "Facebook Page", "LinkedIn account" (a profile). */
export const kindOf = (p: Page) => (p.profile ? "LinkedIn account" : `${NET_NAME[p.network]} ${NETWORK_STATS[p.network].unit}`);

// ── Ranges
export type Per = "month" | "quarter" | "custom";
export type CmpMode = "off" | "prev" | "year" | "custom";
/** What the date button applies: the range, and what it's compared with. */
export type RangePick = { per: Per; s: number; e: number; cmp: CmpMode; cs: number | null };
export type Gran = "day" | "week" | "month";
export type Span = {
  s: number;
  e: number;
  L: number;
  /** The compare range and its length (a whole month or quarter can be longer or shorter, B3). */
  cs: number;
  ce: number;
  CL: number;
  /** Comparing: on, and some page has numbers that far back. */
  on: boolean;
  /** Compare is on, but no page has numbers for that range. */
  noData: boolean;
  /** Custom compare not picked yet (only while picking). */
  bad: boolean;
  /** Chart points: a day up to 31 days, a week (Mon–Sun) up to 120, a month beyond (PATTERNS.md 9.7, B11). */
  gran: Gran;
  per: Per;
  cmp: CmpMode;
};

export const isUnit = (per: Per): per is "month" | "quarter" => per === "month" || per === "quarter";
/** Year and month (1–12) or quarter (1–4) of a day. */
export function yi(per: "month" | "quarter", n: number): [number, number] {
  return [yearOf(n), per === "month" ? monthOf(n) : Math.ceil(monthOf(n) / 3)];
}
/** A month or quarter of year y: first day, last day up to the last day with numbers, and whether it's over. */
export function unitRg(per: "month" | "quarter", y: number, i: number) {
  const m = per === "month" ? i : i * 3 - 2;
  const len = per === "month" ? 1 : 3;
  const s = D(y, m, 1);
  const end = D(y, m + len, 1) - 1;
  return { s, e: Math.min(end, LAST_DAY), full: end <= LAST_DAY };
}
export function unitName(per: "month" | "quarter", n: number) {
  const [y, i] = yi(per, n);
  return `${per === "month" ? MON[i - 1] : `Q${i}`} ${y}`;
}
/** The same day a year back (Feb 29 → Feb 28). */
export function minusYear(n: number) {
  const y = yearOf(n) - 1;
  const m = monthOf(n);
  const dim = dayOfMonth(D(y, m + 1, 1) - 1);
  return D(y, m, Math.min(dayOfMonth(n), dim));
}
/** The month or quarter compared with: [year, index], or null (custom not picked yet). */
function cmpUnit(o: RangePick): [number, number] | null {
  const per = o.per as "month" | "quarter";
  const [y, i] = yi(per, o.s);
  const k = per === "month" ? 12 : 4;
  if (o.cmp === "prev") return i > 1 ? [y, i - 1] : [y - 1, k];
  if (o.cmp === "year") return [y - 1, i];
  return o.cs !== null && o.cs < o.s ? yi(per, o.cs) : null;
}

export function spanOf(o: RangePick, pages: Page[]): Span {
  const { s, e } = o;
  const L = e - s + 1;
  let cs: number;
  let ce: number;
  let bad = false;
  const cu = isUnit(o.per) && o.cmp !== "off" ? cmpUnit(o) : null;
  if (cu) {
    // A whole month or quarter against a whole one; while this one is still going, the same number of days (B3, B9).
    const r = unitRg(o.per as "month" | "quarter", ...cu);
    const full = unitRg(o.per as "month" | "quarter", ...yi(o.per as "month" | "quarter", s)).full;
    cs = r.s;
    ce = full ? r.e : Math.min(cs + L - 1, r.e);
  } else if (o.cmp === "year") {
    cs = minusYear(s);
    ce = cs + L - 1;
  } else if (o.cmp === "custom" && !isUnit(o.per) && o.cs !== null && o.cs + L - 1 < s) {
    cs = o.cs;
    ce = cs + L - 1;
  } else {
    bad = o.cmp === "custom";
    ce = s - 1;
    cs = ce - L + 1;
  }
  const on = o.cmp !== "off" && !bad;
  const counted = pages.filter((p) => p.stats);
  const noData = on && counted.length > 0 && counted.every((p) => p.conn > ce);
  return { s, e, L, cs, ce, CL: ce - cs + 1, on: on && !noData, noData, bad, gran: L <= 31 ? "day" : L <= 120 ? "week" : "month", per: o.per, cmp: o.cmp };
}

/** The button: "Oct 2026", "Q4 2026" or the dates. */
export const rangeLabel = (o: RangePick) => (isUnit(o.per) ? unitName(o.per, o.s) : fr(o.s, o.e));
/** What it's compared with: "Q4 2025"; a month still going against "Sep 1 – 27" (B9); or the dates. */
export function vsLabel(o: RangePick, S: Span) {
  if (isUnit(o.per)) return unitRg(o.per, ...yi(o.per, o.s)).full ? unitName(o.per, S.cs) : frShort(S.cs, S.ce);
  return fr(S.cs, S.ce);
}
/** "28 vs 31 days" when the two ranges differ in length (B3); "" when they match. */
export const dayCounts = (S: Span) => (S.L === S.CL ? "" : `${S.L} vs ${S.CL} days`);

// ── Post numbers at an age
/** Share of its day-30 number a post has at `age` days (a network's own pace). */
const grow = (age: number, tau: number) => (1 - Math.exp(-age / tau)) / (1 - Math.exp(-30 / tau));
/** Snapshots: daily to day 7, weekly to day 30, then they stop (AC-SOC-M-02). */
export const snap = (age: number) => (age >= 30 ? 30 : age >= 7 ? Math.floor(age / 7) * 7 : age);
/** How old a post's numbers are: up to 30 days, and never past the day its page stopped. */
export const ageOf = (t: InsightTarget, p: Page) => Math.min(30, NOW_DAY - t.day, p.disc !== undefined ? Math.max(0, p.disc - t.day) : 99);
/** A post's number at `age` days (capped at the post's own age); null when the network gives none. */
export function valueAt(t: InsightTarget, p: Page, key: string, age = 99) {
  const v = t.m?.[key];
  if (v === undefined) return null;
  return Math.round(v * grow(snap(Math.min(age, ageOf(t, p))), NETWORK_STATS[p.network].tau));
}
/** The number that adds to a KPI: Facebook reactions, Instagram likes, Threads replies… */
export function metricAt(t: InsightTarget, p: Page, k: Metric, age = 99) {
  if (k === "views") return valueAt(t, p, "seen", age);
  const row = NETWORK_STATS[p.network].rows.find((r) => r[3] === k);
  return row ? valueAt(t, p, row[0], age) : null;
}
export function interactionsOf(t: InsightTarget, p: Page, age = 99) {
  if (!t.m) return null;
  return NETWORK_STATS[p.network].rate.reduce((s, k) => s + (valueAt(t, p, k, age) ?? 0), 0);
}

export type Totals = {
  /** Posts that went out (each post once, B6), and those of them with numbers. */
  posts: number;
  n: number;
  /** Some page here gets numbers from its network. false: every number is "Not provided". */
  stats: boolean;
  /** null: no number (no posts with numbers, or not provided). */
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  /** The network's own rows, by key. */
  rows: Record<string, number>;
  inter: number | null;
  /** Comments and messages that asked for a reply, replied, minutes to reply. */
  need: number;
  rep: number;
};
export type SumOpts = {
  /** Read the posts at the age the same day of the range starting `match` has now (same post age). */
  match?: number;
  /** That range's length: days past it read at its last day's age (A5). */
  L?: number;
  only?: (t: InsightTarget) => boolean;
};
const ageFor = (t: InsightTarget, a: number, o?: SumOpts) =>
  o?.match === undefined ? 99 : Math.min(30, NOW_DAY - (o.match + Math.min(t.day - a, (o.L ?? 99999) - 1)));

/** Totals of the posts that went out from `a` to `b`. */
export function sum(pages: Page[], a: number, b: number, o?: SumOpts): Totals {
  const posts = new Set<number>();
  const withNumbers = new Set<number>();
  const r: Totals = { posts: 0, n: 0, stats: pages.some((p) => p.stats), views: 0, likes: 0, comments: 0, shares: 0, rows: {}, inter: 0, need: 0, rep: 0 };
  for (const p of pages) {
    const net = NETWORK_STATS[p.network];
    for (const t of p.targets) {
      if (t.day < a || t.day > b || !t.ok || (o?.only && !o.only(t))) continue;
      posts.add(t.post);
      if (t.need !== null) {
        r.need += t.need;
        r.rep += t.rep ?? 0;
      }
      if (!t.m) continue;
      withNumbers.add(t.post);
      const age = ageFor(t, a, o);
      r.views! += valueAt(t, p, "seen", age) ?? 0;
      for (const [k, , , kind] of net.rows) {
        const v = valueAt(t, p, k, age) ?? 0;
        r.rows[k] = (r.rows[k] ?? 0) + v;
        if (kind) r[kind]! += v;
        if (net.rate.includes(k)) r.inter! += v;
      }
    }
  }
  r.posts = posts.size;
  r.n = withNumbers.size;
  // No post with numbers: no number at all ("–" or "Not provided"), never 0.
  if (!r.n) r.views = r.likes = r.comments = r.shares = r.inter = null;
  return r;
}
export const metricOf = (t: Totals, k: Metric) => t[k];

/** Followers at the end of the range and gained over it (`newer`: a page came in during it). */
export function follow(pages: Page[], a: number, b: number) {
  let end = 0;
  let start = 0;
  let any = false;
  let newer = false;
  for (const p of pages) {
    const fe = followersOn(p, b);
    if (fe === null) continue;
    any = true;
    end += fe;
    const fs = followersOn(p, a - 1);
    if (fs === null) {
      newer = true;
      start += followersOn(p, Math.max(a, p.conn)) ?? fe;
    } else start += fs;
  }
  return any ? { end, gain: end - start, newer } : null;
}

// ── Compare
export const stoppedIn = (p: Page, S: Span) => p.disc !== undefined && p.disc <= S.e;
/** "Stopped Oct 12"; the date never splits over two lines. */
export const stopText = (p: Page) => `Stopped ${fd(p.disc!).replace(" ", " ")}`;
/** There for both ranges: connected before the compare start, not stopped (B1). */
export const inBoth = (p: Page, S: Span) => p.stats && p.conn <= S.cs && !stoppedIn(p, S);

export type Verdict = { k: "ok" } | { k: "few" | "new" | "stop"; text: string; tip?: string };
export type Cmp = {
  v: Verdict;
  /** Totals of the pages in both ranges, this range and the compare range (same post age). */
  a: Totals | null;
  b: Totals | null;
  act: Page[];
  /** Pages with numbers left out of the change (new or stopped). */
  left: Page[];
};

function judge(a: Totals, b: Totals, S: Span): Verdict {
  const why = (t: Totals, x: number, y: number) =>
    t.n < MIN_POSTS ? `${fr(x, y)}: ${plural(t.n, "post")}` : (t.views ?? 0) < MIN_VIEWS ? `${fr(x, y)}: ${plural(t.views ?? 0, "view")}` : null;
  const tip = why(a, S.s, S.e) ?? why(b, S.cs, S.ce);
  return tip ? { k: "few", text: FEW, tip } : { k: "ok" };
}

/** The change for a set of pages, or null when nothing is compared (compare off, or no page has numbers). */
export function cmpOf(pages: Page[], S: Span, only?: (t: InsightTarget) => boolean): Cmp | null {
  if (!S.on) return null;
  const counted = pages.filter((p) => p.stats);
  if (!counted.length) return null;
  const act = counted.filter((p) => inBoth(p, S));
  const left = counted.filter((p) => !inBoth(p, S));
  if (!act.length) {
    const live = left.filter((p) => !stoppedIn(p, S));
    if (!live.length) {
      const one = left.length === 1 ? left[0] : null;
      return { v: { k: "stop", text: one ? stopText(one) : "Stopped", tip: one ? `Disconnected ${fd(one.disc!)}` : undefined }, a: null, b: null, act, left };
    }
    return { v: { k: "new", text: "New", tip: `Connected ${fd(Math.min(...live.map((p) => p.conn)))}` }, a: null, b: null, act, left };
  }
  const a = sum(act, S.s, S.e, { only });
  const b = sum(act, S.cs, S.ce, { match: S.s, L: S.L, only });
  return { v: judge(a, b, S), a, b, act, left };
}

/**
 * Followers' change: net followers this range vs the compare range. % only when both grew; a range that lost
 * followers (or none) makes % meaningless ("▼ 57 (127%)"), so the difference alone. Up = this range did better.
 */
export function folChg(a: number, b: number): Chg {
  if (a > 0 && b > 0) return chgN(a, b)!;
  const d = a - b;
  if (!d) return { text: "0", tone: "flat" };
  return { text: `${d > 0 ? "▲" : "▼"} ${diffNum(d)}`, tone: d > 0 ? "up" : "down" };
}

/** A change: up green, down red, under 1% grey with one decimal (B4). Arrow + text, never colour alone. */
export type Chg = { text: string; tone: "up" | "down" | "flat" };
export function chg(a: number | null | undefined, b: number | null | undefined): Chg | null {
  if (a == null || b == null || b === 0) return null;
  const p = ((a - b) / b) * 100;
  const ap = Math.abs(p);
  const arrow = p > 0 ? "▲" : "▼";
  if (ap < 1) {
    const v = Math.round(ap * 10) / 10;
    return v ? { text: `${arrow} ${v}%`, tone: "flat" } : { text: "0%", tone: "flat" };
  }
  return { text: `${arrow} ${Math.round(ap)}%`, tone: p > 0 ? "up" : "down" };
}
/** A difference as a number: whole up to 9,999, then short (12K, 1.2M), so a change never runs long (designer 2026-12-11). */
export const diffNum = (v: number) => (Math.abs(v) < 10000 ? int(Math.abs(v)) : compact(Math.abs(v)));
/** The KPI pill and a network card's Views: the difference and the %, "▲ 98 (8%)", "▼ 37K (9%)". A change that rounds to 0 stays "0%" (A3). */
export function chgN(a: number | null | undefined, b: number | null | undefined): Chg | null {
  const c = chg(a, b);
  if (!c || c.text === "0%" || a == null || b == null) return c;
  const [arrow, pct] = c.text.split(" ");
  return { ...c, text: `${arrow} ${diffNum(a - b)} (${pct})` };
}
/** A network card's rows: the difference only, "▼ 1,154", "▲ 12K"; coloured as chg (grey under 1%). */
export function chgD(a: number | null | undefined, b: number | null | undefined): Chg | null {
  if (a == null || b == null) return null;
  const d = a - b;
  if (!Math.round(d)) return { text: "0", tone: "flat" };
  const tone = chg(a, b)?.tone ?? (d > 0 ? "up" : "down");
  return { text: `${d > 0 ? "▲" : "▼"} ${diffNum(d)}`, tone };
}

/** A pill under a number: a change, or a grey word ("Too few to judge yet", "New", "Stopped Oct 12"). */
export type Pill = { chg: Chg; tip?: string } | { note: string; tip?: string };

/** The KPI row's numbers for a set of pages (also the page sheet, for one page). */
export function kpiOf(pages: Page[], S: Span, word: string) {
  const cur = sum(pages, S.s, S.e);
  const f = follow(pages, S.s, S.e);
  const c = cmpOf(pages, S);
  const partial = !!c && c.act.length > 0 && c.left.length > 0;
  const part = partial ? `${c!.act.length} of ${c!.act.length + c!.left.length} ${word}` : null;
  // Number + % on every pill. Some pages left out (B1): the big number counts them, the change does not, so the tip names both sides.
  const pill = (k: Metric): Pill | null => {
    if (!c) return null;
    if (c.v.k !== "ok") return { note: c.v.text, tip: c.v.tip };
    const x = chgN(c.a![k], c.b![k]);
    if (!x) return null;
    return { chg: x, tip: part ? `${part}: ${int(c.a![k]!)} vs ${int(c.b![k]!)}` : `vs ${fr(S.cs, S.ce)}: ${int(c.b![k]!)}` };
  };
  // Followers: new followers in each range (B7), the same pages as every other change (B1).
  let folPill: Pill | null = null;
  if (c && c.v.k !== "ok") folPill = { note: c.v.text, tip: c.v.tip };
  else if (c) {
    const fa = follow(c.act, S.s, S.e);
    const fb = follow(c.act, S.cs, S.ce);
    const x = fa && fb ? folChg(fa.gain, fb.gain) : null;
    if (x && fa && fb)
      folPill = { chg: x, tip: part ? `${part}: ${netNum(fa.gain)} vs ${netNum(fb.gain)}` : `${fr(S.cs, S.ce)}: ${fb.gain < 0 ? "lost" : "gained"} ${int(Math.abs(fb.gain))}` };
  }
  return { cur, f, c, pill, folPill, part };
}

// ── Over time
export type Bucket = { a: number; b: number };
/** Chart points from `a` to `b`: days, weeks starting Monday, or calendar months (PATTERNS.md 9.7). */
export function bucketsOf(a: number, b: number, gran: Gran): Bucket[] {
  const out: Bucket[] = [];
  let x = a;
  while (x <= b) {
    let end = x;
    if (gran === "week") end = x + (6 - weekday(x));
    if (gran === "month") end = D(yearOf(x), monthOf(x) + 1, 1) - 1;
    end = Math.min(end, b);
    out.push({ a: x, b: end });
    x = end + 1;
  }
  return out;
}

/**
 * One line's points. Post numbers: running total by the day each post went out. Followers: new followers since the
 * first day, added up. null before the first page came in; null for the whole line when no page gets numbers.
 */
export function seriesOf(pages: Page[], metric: KpiMetric, a: number, b: number, gran: Gran, o?: SumOpts): (number | null)[] | null {
  const counted = pages.filter((p) => p.stats);
  if (!counted.length) return null;
  const bk = bucketsOf(a, b, gran);
  if (metric === "followers") {
    return bk.map(({ b: d }) => {
      let v = 0;
      let any = false;
      for (const p of counted) {
        const e = followersOn(p, d);
        if (e === null) continue;
        const s0 = followersOn(p, a - 1) ?? followersOn(p, Math.max(a, p.conn)) ?? e;
        any = true;
        v += e - s0;
      }
      return any ? v : null;
    });
  }
  const v: number[] = Array(bk.length).fill(0);
  const first = Math.min(...counted.map((p) => p.conn));
  for (const p of counted)
    for (const t of p.targets) {
      if (t.day < a || t.day > b || !t.ok || !t.m || (o?.only && !o.only(t))) continue;
      const i = bk.findIndex((x) => t.day <= x.b);
      v[i] += metricAt(t, p, metric, ageFor(t, a, o)) ?? 0;
    }
  let run = 0;
  return v.map((x, i) => {
    if (bk[i].b < first) return null;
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
/** 0 to a round top, shared by every chart of one view (Compare: both charts on one scale). */
export function scaleOf(values: (number | null)[]) {
  const mx0 = Math.max(1, ...values.filter((v): v is number => v !== null));
  const step = niceStep(mx0 / 4);
  const mx = Math.ceil(mx0 / step) * step;
  return { mx, ticks: Array.from({ length: Math.round(mx / step) + 1 }, (_, i) => i * step) };
}

// ── Top posts and collections
/** A post at its best page (B12: the row shows that page's numbers, as the post sheet does). */
export type TopPost = { t: InsightTarget; p: Page; views: number; likes: number; comments: number; shares: number };
export function topPosts(pages: Page[], S: Span, only?: (t: InsightTarget) => boolean): TopPost[] {
  const best = new Map<number, TopPost>();
  for (const p of pages)
    for (const t of p.targets) {
      if (t.day < S.s || t.day > S.e || !t.ok || !t.m || (only && !only(t))) continue;
      const views = valueAt(t, p, "seen") ?? 0;
      const had = best.get(t.post);
      if (had && had.views >= views) continue;
      best.set(t.post, { t, p, views, likes: metricAt(t, p, "likes") ?? 0, comments: metricAt(t, p, "comments") ?? 0, shares: metricAt(t, p, "shares") ?? 0 });
    }
  return [...best.values()].sort((x, y) => y.views - x.views);
}

export type TopCollection = { id: number; name: string; posts: number; tot: Totals };
/** Collections by views in the range, over the pages in view (top 5). */
export function topCollections(pages: Page[], S: Span, collections: readonly { id: number; name: string }[]): TopCollection[] {
  return collections
    .map((c) => {
      const tot = sum(pages, S.s, S.e, { only: (t) => t.col === c.id });
      return { id: c.id, name: c.name, posts: tot.n, tot };
    })
    .filter((x) => x.posts > 0)
    .sort((x, y) => (y.tot.views ?? 0) - (x.tot.views ?? 0))
    .slice(0, 5);
}

// ── Table and sheets
/** "Day 12 of 30", "Final", or "Stopped" for a post whose page disconnected before day 30. */
export function postAge(t: InsightTarget, p: Page) {
  const age = ageOf(t, p);
  if (age >= 30) return "Final";
  if (p.disc !== undefined && p.disc - t.day < Math.min(30, NOW_DAY - t.day)) return "Stopped";
  return `Day ${Math.max(1, age)} of 30`;
}

/**
 * "× usual": the same page's posts of the 90 days before, read at this post's age; needs 20 of them. A post whose
 * page stopped before day 30 has no usual.
 */
export function usualOf(t: InsightTarget, p: Page) {
  if (!t.ok || !t.m) return null;
  if (p.disc !== undefined && p.disc - t.day < 30) return null;
  const a = snap(ageOf(t, p));
  const base = p.targets.filter((b) => b !== t && b.ok && b.m && b.day < t.day && b.day >= t.day - 90 && ageOf(b, p) >= a);
  if (base.length < MIN_POSTS) return null;
  const med = median(base.map((b) => valueAt(b, p, "seen", a)!));
  const v = valueAt(t, p, "seen")!;
  const x = Math.round((v / med) * 10) / 10;
  return { x, base, about: x >= 0.9 && x <= 1.1 };
}
export const median = (a: number[]) => {
  const s = a.slice().sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export { INSIGHT_NETWORKS, LAST_DAY, NETWORK_STATS };
