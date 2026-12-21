// When people react most on each network, for the "Best time" heatmap in New post (designer 2026-12-17, PATTERNS.md §9.24).
// The levels are Saella's synthesis of published 2026 studies, not numbers any source gives per hour: 2 = best (several
// sources agree), 1 = good (one or two sources), 0 = quiet. Every source counts in the audience's local time, so the grid
// reads as Vietnam time (GMT+7, the workspace zone); there is no study for Vietnam itself. Top picks are the exact slots
// the sources name. Threads has the fewest studies: `thin`.
// Sources:
//   Sprout Social (3/2026)   https://sproutsocial.com/insights/best-times-to-post-on-social-media/
//   Buffer (2026, per network) https://buffer.com/resources/best-time-to-post-on-facebook/
//   Iconosquare (11/2026)    https://www.iconosquare.com/blog/best-time-to-post-on-social-media
//   Metricool (2026)         https://metricool.com/best-time-to-post-social-networks/
//   Later (Instagram)        https://later.com/blog/best-time-to-post-on-instagram/
//   Threads: Buffer, SocialPilot https://www.socialpilot.co/insights/best-time-to-post-on-threads,
//            Social Champ https://www.socialchamp.com/blog/best-time-to-post-on-threads/
// Once a page has enough posts of its own (PRD-12 SOC-METRICS-001 reads them hourly), its own results should replace these.
import { localIso, type SocialNetwork } from "@/lib/mock/social";
import { addDays, NOW_MS, TODAY_KEY, weekday } from "./model";

export type Level = 0 | 1 | 2;
export const LEVEL_WORD = ["Quiet", "Good", "Best"] as const;
/** Rows of the heatmap, Monday first (weeks start on Monday everywhere, designer 2026-12-16). */
export const BT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
/** 3-hour blocks from 06:00 to midnight; 00–06 is quiet on every network, so it gets one line instead of a column. */
export const BLOCKS = [6, 9, 12, 15, 18, 21] as const;

const R = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
const WEEKDAYS = [0, 1, 2, 3, 4];
const ALL_DAYS = R(0, 7);
/** Days (0 = Mon) × hours. */
type Range = [days: number[], hours: number[]];
type Spec = { best: Range[]; good: Range[]; top: [day: number, hour: number][]; src: string; thin?: boolean };

const SPEC = {
  facebook: {
    best: [[[1, 2, 3], R(8, 13)]],
    good: [[WEEKDAYS, R(13, 22)], [[5, 6], R(19, 22)], [[6], R(8, 11)]],
    top: [[3, 9], [2, 12], [1, 8]],
    src: "Sprout, Buffer, Iconosquare, Metricool · 2026",
  },
  instagram: {
    best: [[[1, 2, 3], R(12, 20)]],
    good: [[[0, 4], R(14, 21)], [[5, 6], R(19, 23)], [[3], R(7, 9)]],
    top: [[2, 12], [2, 18], [1, 13]],
    src: "Sprout, Buffer, Iconosquare, Later, Metricool · 2026",
  },
  threads: {
    best: [[[1, 2, 3], R(9, 12)]],
    good: [[[0, 4], R(9, 13)], [[5, 6], R(10, 12)]],
    top: [[3, 9], [1, 10], [2, 11]],
    src: "Buffer, SocialPilot, Social Champ",
    thin: true,
  },
  linkedin: {
    best: [[[1, 2, 3], R(11, 17)]],
    good: [[[0, 4], R(10, 17)], [[1, 2, 3], [...R(9, 11), ...R(17, 20)]]],
    top: [[2, 16], [1, 11], [3, 14]],
    src: "Sprout, Buffer, Iconosquare, Metricool · 2026",
  },
  tiktok: {
    best: [[ALL_DAYS, R(18, 22)]],
    good: [[WEEKDAYS, R(13, 18)], [[6], R(9, 13)]],
    top: [[6, 20], [0, 20], [5, 19]],
    src: "Sprout, Buffer, Iconosquare, Metricool · 2026",
  },
} satisfies Record<string, Spec>;

export type BestNet = keyof typeof SPEC;
export const isBestNet = (n: SocialNetwork): n is BestNet => n in SPEC;

/** Each network's 7 × 24 grid of levels, Monday first. */
const GRID = Object.fromEntries(
  Object.entries(SPEC).map(([n, s]) => {
    const g: Level[][] = BT_DAYS.map(() => Array<Level>(24).fill(0));
    for (const [lv, ranges] of [[1, s.good], [2, s.best]] as const) {
      for (const [days, hours] of ranges) for (const d of days) for (const h of hours) g[d][h] = Math.max(g[d][h], lv) as Level;
    }
    return [n, g];
  })
) as Record<BestNet, Level[][]>;

export const levelOf = (n: BestNet, d: number, h: number): Level => GRID[n][d][h];
export const sourceOf = (n: BestNet) => SPEC[n].src;
export const thinOf = (n: BestNet) => !!(SPEC[n] as Spec).thin;

/** What the heatmap shows: one network, or every network the post goes to ("all"). */
export type View = BestNet | "all";

/** An hour's score in a view: a network's level; for "all" the mean of the networks' levels, but only when every
 *  network is at least good then (else 0: no shared time). */
export function scoreOf(view: View, nets: readonly BestNet[], d: number, h: number) {
  if (view !== "all") return levelOf(view, d, h);
  if (!nets.every((n) => levelOf(n, d, h) >= 1)) return 0;
  return nets.reduce((a, n) => a + levelOf(n, d, h), 0) / nets.length;
}

/** Some hour of the week suits every network. */
export const hasShared = (nets: readonly BestNet[]) => BT_DAYS.some((_, d) => R(0, 24).some((h) => scoreOf("all", nets, d, h) > 0));

/** A block's colour: the mean of its 3 hours in 3 steps, so the grid stays easy to scan. */
export function blockLevel(view: View, nets: readonly BestNet[], d: number, b: number): Level {
  const mean = (scoreOf(view, nets, d, b) + scoreOf(view, nets, d, b + 1) + scoreOf(view, nets, d, b + 2)) / 3;
  return mean < 0.5 ? 0 : mean < 1.5 ? 1 : 2;
}

/** The strongest hour in a block (the earliest on a tie): what a click on the block picks. */
export function blockPeak(view: View, nets: readonly BestNet[], d: number, b: number) {
  let best = b;
  for (const h of [b + 1, b + 2]) if (scoreOf(view, nets, d, h) > scoreOf(view, nets, d, best)) best = h;
  return best;
}

const hhmm = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** The next time weekday `d` (0 = Mon), hour `h` comes round, strictly after now: an ISO instant in workspace time. */
export function nextAt(d: number, h: number) {
  for (let i = 0; i <= 7; i++) {
    const day = addDays(TODAY_KEY, i);
    if (weekday(day) - 1 !== d) continue;
    const iso = localIso(day, hhmm(h));
    if (Date.parse(iso) > NOW_MS) return iso;
  }
  return localIso(addDays(TODAY_KEY, 7), hhmm(h));
}

/** Fallback times for "Best times" when a network's pages have no posting times (designer 2026-12-17): its Best hours
 *  over the next 4 weeks, soonest first, then its Good hours. The caller takes the first one free on every page. */
export function studyTimes(n: SocialNetwork): string[] {
  const best: string[] = [];
  const good: string[] = [];
  for (let i = 0; i < 28; i++) {
    const day = addDays(TODAY_KEY, i);
    const d = weekday(day) - 1;
    for (let h = 0; h < 24; h++) {
      const lv = isBestNet(n) ? levelOf(n, d, h) : h === 9 ? 1 : 0;
      if (!lv) continue;
      const iso = localIso(day, hhmm(h));
      if (Date.parse(iso) > NOW_MS) (lv === 2 ? best : good).push(iso);
    }
  }
  return best.concat(good);
}

export type Slot = { d: number; h: number };

/** Up to 3 exact times to start from. A network: the slots its sources name. "all": the strongest shared hour of each
 *  day, the 3 best, the soonest first on a tie. */
export function topPicks(view: View, nets: readonly BestNet[]): Slot[] {
  if (view !== "all") return SPEC[view].top.map(([d, h]) => ({ d, h }));
  const best: (Slot & { score: number })[] = [];
  BT_DAYS.forEach((_, d) => {
    let top: (Slot & { score: number }) | null = null;
    for (const h of R(0, 24)) {
      const score = scoreOf("all", nets, d, h);
      if (score > 0 && (!top || score > top.score)) top = { d, h, score };
    }
    if (top) best.push(top);
  });
  return best
    .sort((a, b) => b.score - a.score || Date.parse(nextAt(a.d, a.h)) - Date.parse(nextAt(b.d, b.h)))
    .slice(0, 3)
    .map(({ d, h }) => ({ d, h }));
}

const PART = ["morning", "afternoon", "evening"] as const;
/** The part of the day a network is strongest in: its block with the most over the week (the earliest on a tie). */
function partOf(n: BestNet) {
  let best: number = BLOCKS[0];
  let most = -1;
  for (const b of BLOCKS) {
    const sum = BT_DAYS.reduce((a, _, d) => a + levelOf(n, d, b) + levelOf(n, d, b + 1) + levelOf(n, d, b + 2), 0);
    if (sum > most) [best, most] = [b, sum];
  }
  return PART[best < 12 ? 0 : best < 18 ? 1 : 2];
}

const names = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Why there's no shared time, from the data: "Facebook and Threads do best in the morning, TikTok in the evening."
 *  Null when every network peaks in the same part of the day (the sentence would say nothing true). */
export function apartText(nets: readonly BestNet[], brandOf: (n: BestNet) => string) {
  const groups = PART.map((p) => nets.filter((n) => partOf(n) === p).map(brandOf)).map((xs, i) => ({ xs, part: PART[i] })).filter((g) => g.xs.length);
  if (groups.length < 2) return null;
  const [first, ...rest] = groups;
  const head = `${names(first.xs)} ${first.xs.length > 1 ? "do" : "does"} best in the ${first.part}`;
  return `${[head, ...rest.map((g) => `${names(g.xs)} in the ${g.part}`)].join(", ")}.`;
}
