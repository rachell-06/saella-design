// Social › Insights (PRD-12 US-SOC-M, AC-SOC-M-04/05; designer 2026-12-08). Per-account numbers for the Northwind
// accounts in social.ts (read only here), made up from a small profile per account so every period gives stable numbers.
//   - Numbers stay per account and per network; nothing here adds two networks together (AC-SOC-M-03, BR-SOC-04).
//   - null = the network does not give that number (personal LinkedIn profiles give none, LinkedIn has no private
//     messages, TikTok has no inbox): shown "Not provided", never 0 (social_metrics nulls, PRD-12 data model).
//   - Replies, reply time and posts published are Saella's own counts (inbox and publishing), the same for every network.
// Days are counted back from the mock "today" (constants.ts TODAY): offset 0 = today, 1 = yesterday.
import { TODAY } from "./constants";
import { socialAccounts, type SocialNetwork } from "./social";

/** A page that has not posted for this many days is "quiet" (AC-SOC-M-05). PRD-12 leaves the window open: decisions.md. */
export const QUIET_DAYS = 14;

type Profile = {
  /** Followers today; null = not provided. */
  followers: number | null;
  /** Followers gained per day (negative = losing). */
  growth: number;
  /** People reached per day; null = not provided. */
  reach: number | null;
  /** Likes, comments, shares and saves per person reached; null = not provided. */
  engagement: number | null;
  postsPerWeek: number;
  /** Share of tried posts that failed. */
  failShare: number;
  /** Comments and messages that asked for a reply, per day; null = no inbox for this account. */
  askedPerDay: number | null;
  answeredShare: number;
  /** Average minutes to the first reply. */
  replyMinutes: number;
  /** People who sent a private message, per week; null = the network has no messages for it. */
  messagedPerWeek: number | null;
  /** Days since the last post went out. */
  lastPostDaysAgo: number;
};

const PROFILES: Record<number, Profile> = {
  11: { followers: 18420, growth: 9, reach: 2400, engagement: 0.041, postsPerWeek: 6, failShare: 0.03, askedPerDay: 4, answeredShare: 0.93, replyMinutes: 38, messagedPerWeek: 6, lastPostDaysAgo: 0 },
  12: { followers: 6230, growth: 4, reach: 900, engagement: 0.032, postsPerWeek: 7, failShare: 0.02, askedPerDay: 2, answeredShare: 0.86, replyMinutes: 75, messagedPerWeek: 3, lastPostDaysAgo: 0 },
  // The quiet one (AC-SOC-M-05): nothing out for 21 days.
  13: { followers: 2940, growth: -1, reach: 60, engagement: 0.011, postsPerWeek: 1, failShare: 0, askedPerDay: 0.2, answeredShare: 0.5, replyMinutes: 300, messagedPerWeek: 1, lastPostDaysAgo: 21 },
  21: { followers: 24800, growth: 22, reach: 5100, engagement: 0.068, postsPerWeek: 7, failShare: 0.02, askedPerDay: 3, answeredShare: 0.91, replyMinutes: 52, messagedPerWeek: 9, lastPostDaysAgo: 0 },
  // Sign-in expired (social.ts): posts fail until someone reconnects it.
  22: { followers: 3150, growth: 2, reach: 350, engagement: 0.039, postsPerWeek: 1, failShare: 0.4, askedPerDay: 0.5, answeredShare: 0.6, replyMinutes: 240, messagedPerWeek: 2, lastPostDaysAgo: 4 },
  41: { followers: 3870, growth: 3, reach: 700, engagement: 0.029, postsPerWeek: 3, failShare: 0.05, askedPerDay: 0.6, answeredShare: 0.8, replyMinutes: 180, messagedPerWeek: null, lastPostDaysAgo: 0 },
  // A personal LinkedIn profile: LinkedIn shares no numbers for it (PRD-12 BR-SOC-05).
  42: { followers: null, growth: 0, reach: null, engagement: null, postsPerWeek: 1, failShare: 0.2, askedPerDay: null, answeredShare: 0, replyMinutes: 0, messagedPerWeek: null, lastPostDaysAgo: 0 },
  43: { followers: 1120, growth: 1, reach: 180, engagement: 0.022, postsPerWeek: 1, failShare: 0, askedPerDay: 0.1, answeredShare: 1, replyMinutes: 600, messagedPerWeek: null, lastPostDaysAgo: 5 },
  51: { followers: 41300, growth: 60, reach: 9800, engagement: 0.084, postsPerWeek: 3, failShare: 0, askedPerDay: null, answeredShare: 0, replyMinutes: 0, messagedPerWeek: null, lastPostDaysAgo: 1 },
  52: { followers: 1980, growth: 0, reach: 40, engagement: 0.015, postsPerWeek: 1, failShare: 0, askedPerDay: null, answeredShare: 0, replyMinutes: 0, messagedPerWeek: null, lastPostDaysAgo: 9 },
};

// A small wobble per account and day, the same on every render.
const wobble = (id: number, d: number) => Math.sin(d * 0.9 + id) * 0.18 + Math.sin(d * 0.31 + id * 2) * 0.12;

/** Followers `d` days ago; null = not provided. */
export function followersAt(accountId: number, d: number): number | null {
  const p = PROFILES[accountId];
  if (!p || p.followers === null) return null;
  // Today's count minus what each later day brought (growth with the same wobble as reach).
  let gained = 0;
  for (let k = 0; k < d; k++) gained += p.growth * (1 + 2 * wobble(accountId + 3, k));
  return Math.max(0, Math.round(p.followers - gained));
}

/** People reached over `days` days ending `end` days ago (end included); null = not provided. */
export function reachOver(accountId: number, end: number, days: number): number | null {
  const p = PROFILES[accountId];
  if (!p || p.reach === null) return null;
  let total = 0;
  for (let d = end; d < end + days; d++) total += p.reach * (1 + wobble(accountId, d));
  return Math.round(total);
}

export type AccountInsights = {
  accountId: number;
  network: SocialNetwork;
  followers: number | null;
  reach: number | null;
  engagements: number | null;
  /** Conversations that asked for a reply; null = no inbox for this account. */
  asked: number | null;
  answered: number | null;
  /** Total minutes to first reply over the answered ones (average = replyMinutes ÷ answered). */
  replyMinutes: number | null;
  tried: number;
  published: number;
  messaged: number | null;
  lastPostDaysAgo: number;
};

/** One account's numbers for the period of `days` days ending `end` days ago. */
export function accountInsights(accountId: number, end: number, days: number): AccountInsights {
  const p = PROFILES[accountId];
  const network = socialAccounts.find((a) => a.id === accountId)?.network ?? "facebook";
  const reach = reachOver(accountId, end, days);
  // Posts only on the days after the last one went out (a quiet page tried nothing since).
  const activeDays = Math.max(0, end + days - Math.max(end, p.lastPostDaysAgo));
  const tried = Math.round((p.postsPerWeek * activeDays) / 7);
  const asked = p.askedPerDay === null ? null : Math.round(p.askedPerDay * days);
  const answered = asked === null ? null : Math.round(asked * p.answeredShare);
  return {
    accountId,
    network,
    followers: followersAt(accountId, end),
    reach,
    engagements: reach === null || p.engagement === null ? null : Math.round(reach * p.engagement * (1 + Math.sin(days + accountId) * 0.04)),
    asked,
    answered,
    replyMinutes: answered === null ? null : Math.round(answered * p.replyMinutes * (1 + Math.sin(days * 0.5 + accountId) * 0.06)),
    tried,
    published: tried - Math.round(tried * p.failShare),
    messaged: p.messagedPerWeek === null ? null : Math.round((p.messagedPerWeek * days) / 7),
    lastPostDaysAgo: p.lastPostDaysAgo,
  };
}

/** Days from `iso` (YYYY-MM-DD) back to the mock today: 0 = today. */
export const daysAgo = (iso: string) => Math.round((Date.parse(`${TODAY}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86_400_000);
