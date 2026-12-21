// Social › Insights (PRD-12 US-SOC-M; design "L1" approved by the designer 2026-12-11, PATTERNS.md 9.26). Seeded,
// post-level history for the Northwind pages in social.ts, so every range and every compare range gives stable,
// honest numbers:
//   - One row per post per page (a "target"), with the numbers the network gives at day 30. A younger post shows the
//     share it had at its age (snapshots hourly → daily → weekly, stop at day 30: AC-SOC-M-02, SOC-METRICS-001).
//   - null numbers = the network doesn't give them (personal LinkedIn profiles, TikTok without the stats permission):
//     "Not provided", never 0 (BR-SOC-05).
//   - Followers per page per day (AC-SOC-M-04; where the live app keeps them is still open, decisions.md).
//   - A page that disconnected keeps its history up to that day (AC-SOC-C-05); posts after it didn't go out.
//   - Every post sits in one collection (social.ts socialCollections, designer 2026-12-09).
// Demo states (`?demo=` on /social/insights, like /agent): new · few · lastyear · nostats. Not part of the screen.
// Days are whole days since 1970-01-01 (UTC); the mock today (constants.ts TODAY) is the last day with numbers.
import { TODAY } from "./constants";
import type { SocialNetwork } from "./social";

const DAY_MS = 86_400_000;
export const D = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
export const dayNum = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
export const isoOf = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** Last day with numbers: the mock today. */
export const LAST_DAY = dayNum(TODAY);
/** A post's age is counted to the end of today: one sent today is 1 day old. */
export const NOW_DAY = LAST_DAY + 1;
/** The first day Saella has numbers for (before any demo state moves it). */
export const DATA_START = D(2025, 6, 1);

export const INSIGHT_NETWORKS = ["facebook", "instagram", "threads", "linkedin", "tiktok"] as const satisfies readonly SocialNetwork[];
export type InsightNetwork = (typeof INSIGHT_NETWORKS)[number];

/** The four post numbers every network has under its own name (the KPI row): views, reactions, comments, shares. */
export type MetricKind = "likes" | "comments" | "shares";

/** Each network's own words (AC-SOC-M-03): what it counts and how fast a post gathers it. */
export type NetworkStats = {
  /** [key, the network's own label, share of views at day 30, the KPI it adds to (null: none)]. */
  rows: [string, string, number, MetricKind | null][];
  /** Keys that count as interactions for the interaction rate (clicks don't). */
  rate: string[];
  /** How fast a post gathers its numbers (days); bigger = slower. */
  tau: number;
  /** Comments and messages come into Saella's Inbox. TikTok's don't. */
  inbox: boolean;
  /** "Page" (Facebook, LinkedIn company) or "account". */
  unit: "Page" | "account";
};

export const NETWORK_STATS: Record<InsightNetwork, NetworkStats> = {
  facebook: { rows: [["reactions", "Reactions", 0.016, "likes"], ["comments", "Comments", 0.0027, "comments"], ["shares", "Shares", 0.0013, "shares"]], rate: ["reactions", "comments", "shares"], tau: 1, inbox: true, unit: "Page" },
  instagram: { rows: [["likes", "Likes", 0.026, "likes"], ["comments", "Comments", 0.0026, "comments"], ["saves", "Saves", 0.0036, null], ["shares", "Shares", 0.0021, "shares"]], rate: ["likes", "comments", "saves", "shares"], tau: 1.3, inbox: true, unit: "account" },
  threads: { rows: [["likes", "Likes", 0.04, "likes"], ["replies", "Replies", 0.006, "comments"], ["reposts", "Reposts", 0.003, "shares"]], rate: ["likes", "replies", "reposts"], tau: 0.8, inbox: true, unit: "account" },
  linkedin: { rows: [["reactions", "Reactions", 0.022, "likes"], ["comments", "Comments", 0.004, "comments"], ["shares", "Shares", 0.002, "shares"], ["clicks", "Clicks", 0.04, null]], rate: ["reactions", "comments", "shares"], tau: 2, inbox: true, unit: "Page" },
  tiktok: { rows: [["likes", "Likes", 0.07, "likes"], ["comments", "Comments", 0.004, "comments"], ["shares", "Shares", 0.005, "shares"]], rate: ["likes", "comments", "shares"], tau: 3, inbox: false, unit: "account" },
};

export type InsightPage = {
  accountId: number;
  network: InsightNetwork;
  /** Pages of one brand share posts. */
  brand: string;
  /** First day Saella has its numbers. */
  conn: number;
  /** Day it stopped: disconnected (sign-in expired) or turned off. Numbers stop there. */
  disc?: number;
  /** Posts planned after `disc` were tried and didn't go out (sign-in expired; a page turned off isn't tried). */
  failsAfterDisc?: boolean;
  /** The network gives numbers for it (a personal LinkedIn profile gets none). */
  stats: boolean;
  /** A personal profile: LinkedIn never shares its numbers. */
  profile?: boolean;
  /** Views per post at the start, its trend over the history, followers at the start and gained per day. */
  base: number;
  trend: number;
  followers: number;
  perDay: number;
};

const BASE_PAGES: InsightPage[] = [
  { accountId: 11, network: "facebook", brand: "nc", conn: DATA_START, stats: true, base: 2900, trend: -0.25, followers: 17600, perDay: 3 },
  { accountId: 12, network: "facebook", brand: "ns", conn: DATA_START, stats: true, base: 1550, trend: 0.1, followers: 5900, perDay: 1.4 },
  // Turned off in Saella on Oct 5 (social.ts status "disabled").
  { accountId: 13, network: "facebook", brand: "ou", conn: DATA_START, disc: D(2026, 10, 5), stats: true, base: 700, trend: -0.2, followers: 2900, perDay: 0.3 },
  { accountId: 21, network: "instagram", brand: "nc", conn: DATA_START, stats: true, base: 5200, trend: 0.3, followers: 20800, perDay: 11 },
  // Sign-in expired on Oct 12 (social.ts login "expired"): the one disconnected account.
  { accountId: 22, network: "instagram", brand: "ns", conn: DATA_START, disc: D(2026, 10, 12), failsAfterDisc: true, stats: true, base: 1250, trend: -0.1, followers: 3000, perDay: 0.5 },
  { accountId: 23, network: "instagram", brand: "cl", conn: D(2025, 9, 15), stats: true, base: 1850, trend: 0.5, followers: 1600, perDay: 4 },
  { accountId: 31, network: "threads", brand: "nc", conn: DATA_START, stats: true, base: 1200, trend: -0.15, followers: 3700, perDay: 4 },
  { accountId: 41, network: "linkedin", brand: "nc", conn: DATA_START, stats: true, base: 560, trend: -0.05, followers: 3500, perDay: 1 },
  // A personal LinkedIn profile: LinkedIn shares no numbers for it (BR-SOC-05). It shares some of the Page's posts.
  { accountId: 42, network: "linkedin", brand: "nc", conn: DATA_START, stats: false, profile: true, base: 0, trend: 0, followers: 0, perDay: 0 },
  { accountId: 43, network: "linkedin", brand: "ca", conn: D(2026, 3, 2), stats: true, base: 240, trend: 0.1, followers: 1000, perDay: 0.4 },
  { accountId: 51, network: "tiktok", brand: "cl", conn: DATA_START, stats: true, base: 6500, trend: 0.45, followers: 29000, perDay: 35 },
  // Connected Sep 10: "New" against the previous period.
  { accountId: 52, network: "tiktok", brand: "st", conn: D(2026, 9, 10), stats: true, base: 450, trend: 0.2, followers: 1850, perDay: 2 },
];

/** Posts a day per brand, on average. */
const BRAND_RATE: Record<string, number> = { nc: 1.1, cl: 0.9, ns: 0.8, ou: 0.3, st: 0.35, ca: 0.25 };
const CAPTIONS = [
  "New speckled mugs are out of the kiln.",
  "Glazing day: three blues, one favourite.",
  "How we trim a bowl, start to finish.",
  "Weekend wheel class has 4 seats left.",
  "Our clay comes from 40 km away. Here is why.",
  "A quiet morning in the studio café.",
  "The bowl that cracked, and what we learned.",
  "Behind the scenes: loading the kiln.",
  "Restock: the sand-colour plate set.",
  "Meet Linh, who throws every cup by hand.",
  "Matcha in a hand-thrown cup tastes better. We checked.",
  "Seconds sale this Saturday only.",
  "We are hiring a studio assistant.",
  "Five mugs, five glazes. Which one?",
  "From lump to vase in 60 seconds.",
  "Café opens early on Sunday.",
  "Packing orders for Singapore today.",
  "A tiny teapot for a big table.",
  "Glaze test results are in.",
  "Thank you for 2,000 orders.",
];
/** The collection of each caption above (social.ts socialCollections ids): only the ones that hold posts in Posts, so a
 *  collection that is empty there has no results here either. */
const CAPTION_COLLECTION = [1, 1, 1, 3, 1, 2, 1, 1, 3, 3, 2, 3, 2, 1, 1, 2, 3, 3, 1, 3];

export type PostKind = "video" | "photo" | "photos" | "text";

export type InsightTarget = {
  id: string;
  /** The post; one post goes to several pages of a brand. */
  post: number;
  accountId: number;
  day: number;
  /** Hour it went out, workspace time. */
  hour: number;
  text: string;
  /** Collection id (social.ts). */
  col: number;
  kind: PostKind;
  /** Video length in seconds. */
  dur: number | null;
  /** Went out. false = didn't go out. */
  ok: boolean;
  /** Numbers at day 30; null = the network gives none. */
  m: Record<string, number> | null;
  /** Comments and messages that asked for a reply, how many got one, total minutes to the first reply. */
  need: number | null;
  rep: number | null;
  mins: number | null;
};

// Seeded so every render and screenshot reads the same.
function rng(seed: number) {
  let x = seed % 2147483647;
  if (x <= 0) x += 2147483646;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

/** Every post ever planned for every page, as if each page had been connected the whole time and never stopped. The
 *  demo states below cut it to what Saella really has. */
function buildBase() {
  const R = rng(20261028);
  const gauss = () => {
    let u = 0;
    for (let i = 0; i < 6; i++) u += R();
    return u - 3;
  };
  const spread = (s: number) => Math.exp((gauss() * s) / 1.41);
  const targets: InsightTarget[] = [];
  let post = 0;
  const brands = Object.keys(BRAND_RATE);
  for (let d = DATA_START; d <= LAST_DAY; d++) {
    const progress = (d - DATA_START) / (LAST_DAY - DATA_START);
    for (const b of brands) {
      let n = 0;
      for (let x = BRAND_RATE[b]; x > 0; x -= 1) if (R() < Math.min(1, x)) n++;
      const pages = BASE_PAGES.filter((p) => p.brand === b && !p.profile);
      for (let k = 0; k < n; k++) {
        post++;
        let pick = pages.filter(() => R() < 0.85);
        if (!pick.length) pick = [pages[Math.floor(R() * pages.length)]];
        const ci = Math.floor(R() * CAPTIONS.length);
        const hour = 8 + Math.floor(R() * 12);
        // Type and video length from the post number, so no other number moves.
        const kx = (post * 7919) % 100;
        let kind: PostKind = kx < 30 ? "video" : kx < 62 ? "photo" : kx < 78 ? "photos" : "text";
        if (kind === "text" && pick.some((p) => p.network === "tiktok")) kind = "video";
        const dur = kind === "video" ? 12 + ((post * 13) % 45) : null;
        for (const p of pick) {
          const net = NETWORK_STATS[p.network];
          const season = 1 + 0.12 * Math.sin((d - DATA_START) / 58);
          const seen = Math.max(20, Math.round(p.base * (1 + p.trend * progress) * season * spread(0.32) * (R() < 0.03 ? 2 : 1)));
          const m: Record<string, number> = { seen };
          for (const [key, , share] of net.rows) m[key] = Math.round(seen * share * spread(0.4));
          const ok = R() > 0.03;
          let need: number | null = null;
          let rep: number | null = null;
          let mins: number | null = null;
          if (net.inbox) {
            need = Math.round((m.comments ?? m.replies ?? 0) * 0.45 + R() * 3);
            const age = NOW_DAY - d;
            const share = age <= 1 ? 0.35 : age <= 3 ? 0.7 : 0.86 + R() * 0.1;
            rep = Math.min(need, Math.round(need * share));
            mins = rep * (40 + 90 * (1 - progress * 0.4)) * spread(0.5);
          }
          targets.push({ id: `t${targets.length}`, post, accountId: p.accountId, day: d, hour, text: CAPTIONS[ci], col: CAPTION_COLLECTION[ci], kind, dur, ok, m, need, rep, mins });
          // The LinkedIn profile shares every third post of the company Page (no draws: no other number moves).
          if (p.accountId === 41 && post % 3 === 0)
            targets.push({ id: `t${targets.length}`, post, accountId: 42, day: d, hour, text: CAPTIONS[ci], col: CAPTION_COLLECTION[ci], kind, dur, ok, m: null, need: null, rep: null, mins: null });
        }
      }
    }
  }
  const followers: Record<number, number[]> = {};
  for (const p of BASE_PAGES) {
    const row: number[] = [];
    let f = p.followers;
    for (let d = DATA_START; d <= LAST_DAY; d++) {
      const trend = 1 + (p.trend * (d - DATA_START)) / (LAST_DAY - DATA_START);
      f += Math.max(-3, p.perDay * trend * (0.4 + R() * 1.2) + (R() < 0.04 ? p.perDay * 8 : 0));
      row.push(Math.round(f));
    }
    followers[p.accountId] = row;
  }
  return { targets, followers };
}

let BASE: ReturnType<typeof buildBase> | null = null;

export const INSIGHT_DEMOS = ["new", "few", "lastyear", "nostats"] as const;
/** Demo states: a new workspace · a thin month · no data a year back · TikTok without its stats permission. */
export type InsightDemo = (typeof INSIGHT_DEMOS)[number] | null;

/** One page as Saella has it, with its posts and its followers per day. */
export type InsightPageData = InsightPage & { targets: InsightTarget[]; fol: number[] };
export type InsightData = {
  pages: InsightPageData[];
  /** Every target by id, and every page of a post. */
  target: Map<string, InsightTarget>;
  byPost: Map<number, InsightTarget[]>;
  /** The first day any page has numbers: nothing before it can be picked. */
  first: number;
};

const CACHE = new Map<string, InsightData>();

/** What Saella has for a demo state (null: the normal workspace). Built once per state. */
export function insightData(demo: InsightDemo): InsightData {
  const key = demo ?? "normal";
  const hit = CACHE.get(key);
  if (hit) return hit;
  BASE ??= buildBase();
  const pages: InsightPageData[] = BASE_PAGES.map((b) => {
    let conn = b.conn;
    if (demo === "new") conn = Math.max(conn, D(2026, 10, 14));
    if (demo === "lastyear") conn = Math.max(conn, D(2026, 1, 5));
    // A page connected after it stopped never stopped.
    const disc = b.disc !== undefined && b.disc > conn + 3 ? b.disc : undefined;
    const stats = b.stats && !(demo === "nostats" && b.network === "tiktok");
    const targets: InsightTarget[] = [];
    for (const t of BASE!.targets) {
      if (t.accountId !== b.accountId || t.day < conn) continue;
      if (demo === "few" && t.day >= D(2026, 8, 26) && t.day <= D(2026, 9, 27) && t.post % 20) continue;
      const after = disc !== undefined && t.day >= disc;
      if (after && !b.failsAfterDisc) continue;
      const ok = t.ok && !after;
      targets.push({ ...t, ok, m: ok && stats ? t.m : null, need: ok && stats ? t.need : null, rep: ok && stats ? t.rep : null, mins: ok && stats ? t.mins : null });
    }
    return { ...b, conn, disc, stats, targets, fol: BASE!.followers[b.accountId] };
  });
  const target = new Map<string, InsightTarget>();
  const byPost = new Map<number, InsightTarget[]>();
  for (const p of pages)
    for (const t of p.targets) {
      target.set(t.id, t);
      const list = byPost.get(t.post);
      if (list) list.push(t);
      else byPost.set(t.post, [t]);
    }
  const data = { pages, target, byPost, first: Math.min(...pages.map((p) => p.conn)) };
  CACHE.set(key, data);
  return data;
}

/** Followers at the end of `day`; null before Saella had the page, or when the network gives none. Stops the day
 *  before a page disconnected. */
export function followersOn(p: InsightPageData, day: number): number | null {
  if (!p.stats || day < p.conn) return null;
  let d = Math.min(day, LAST_DAY);
  if (p.disc !== undefined && d >= p.disc) d = p.disc - 1;
  const i = d - DATA_START;
  return i < 0 ? null : p.fol[i];
}
