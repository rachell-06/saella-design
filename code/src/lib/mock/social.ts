// Social posting (live app origin/development 2026-11-05: src/lib/social/*, src/components/social/*; PRD-12
// https://pgg-prd-lib.vercel.app/docs/saella-prd-social). Fictional Northwind Ceramics accounts, posts and inbox: one
// realistic week around the mock clock (constants.ts: Tue Oct 27, 10:00 AM GMT+7), with every state the screens show:
// one post published on 2 of 3 pages, one that failed on its only page (the Instagram that needs reconnecting), drafts
// with and without a time, published posts with numbers, one disconnected account (a second Instagram). No review step:
// a post goes Draft → Scheduled or Published (PRD-12 dropped US-SOC-A, 2026-12-08). Times are UTC ISO strings, shown in GMT+7.
import { CURRENT_USER, NOW } from "./constants";

/** Every network the live app knows (lib/social/types.ts SOCIAL_NETWORKS), in its display order. */
export const SOCIAL_NETWORKS = ["facebook", "instagram", "threads", "linkedin", "tiktok", "youtube", "pinterest"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
/** The networks Saella supports now, in display order: the only ones the UI shows or the agent reads (designer
 *  2026-12-07; Threads back 2026-12-08, a Meta network). Pinterest and YouTube are hidden; their icons, rules and
 *  previews stay, so one of them comes back by adding it here. Douyin is gone (designer 2026-12-10: Saella can't link
 *  to it). */
export const SUPPORTED_NETWORKS: readonly SocialNetwork[] = ["facebook", "instagram", "threads", "linkedin", "tiktok"];

export type AccountKind =
  | "page"
  | "ig_business"
  | "threads_profile"
  | "linkedin_org"
  | "linkedin_member"
  | "tiktok_user"
  | "youtube_channel"
  | "pinterest_user";

/** Weekly posting slots of one account (PRD-12 AC-SOC-S-02): days 1 = Mon … 7 = Sun, times "HH:mm" in its zone. */
export type QueueSlots = { days: number[]; times: string[] };

/** live = posts go here; paused = switched off in the network settings; lost = the login no longer covers it. */
export type SocialAccount = {
  id: number;
  loginId: number;
  network: SocialNetwork;
  kind: AccountKind;
  name: string;
  handle: string | null;
  status: "active" | "disabled" | "lost";
  canPublish: boolean;
  login: { displayName: string | null; status: "active" | "expired" };
  slots?: QueueSlots;
  /** Facebook Page: the Instagram account linked to it (PRD-12 AC-SOC-C-10); its comments and DMs come in through the
   *  Page, and Saella can delete its posts through the Page (AC-SOC-P-12). */
  linkedIg?: number;
  /** Live updates (webhooks) on or off (AC-SOC-C-09: Facebook Pages; designer 2026-12-17: every network with an Inbox).
   *  An Instagram tied to a Page goes by the Page's. Facebook Page: Off: reconnect and allow every permission. */
  realtime?: boolean;
  /** TikTok: connected before drafts existed, so drafts need one reconnect (BR-RULE-SOC-24, EC-SOC-25). */
  noDrafts?: boolean;
};

/** What TikTok's creator info says about one account, read each time the TikTok card opens (PRD-12 AC-SOC-P-11,
 *  TikTok Content Sharing Guidelines). `audited`: TikTok has approved Saella; until then every post is "Only me". */
export type TiktokCreator = {
  nickname: string;
  maxVideoSec: number;
  canPost: boolean;
  /** The creator turned these off in TikTok: their boxes are greyed. */
  commentOff?: boolean;
  duetOff?: boolean;
  stitchOff?: boolean;
};
export const TIKTOK_AUDITED = false;
export const tiktokCreators: Record<number, TiktokCreator> = {
  51: { nickname: "northwind.clay", maxVideoSec: 600, canPost: true, stitchOff: true },
  52: { nickname: "northwind.studio", maxVideoSec: 180, canPost: true },
};
/** Who can see a TikTok video, in TikTok's words; before the audit only "Only me" can be picked. */
export const TIKTOK_PRIVACY = [
  { value: "PUBLIC_TO_EVERYONE", label: "Everyone" },
  { value: "MUTUAL_FOLLOW_FRIENDS", label: "Friends" },
  { value: "FOLLOWER_OF_CREATOR", label: "Followers" },
  { value: "SELF_ONLY", label: "Only me" },
] as const;

/** Every account schedules in the workspace zone for now (PRD-12 keeps a zone per account; the mock has one). */
export const ACCOUNT_TZ = "Ho Chi Minh City (GMT+7)";

/** Per network: which implementation serves it (null = not available on this deployment) and how many accounts one login brings. */
export type NetworkInfo = { network: SocialNetwork; route: "direct" | "mock" | null; fanout: "one" | "many"; error: string | null };

export const NETWORK_INFO: NetworkInfo[] = [
  { network: "facebook", route: "direct", fanout: "many", error: null },
  { network: "instagram", route: "direct", fanout: "one", error: null },
  { network: "threads", route: "direct", fanout: "one", error: null },
  { network: "linkedin", route: "direct", fanout: "many", error: null },
  // A supported network (designer 2026-12-07): no "Demo" tag, though the live app still routes it through providers/mock.ts.
  { network: "tiktok", route: "direct", fanout: "one", error: null },
  // No direct provider yet (live providers/index.ts: "YouTube direct: next").
  { network: "youtube", route: null, fanout: "one", error: null },
  { network: "pinterest", route: "direct", fanout: "one", error: null },
];

/** Networks whose API lets Saella read and answer comments and messages (PRD-12 SOC-FLOW-002). */
export const INBOX_NETWORKS: SocialNetwork[] = ["facebook", "instagram", "threads", "linkedin"];

const WEEKDAYS = [1, 2, 3, 4, 5];
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

export const socialAccounts: SocialAccount[] = [
  { id: 11, loginId: 1, network: "facebook", kind: "page", name: "Northwind Ceramics", handle: null, status: "active", canPublish: true, login: { displayName: "Linh Tran", status: "active" }, slots: { days: [...WEEKDAYS, 6], times: ["09:00", "19:00"] }, linkedIg: 21, realtime: true },
  // Live updates off: it was connected before every permission was asked for (AC-SOC-C-09).
  { id: 12, loginId: 1, network: "facebook", kind: "page", name: "Northwind Studio Café", handle: null, status: "active", canPublish: true, login: { displayName: "Linh Tran", status: "active" }, slots: { days: EVERY_DAY, times: ["08:00", "15:00"] }, linkedIg: 22, realtime: false },
  { id: 13, loginId: 1, network: "facebook", kind: "page", name: "Northwind Outlet", handle: null, status: "disabled", canPublish: true, login: { displayName: "Linh Tran", status: "active" }, realtime: true },
  { id: 21, loginId: 2, network: "instagram", kind: "ig_business", name: "Northwind Ceramics", handle: "northwindceramics", status: "active", canPublish: true, login: { displayName: "northwindceramics", status: "active" }, slots: { days: EVERY_DAY, times: ["12:00", "19:00"] } },
  // Sign-in expired: the one disconnected account, until someone connects this Instagram again.
  { id: 22, loginId: 3, network: "instagram", kind: "ig_business", name: "Northwind Studio Café", handle: "northwind.cafe", status: "active", canPublish: true, login: { displayName: "northwind.cafe", status: "expired" }, slots: { days: [6], times: ["09:00"] } },
  // Connected on its own, no Facebook Page links to it: Saella can't take its posts down (AC-SOC-P-12, Meta).
  { id: 23, loginId: 11, network: "instagram", kind: "ig_business", name: "Northwind Clay", handle: "northwind.clay", status: "active", canPublish: true, login: { displayName: "northwind.clay", status: "active" }, slots: { days: [2, 5], times: ["18:00"] }, realtime: true },
  // Threads signs in with the Instagram account it belongs to (Meta), one profile per login.
  { id: 31, loginId: 10, network: "threads", kind: "threads_profile", name: "Northwind Ceramics", handle: "northwindceramics", status: "active", canPublish: true, login: { displayName: "northwindceramics", status: "active" }, slots: { days: [1, 3, 5], times: ["11:00"] }, realtime: true },
  { id: 41, loginId: 4, network: "linkedin", kind: "linkedin_org", name: "Northwind Ceramics", handle: null, status: "active", canPublish: true, login: { displayName: "Linh Tran", status: "active" }, slots: { days: [2, 3, 4], times: ["09:00"] }, realtime: true },
  { id: 42, loginId: 4, network: "linkedin", kind: "linkedin_member", name: "Linh Tran", handle: null, status: "active", canPublish: true, login: { displayName: "Linh Tran", status: "active" }, realtime: true },
  // An Vo lost Content Admin on this page (PRD-12 EC-SOC-08): it shows "No permission" and takes no posts.
  { id: 43, loginId: 8, network: "linkedin", kind: "linkedin_org", name: "Northwind Careers", handle: null, status: "active", canPublish: false, login: { displayName: "An Vo", status: "active" }, slots: { days: [3], times: ["10:00"] }, realtime: true },
  { id: 51, loginId: 5, network: "tiktok", kind: "tiktok_user", name: "Northwind Clay", handle: "northwind.clay", status: "active", canPublish: true, login: { displayName: "Northwind Clay", status: "active" }, slots: { days: [1, 4, 6], times: ["18:00"] } },
  // Connected before TikTok drafts existed: posting works, drafts need one reconnect (EC-SOC-25).
  { id: 52, loginId: 9, network: "tiktok", kind: "tiktok_user", name: "Northwind Studio", handle: "northwind.studio", status: "active", canPublish: true, login: { displayName: "Northwind Studio", status: "active" }, noDrafts: true },
];

/** How Saella should write for each network (live /api/social/settings). Empty = its usual style. */
export const networkPrompts: Partial<Record<SocialNetwork, string>> = {
  facebook: "Friendly and short, 1–2 emoji, end with 3 hashtags.",
  linkedin: "Professional. Speak to buyers at cafés and boutique hotels; no emoji.",
};

export type SocialMedia = { kind: "image" | "video"; url: string; width?: number; height?: number; durationS?: number };

/** PRD-12 target statuses (draft, queued, publishing, published, failed, removed), plus cancelled. A post's status is
 *  derived from its targets (BR-RULE-SOC-03). */
export type TargetStatus = "draft" | "queued" | "publishing" | "published" | "failed" | "removed" | "cancelled";
/** Why a page is not simply live or queued, worded on screen by `issueText` (social/_components/rules.ts). */
export type TargetIssue =
  | "reconnect"
  | "no_permission"
  | "rate_limited"
  | "pending_network"
  | "timeout"
  /** LinkedIn's provider is down: the page waits (EC-SOC-11). */
  | "provider_down"
  /** TikTok before its audit: only 5 creators a day can post through Saella. */
  | "tiktok_creators"
  /** TikTok: the creator's daily post limit across apps (creator info spam_risk_too_many_posts). */
  | "tiktok_daily"
  /** TikTok: a 6th unposted draft in 24 hours (EC-SOC-25); never retried. */
  | "tiktok_drafts";

/** One account a post goes to, with its own result and newest numbers. */
export type SocialTarget = {
  id: number;
  accountId: number;
  network: SocialNetwork;
  status: TargetStatus;
  issue?: TargetIssue | null;
  /** Sent to the creator's TikTok drafts instead of posted (PRD-12 AC-SOC-P-09/10, BR-RULE-SOC-27): the video only, no
   *  caption, finished in the TikTok app; never sent again, no numbers. Once there it reads Published · "In TikTok drafts". */
  tiktokDraft?: boolean;
  bodyOverride?: string | null;
  /** The network's own media when it has its own post (New post › Write, a locked network); missing = the post's media,
   *  fitted to the network. */
  mediaOverride?: SocialMedia[] | null;
  /** The page has its own post (New post › Write, a locked page, 2026-12-17), not its network's: reopening keeps it
   *  locked. Missing on older posts: read back by comparing texts (`ownFrom`). */
  pageOwn?: boolean;
  /** This page's own time, when the pages of one post go out at different times (New post › "A time per network",
   *  2026-12-09; PRD-12 stores `scheduled_at` per target). Missing = the post's `scheduledAt`, which is then the
   *  earliest page's. List and Calendar show the post once per time (`timeParts`). */
  scheduledAt?: string | null;
  publishedAt?: string | null;
  permalink: string | null;
  /** null = the network has not reported numbers yet (never shown as 0). A missing key = it doesn't report that one. */
  metrics: Record<string, number> | null;
  metricsAt?: string | null;
};

export type SocialPost = {
  id: number;
  /** The collection it belongs to (launch, promo, season). Every post has one (designer 2026-12-09); not in PRD-12. */
  collectionId: number;
  title: string | null;
  createdBy: string;
  createdAt: string;
  /** Last saved (drafts' "Last edited" sort, designer 2026-12-08); missing = never edited since it was made. */
  editedAt?: string;
  /** When it goes or went out; null on a draft without a time. */
  scheduledAt: string | null;
  body: string;
  media: SocialMedia[];
  /** The media is marked as made with AI: Instagram shows its AI label (PRD-12 AC-SOC-P-06); other networks have no field. */
  aiMade?: boolean;
  targets: SocialTarget[];
  /** Sent with "Publish now", never scheduled: its pages still waiting show no "scheduled" clock (designer
   *  2026-12-08), they are part of the send. */
  sentNow?: boolean;
};

export type SocialCollection = { id: number; name: string };

export const socialCollections: SocialCollection[] = [
  { id: 1, name: "Autumn glaze collection" },
  { id: 2, name: "Café partner program" },
  { id: 3, name: "Holiday gift sets" },
  // No posts yet, in Posts or in Insights (lib/mock/social-insights.ts).
  { id: 4, name: "Weekend wheel classes" },
  { id: 5, name: "Behind the studio" },
];

/** A local day and time in workspace time (GMT+7) as a UTC ISO string. */
export const localIso = (day: string, hm: string) => new Date(`${day}T${hm}:00+07:00`).toISOString();

const LINK = (n: SocialNetwork, id: number) => `https://www.${n}.com/northwind/${id}`;
const PHOTO = (k: number): SocialMedia => ({ kind: "image", url: `mock:photo-${k}`, width: 1080, height: 1350 });
const VIDEO = (k: number): SocialMedia => ({ kind: "video", url: `mock:video-${k}`, width: 1080, height: 1920, durationS: 42 });
const NUMBERS_AT = "2026-10-27T02:40:00Z";

const live = (id: number, accountId: number, network: SocialNetwork, at: string, metrics: Record<string, number> | null, extra: Partial<SocialTarget> = {}): SocialTarget => ({
  id,
  accountId,
  network,
  status: "published",
  publishedAt: at,
  permalink: LINK(network, id),
  metrics,
  metricsAt: metrics ? NUMBERS_AT : null,
  ...extra,
});
const queued = (id: number, accountId: number, network: SocialNetwork, extra: Partial<SocialTarget> = {}): SocialTarget => ({
  id,
  accountId,
  network,
  status: "queued",
  permalink: null,
  metrics: null,
  ...extra,
});
const draft = (id: number, accountId: number, network: SocialNetwork): SocialTarget => ({ id, accountId, network, status: "draft", permalink: null, metrics: null });

const MINH = "minh@northwind-ceramics.com";

export const socialPosts: SocialPost[] = [
  // ── Published, last week
  {
    id: 100,
    collectionId: 2,
    title: "Partner pricing announcement",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-21T08:00:00Z",
    scheduledAt: localIso("2026-10-22", "09:00"),
    body: "Opening a café or refreshing a hotel breakfast room? Northwind now offers partner pricing from 50 pieces, custom glaze colours and a 3-week lead time.",
    media: [PHOTO(8)],
    targets: [
      live(1001, 41, "linkedin", localIso("2026-10-22", "09:01"), { impressions: 2210, likes: 57, comments: 6, shares: 4 }),
      live(1002, 43, "linkedin", localIso("2026-10-22", "09:01"), { impressions: 640, likes: 18, comments: 1, shares: 0 }),
    ],
  },
  {
    id: 190,
    collectionId: 1,
    title: "Kiln teaser",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-20T02:00:00Z",
    scheduledAt: localIso("2026-10-21", "19:00"),
    body: "Something warm is coming out of the kiln next week.",
    // Photo and video together: a mixed post (Instagram shows both; Facebook took the photo).
    media: [PHOTO(7), VIDEO(5)],
    targets: [
      // Taken down by Facebook after it went out: its numbers stay (EC-SOC-12).
      { ...live(1901, 11, "facebook", localIso("2026-10-21", "19:01"), { reach: 1180, impressions: 1520, likes: 48, comments: 4, shares: 2 }), status: "removed", permalink: null },
      live(1902, 21, "instagram", localIso("2026-10-21", "19:01"), { views: 3120, reach: 2400, likes: 244, comments: 9, shares: 12, saves: 31 }),
    ],
  },
  // ── Published, this week
  {
    id: 101,
    collectionId: 1,
    title: "Autumn range launch",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-23T02:00:00Z",
    scheduledAt: localIso("2026-10-26", "09:00"),
    body: "Our autumn glazes are here 🍂 Rust, moss and oat, each piece dipped by hand in our Thu Duc studio.\n\nFood-safe, dishwasher-safe, made in small batches. Take 15% off your first order with AUTUMN15 until Nov 30.\n\nnorthwind-ceramics.com/autumn #handmade #ceramics #tableware",
    media: [PHOTO(1), PHOTO(2), PHOTO(3)],
    targets: [
      live(1011, 11, "facebook", localIso("2026-10-26", "09:01"), { reach: 3610, impressions: 4820, likes: 212, comments: 18, shares: 27 }),
      live(1012, 12, "facebook", localIso("2026-10-26", "09:02"), { reach: 980, impressions: 1310, likes: 64, comments: 5, shares: 3 }),
      live(1013, 21, "instagram", localIso("2026-10-26", "09:01"), { views: 6930, reach: 5210, likes: 488, comments: 41, shares: 40, saves: 96 }),
      live(1015, 31, "threads", localIso("2026-10-26", "09:01"), { views: 1840, likes: 96, comments: 7, reposts: 5 }),
      live(1014, 41, "linkedin", localIso("2026-10-26", "09:01"), { impressions: 2210, likes: 57, comments: 6, shares: 4, clicks: 88 }, {
        bodyOverride:
          "Our autumn range is out: 12 hand-glazed pieces in rust, moss and oat, food-safe and dishwasher-safe.\n\nCafé and hotel buyers: ask about volume pricing from 50 pieces.\n\nnorthwind-ceramics.com/autumn",
      }),
    ],
  },
  {
    id: 104,
    collectionId: 1,
    title: "Studio tour reel",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-24T10:00:00Z",
    scheduledAt: localIso("2026-10-26", "18:00"),
    body: "From wet clay to your table: 40 seconds inside the Northwind studio. #pottery #behindthescenes",
    media: [VIDEO(1)],
    targets: [
      live(1041, 51, "tiktok", localIso("2026-10-26", "18:03"), { views: 12840, likes: 1033, comments: 58, shares: 71 }),
      live(1042, 21, "instagram", localIso("2026-10-26", "18:02"), { views: 5120, reach: 3900, likes: 402, comments: 22, shares: 18, saves: 61 }),
    ],
  },
  {
    id: 105,
    collectionId: 1,
    title: "Rust mugs restock",
    createdBy: MINH,
    createdAt: "2026-10-26T09:30:00Z",
    scheduledAt: localIso("2026-10-27", "08:00"),
    body: "Rust mugs are back in stock. 350 ml, fits a flat white with room for latte art.",
    media: [PHOTO(6)],
    targets: [
      live(1051, 11, "facebook", localIso("2026-10-27", "08:01"), { reach: 760, impressions: 980, likes: 41, comments: 3, shares: 1 }),
      // An Instagram no Page links to: deleting the post leaves it live there (AC-SOC-P-12).
      live(1052, 23, "instagram", localIso("2026-10-27", "08:01"), { views: 1420, reach: 1180, likes: 96, comments: 4, shares: 2, saves: 11 }),
    ],
  },
  {
    id: 103,
    collectionId: 1,
    title: null,
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T04:00:00Z",
    scheduledAt: localIso("2026-10-27", "09:00"),
    body: "Oat glaze plates, stacked and ready for your table. Shop the set: northwind-ceramics.com/autumn",
    media: [PHOTO(5)],
    targets: [
      live(1031, 12, "facebook", localIso("2026-10-27", "09:01"), { reach: 510, impressions: 640, likes: 38, comments: 3, shares: 1 }),
      live(1032, 21, "instagram", localIso("2026-10-27", "09:01"), null),
      // The one failed page this week: LinkedIn timed out, nothing was posted. Retry sends only this page.
      { id: 1033, accountId: 42, network: "linkedin", status: "failed", issue: "timeout", permalink: null, metrics: null },
    ],
  },
  {
    id: 106,
    collectionId: 1,
    title: "Glaze colour poll",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T11:00:00Z",
    scheduledAt: localIso("2026-10-27", "09:30"),
    body: "Rust, moss or oat? Tell us your favourite and we'll glaze an extra batch of the winner.",
    media: [],
    targets: [
      // Accepted by the network, not confirmed yet: no link, no numbers.
      { ...live(1061, 42, "linkedin", localIso("2026-10-27", "09:31"), null), issue: "pending_network", permalink: null },
      live(1062, 11, "facebook", localIso("2026-10-27", "09:31"), { reach: 330, impressions: 410, likes: 22, comments: 14 }),
    ],
  },
  {
    // Failed on its only page: the café's Instagram login expired before it went (PRD-12 EC-SOC-02). Post status
    // Failed, noted "Instagram needs reconnecting" (BR-RULE-SOC-28).
    id: 116,
    collectionId: 2,
    title: "Latte art Sunday",
    createdBy: MINH,
    createdAt: "2026-10-25T09:00:00Z",
    scheduledAt: localIso("2026-10-26", "12:00"),
    body: "Sunday latte art practice at the studio café: bring a friend, we'll bring the moss cups.",
    media: [PHOTO(18)],
    targets: [{ id: 1161, accountId: 22, network: "instagram", status: "failed", issue: "reconnect", permalink: null, metrics: null }],
  },
  {
    // Sent to TikTok drafts, not posted (PRD-12 AC-SOC-P-10): Published, noted "In TikTok drafts"; no link, no numbers.
    id: 117,
    collectionId: 1,
    title: "Trimming a moss bowl",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-24T11:00:00Z",
    scheduledAt: localIso("2026-10-25", "18:00"),
    body: "Trimming a moss bowl, start to finish. #pottery #handmade",
    media: [VIDEO(3)],
    targets: [{ ...live(1171, 51, "tiktok", localIso("2026-10-25", "18:01"), null), permalink: null, tiktokDraft: true }],
  },
  {
    // TikTok refused a 6th unposted draft in 24 hours (EC-SOC-25): Failed, explained, no Retry.
    id: 118,
    collectionId: 1,
    title: "Glaze drip close-up",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-25T11:00:00Z",
    scheduledAt: localIso("2026-10-26", "20:00"),
    body: "Watch the moss glaze pool at the foot of a bowl. #ceramics",
    media: [VIDEO(4)],
    targets: [{ id: 1181, accountId: 51, network: "tiktok", status: "failed", issue: "tiktok_drafts", tiktokDraft: true, permalink: null, metrics: null }],
  },
  // ── Going out now
  {
    // Still going out, but one page already failed (PRD-12 BR-RULE-SOC-28): Failed, noted "1 page failed"; it also sits
    // under Status Scheduled while its last page waits (held by Facebook's limit, so it stays in this state).
    // Retry sends only the failed page (AC-SOC-P-04).
    id: 203,
    collectionId: 2,
    title: "Café partner open day",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T03:00:00Z",
    scheduledAt: localIso("2026-10-27", "10:00"),
    body: "Café owners: come by the studio on Saturday, try every glaze on your own espresso, and take a sample cup home.",
    media: [PHOTO(19)],
    targets: [
      live(2031, 11, "facebook", localIso("2026-10-27", "10:00"), null),
      { id: 2032, accountId: 22, network: "instagram", status: "failed", issue: "reconnect", permalink: null, metrics: null },
      queued(2033, 12, "facebook", { issue: "rate_limited" }),
    ],
  },
  {
    id: 202,
    collectionId: 2,
    title: "Partner spotlight: Lantern Café",
    createdBy: MINH,
    createdAt: "2026-10-26T02:58:00Z",
    scheduledAt: localIso("2026-10-27", "10:00"),
    sentNow: true,
    body: "Lantern Café in District 3 serves every flat white in a Northwind moss cup. Thank you for building with us ☕",
    media: [PHOTO(9)],
    targets: [
      { id: 2021, accountId: 11, network: "facebook", status: "publishing", permalink: null, metrics: null },
      queued(2022, 12, "facebook"),
      // Instagram limits Saella's calls (EC-SOC-09): it goes on the next try.
      queued(2023, 21, "instagram", { issue: "rate_limited" }),
    ],
  },
  // ── Scheduled, this week
  {
    id: 107,
    collectionId: 1,
    title: "Afternoon tea set",
    createdBy: MINH,
    createdAt: "2026-10-26T07:00:00Z",
    scheduledAt: localIso("2026-10-27", "15:00"),
    body: "3 PM and the tea set is warm from the shelf. Four cups, one pot, all in oat glaze.",
    media: [PHOTO(10)],
    targets: [queued(1071, 12, "facebook")],
  },
  {
    id: 102,
    collectionId: 1,
    title: "Moss glaze close-up",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T07:20:00Z",
    scheduledAt: localIso("2026-10-28", "09:00"),
    body: "Moss, up close. Every bowl takes its own green where the glaze pools. Which one would you pick? #handmade #ceramics",
    media: [PHOTO(4)],
    targets: [
      queued(1021, 11, "facebook"),
      queued(1022, 21, "instagram"),
      queued(1023, 41, "linkedin"),
    ],
  },
  {
    id: 115,
    collectionId: 2,
    title: "Wholesale samples",
    createdBy: MINH,
    createdAt: "2026-10-27T01:40:00Z",
    scheduledAt: localIso("2026-10-28", "14:00"),
    body: "Running a café or hotel kitchen? Ask for a sample box: one cup, one plate and one bowl in each glaze, sent free to your door.",
    media: [PHOTO(11)],
    // LinkedIn's provider is down: that page waits, the post stays Scheduled (EC-SOC-11).
    targets: [queued(1151, 11, "facebook"), queued(1152, 41, "linkedin", { issue: "provider_down" })],
  },
  {
    id: 108,
    collectionId: 2,
    title: "Become a café partner",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T08:00:00Z",
    scheduledAt: localIso("2026-10-28", "19:00"),
    body: "Pour into cups made two streets away. Café partners get volume pricing, custom glazes and a 3-week lead time.",
    media: [PHOTO(12)],
    targets: [queued(1081, 11, "facebook"), queued(1082, 21, "instagram")],
  },
  {
    id: 109,
    collectionId: 1,
    title: "Behind the kiln",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T08:10:00Z",
    scheduledAt: localIso("2026-10-29", "09:00"),
    body: "1,240 °C for eleven hours. This is where rust turns into rust.",
    media: [PHOTO(13)],
    targets: [queued(1091, 21, "instagram"), queued(1092, 11, "facebook")],
  },
  {
    id: 110,
    collectionId: 1,
    title: "Glazing in 30 seconds",
    createdBy: MINH,
    createdAt: "2026-10-26T08:20:00Z",
    scheduledAt: localIso("2026-10-29", "18:00"),
    body: "Dip, wait, lift. Glazing a moss bowl in 30 seconds #ceramics #handmade #pottery",
    media: [VIDEO(2)],
    targets: [queued(1101, 51, "tiktok")],
  },
  {
    id: 111,
    collectionId: 1,
    title: "Saturday wheel workshop",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T08:30:00Z",
    scheduledAt: localIso("2026-10-30", "09:00"),
    body: "Two seats left for Saturday's wheel workshop. Clay, glaze and tea included. Book at northwind-ceramics.com/workshop",
    media: [PHOTO(14)],
    targets: [queued(1111, 11, "facebook"), queued(1112, 12, "facebook"), queued(1113, 21, "instagram")],
  },
  {
    id: 112,
    collectionId: 3,
    title: "Halloween mugs",
    createdBy: MINH,
    createdAt: "2026-10-26T08:40:00Z",
    scheduledAt: localIso("2026-10-31", "10:00"),
    body: "A little spooky, a lot handmade: our pumpkin-glaze mugs are out for Halloween only. 🎃",
    media: [PHOTO(15)],
    targets: [queued(1121, 11, "facebook"), queued(1122, 21, "instagram"), queued(1123, 12, "facebook")],
  },
  {
    id: 113,
    collectionId: 3,
    title: "Hello November",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T08:50:00Z",
    scheduledAt: localIso("2026-11-01", "09:00"),
    body: "New month, new gift sets. A first look at what's coming for the holidays.",
    media: [PHOTO(16)],
    targets: [queued(1131, 11, "facebook")],
  },
  // ── Drafts
  {
    id: 120,
    collectionId: 3,
    title: "Gift set teaser",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T10:00:00Z",
    editedAt: "2026-10-26T14:00:00Z",
    scheduledAt: null,
    body: "Three mugs, one tray, wrapped by hand. Our holiday gift sets land next week.",
    media: [PHOTO(17)],
    targets: [draft(1201, 11, "facebook"), draft(1202, 21, "instagram")],
  },
  {
    // A draft for today, half written (designer 2026-12-08: a Draft tag on the first page of Posts).
    id: 124,
    collectionId: 1,
    title: "Kiln day behind the scenes",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-27T01:30:00Z",
    editedAt: "2026-10-27T02:10:00Z",
    scheduledAt: localIso("2026-10-27", "16:30"),
    body: "A peek inside the kiln on firing day. Photos coming…",
    media: [PHOTO(5)],
    targets: [draft(1241, 11, "facebook"), draft(1242, 21, "instagram"), draft(1243, 31, "threads")],
  },
  {
    // A draft with a time: it goes nowhere until someone schedules it.
    id: 121,
    collectionId: 2,
    title: "Partner pricing FAQ",
    createdBy: CURRENT_USER,
    createdAt: "2026-10-26T06:00:00Z",
    editedAt: "2026-10-26T09:00:00Z",
    scheduledAt: localIso("2026-10-29", "09:00"),
    body: "Questions we hear from cafés every week: how many pieces, how long, which glazes. Short answers inside.",
    media: [],
    targets: [draft(1211, 41, "linkedin")],
  },
  {
    id: 122,
    collectionId: 1,
    title: null,
    createdBy: MINH,
    createdAt: "2026-10-27T02:20:00Z",
    editedAt: "2026-10-27T02:45:00Z",
    scheduledAt: null,
    body: "How to care for handmade glaze: warm water, soft sponge, and never straight from the freezer to the oven.",
    media: [],
    targets: [draft(1221, 11, "facebook"), draft(1222, 42, "linkedin")],
  },
];

/** Preview `/social?state=many` (designer 2026-12-08): 96 more drafts, 100 with the seed's 4, to see Status › Drafts
 *  at scale. Fixed, not random: about 1 in 5 has a time in the next five weeks, each in the collection
 *  that fits its topic, media mixed. Never part of the default data. */
const MANY_SUBJECTS = ["Moss bowl", "Rust mug", "Oat glaze plate", "Tea set", "Gift tray", "Café cup", "Kiln opening", "Wheel workshop", "Salt cellar", "Bud vase", "Espresso cup", "Serving platter"];
const MANY_ANGLES = ["close-up", "how it's made", "care tips", "customer photo", "weekend offer", "new colour", "behind the scenes", "gift idea"];
const MANY_LINES = [
  "Made by hand in our studio, one at a time.",
  "Back in stock this week, in all four glazes.",
  "Tell us which one you'd pick.",
  "Free shipping on orders over 500,000 ₫.",
  "Ready for your table, your café or a gift.",
];
const MANY_TIMES = ["09:00", "12:30", "18:00", "20:00"];
const MANY_PAGES: [number, SocialNetwork][] = [
  [11, "facebook"],
  [21, "instagram"],
  [31, "threads"],
  [41, "linkedin"],
  [12, "facebook"],
  [51, "tiktok"],
];
export const manyDrafts: SocialPost[] = Array.from({ length: 96 }, (_, i) => {
  const id = 5000 + i;
  const title = `${MANY_SUBJECTS[i % 12]} ${MANY_ANGLES[Math.floor(i / 12)]}`;
  const day = new Date(Date.UTC(2026, 9, 28 + ((i * 3) % 35))).toISOString().slice(0, 10);
  const pick = i % 6;
  const media =
    pick === 1 || pick === 5 ? [PHOTO(i)] : pick === 2 ? [PHOTO(i), PHOTO(i + 1)] : pick === 3 ? [VIDEO(i)] : pick === 4 ? [PHOTO(i), VIDEO(i)] : [];
  const pages = [MANY_PAGES[i % 6], MANY_PAGES[(i + 1) % 6]].slice(0, 1 + (i % 2));
  return {
    id,
    // By topic: gifts in Holiday gift sets, café cups in Café partner program, the rest in the autumn range.
    collectionId: /gift/i.test(title) ? 3 : /café|espresso/i.test(title) ? 2 : 1,
    // Every ninth left untitled: its name comes from its first words, as a draft written in a hurry.
    title: i % 9 === 4 ? null : title,
    createdBy: i % 3 ? CURRENT_USER : MINH,
    createdAt: new Date(Date.parse(NOW) - (40 + i * 11) * 3_600_000).toISOString(),
    // Spread over the last few weeks, a few hours apart, not in id order.
    editedAt: new Date(Date.parse(NOW) - (1 + ((i * 37) % 96) * 5) * 3_600_000).toISOString(),
    scheduledAt: i % 5 === 2 ? localIso(day, MANY_TIMES[i % 4]) : null,
    body: i % 9 === 4 ? `${MANY_LINES[i % 5]} ${title}.` : `${title}. ${MANY_LINES[i % 5]}`,
    media,
    targets: pages.map(([accountId, network], k) => draft(50_000 + i * 10 + k, accountId, network)),
  };
});

/** Preview `/social?state=many` (designer 2026-12-09): 60 scheduled posts over the next 30 days, so List has more than
 *  one load and its scroll loader shows. Same subjects and pages as the drafts above. */
export const manyScheduled: SocialPost[] = Array.from({ length: 60 }, (_, i) => {
  const id = 6000 + i;
  const title = `${MANY_SUBJECTS[(i + 5) % 12]} ${MANY_ANGLES[Math.floor(i / 12) % MANY_ANGLES.length]}`;
  const day = new Date(Date.UTC(2026, 9, 28 + (i % 29))).toISOString().slice(0, 10);
  const pages = [MANY_PAGES[i % 6], MANY_PAGES[(i + 2) % 6]].slice(0, 1 + (i % 2));
  return {
    id,
    collectionId: /gift/i.test(title) ? 3 : /café|espresso/i.test(title) ? 2 : 1,
    title,
    createdBy: i % 3 ? CURRENT_USER : MINH,
    createdAt: new Date(Date.parse(NOW) - (20 + i * 7) * 3_600_000).toISOString(),
    scheduledAt: localIso(day, MANY_TIMES[(i + 1) % 4]),
    body: `${title}. ${MANY_LINES[(i + 2) % 5]}`,
    media: i % 3 ? [PHOTO(i + 3)] : [],
    targets: pages.map(([accountId, network], k) => queued(60_000 + i * 10 + k, accountId, network)),
  };
});

/** A comment or message on one of the workspace's pages (PRD-12 inbox: kind, account, author, text, received_at;
 *  live social_inbox_items status open | replied | archived). `fresh`: new since the agent last looked, the set the
 *  agent's inbox task reads. `asks`: it asks something, so Saella drafts a reply; `spam`: never answered. */
export type InboxItem = {
  id: string;
  kind: "Comment" | "Message";
  network: SocialNetwork;
  accountId: number;
  /** The page as people see it: its name, or @handle on Instagram. */
  page: string;
  who: string;
  /** Relative time as of the mock clock. */
  ago: string;
  at: string;
  text: string;
  /** The post a comment sits under. */
  postId?: number;
  asks: boolean;
  spam?: boolean;
  draft?: string;
  short?: string;
  fresh?: boolean;
  status: "open" | "replied" | "done";
  /** Hidden on the network (Facebook / Instagram comments, Threads replies; PRD-12 AC-SOC-I-11). */
  hidden?: boolean;
  /** A comment: a post that mentions the account rather than a comment under its post (Type "Mentions", AC-SOC-I-08). */
  mention?: boolean;
  /** A comment under a post made outside Saella, straight on the network (AC-SOC-I-09): "Posted on {network}". */
  outside?: boolean;
  /** A comment under a post Saella hasn't read yet (EC-SOC-18). */
  notLoaded?: boolean;
  /** Meta left out who wrote it (EC-SOC-19): shown as "Someone", and no tag can be offered. */
  noAuthorId?: boolean;
  /** A comment that already got its one private message (AC-SOC-I-13, EC-SOC-22). */
  privateSent?: boolean;
  /** A direct message opened by a private reply to this comment id: locked until the person answers (EC-SOC-21). */
  fromComment?: string;
  assignee?: string | null;
  /** Every reply sent from Saella, oldest first: the conversation keeps all of them (designer 2026-12-04). */
  /** `seenAt`: when the customer read it — direct messages only (Messenger/Instagram send read receipts; comments
   *  have none). */
  replies?: { text: string; by: string; at: string; seenAt?: string }[];
};

const NOW_MS = Date.parse(NOW);
const minutesAgo = (m: number) => new Date(NOW_MS - m * 60_000).toISOString();
const WINDOW_MS = 86_400_000;
const HUMAN_MS = 7 * WINDOW_MS;

/** A direct message can be answered from Saella only within 24 hours of the customer's last message (PRD-12
 *  BR-RULE-SOC-09/20). Counted from the customer's message only: our replies, Mark done or Reopen never reopen it. */
export const replyWindowClosed = (m: Pick<InboxItem, "kind" | "at">, nowMs = NOW_MS) => m.kind === "Message" && nowMs - Date.parse(m.at) > WINDOW_MS;
/** Where a direct message stands (PRD-12 AC-SOC-I-05/14, BR-RULE-SOC-09/20): "open" within 24 hours of the customer's
 *  last message; "human" up to 7 days, a reply written by a person (Meta's Human Agent); then "closed". A private reply
 *  waits for the person to answer first ("waiting", EC-SOC-21). Comments are always "open". */
export function replyWindow(m: Pick<InboxItem, "kind" | "at" | "fromComment" | "replies">, nowMs = NOW_MS): "open" | "human" | "closed" | "waiting" {
  if (m.kind !== "Message") return "open";
  if (m.fromComment) return "waiting";
  const age = nowMs - Date.parse(m.at);
  return age <= WINDOW_MS ? "open" : age <= HUMAN_MS ? "human" : "closed";
}
/** A private message to a comment is allowed once, within 7 days of the comment (AC-SOC-I-13); null when it can go. */
export function privateReplyRefusal(m: Pick<InboxItem, "at" | "privateSent">, nowMs = NOW_MS) {
  if (m.privateSent) return "A private message was already sent for this comment.";
  if (nowMs - Date.parse(m.at) > HUMAN_MS) return "This comment is more than 7 days old, so a private message can no longer be sent.";
  return null;
}
/** Waits for an answer from the team: open and not spam. The one definition behind the sidebar badge, the Unanswered
 *  and Mine tabs (PATTERNS.md 9.7: one number, one source). A message past its window still counts: it is answered in
 *  the network's app, then marked done. */
export const needsReply = (m: Pick<InboxItem, "status" | "spam">) => m.status === "open" && !m.spam;
/** The comment thread an item sits in (Inbox › Comments): one post on one page, or the comment alone. */
export const threadKey = (m: Pick<InboxItem, "id" | "postId" | "accountId">) => (m.postId ? `p${m.postId}-${m.accountId}` : `c${m.id}`);
/** What waits for a reply, counted the way the Inbox tabs count it: comment threads and messages. The sidebar badge is
 *  their sum, so it always matches the tabs. */
export function waitingCounts(inbox: readonly InboxItem[]) {
  const open = inbox.filter(needsReply);
  const comments = new Set(open.filter((m) => m.kind === "Comment").map(threadKey)).size;
  const messages = open.filter((m) => m.kind === "Message").length;
  return { comments, messages, total: comments + messages };
}
/** Comments Saella can hide or delete on the network (PRD-12 AC-SOC-I-11): Facebook and Instagram hide and delete;
 *  Threads hides replies only, no delete; messages and other networks neither. A mention is someone else's post: Meta
 *  only lets Saella read it and reply (Instagram and Threads mentions), never hide or delete it (designer 2026-12-09). */
export const moderation = (m: Pick<InboxItem, "kind" | "network" | "mention">) =>
  m.kind !== "Comment" || m.mention
    ? null
    : m.network === "facebook" || m.network === "instagram"
      ? { hide: true, del: true }
      : m.network === "threads"
        ? { hide: true, del: false }
        : null;

export const socialInbox: InboxItem[] = [
  { id: "i1", kind: "Comment", network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Mai Pham", ago: "2 min ago", at: minutesAgo(2), postId: 105, text: "Do the mugs come in a set of 4? Looking for a gift.", asks: true, draft: "Hi Mai, yes: the mugs come as a set of 4 in a gift box. You can order them from our shop page, and we wrap for free.", fresh: true, status: "open" },
  { id: "i2", kind: "Message", network: "instagram", accountId: 21, page: "@northwindceramics", who: "an.cafe.studio", ago: "5 min ago", at: minutesAgo(5), text: "Hi! We run a small café. Do you do wholesale prices for 50+ cups?", asks: true, draft: "Hi! Yes, we have trade prices from 50 pieces. Could you share your email? We'll send the price list today.", fresh: true, status: "open", assignee: MINH },
  { id: "i3", kind: "Comment", network: "linkedin", accountId: 41, page: "Northwind Ceramics", who: "Daniel Ho", ago: "12 min ago", at: minutesAgo(12), postId: 101, text: "Are these dishwasher safe? Asking for a hotel restaurant.", asks: true, draft: "Thanks Daniel. Yes, every piece is dishwasher and microwave safe. Happy to send samples for your restaurant.", fresh: true, status: "open" },
  { id: "i4", kind: "Comment", network: "facebook", accountId: 12, page: "Northwind Studio Café", who: "Thu Nguyen", ago: "18 min ago", at: minutesAgo(18), postId: 103, text: "Love the glaze colour! Will you have it in the shop this weekend?", asks: true, draft: "Thank you, Thu! Yes, the new glaze will be in the studio shop from Saturday morning.", fresh: true, status: "open" },
  { id: "i5", kind: "Comment", network: "instagram", accountId: 21, page: "@northwindceramics", who: "lan.home.saigon", ago: "25 min ago", at: minutesAgo(25), postId: 101, text: "How long does shipping to Hanoi take?", asks: true, draft: "Hi Lan! Orders to Hanoi arrive in 2 to 3 days, and shipping is free over 500,000 VND.", short: "Hi Lan! 2 to 3 days to Hanoi.", fresh: true, status: "open" },
  { id: "i6", kind: "Comment", network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Quang Le", ago: "40 min ago", at: minutesAgo(40), postId: 101, text: "Is the 15% code good for the bowls too?", asks: true, draft: "Hi Quang, yes: AUTUMN15 takes 15% off your whole first order, bowls included, until Nov 30.", short: "Hi Quang, yes, bowls included.", fresh: true, status: "open" },
  { id: "i7", kind: "Comment", network: "facebook", accountId: 12, page: "Northwind Studio Café", who: "Hana Vu", ago: "1 h ago", at: minutesAgo(62), postId: 103, text: "Can I book the Saturday workshop for two?", asks: true, draft: "Hi Hana, yes! Book two seats at northwind.vn/workshop, and we'll have your wheels ready.", short: "Hi Hana, yes: northwind.vn/workshop.", fresh: true, status: "open" },
  { id: "i8", kind: "Message", network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Paolo Reyes", ago: "2 h ago", at: minutesAgo(125), text: "Do you ship to the Philippines?", asks: true, draft: "Hi Paolo, yes, we ship to the Philippines in about a week. Share your city and we'll send the shipping cost.", short: "Hi Paolo, yes, in about a week.", fresh: true, status: "open", assignee: CURRENT_USER },
  // A direct message past the network's 24-hour reply window (PRD-12 BR-RULE-SOC-09, AC-SOC-I-05).
  { id: "i9", kind: "Message", network: "instagram", accountId: 21, page: "@northwindceramics", who: "minh.interiors", ago: "Yesterday", at: minutesAgo(27 * 60), text: "Could you quote 200 plates for a restaurant opening?", asks: true, draft: "Hi Minh, thanks for asking. We'll send a quote for 200 plates by tomorrow.", fresh: true, status: "open" },
  { id: "i10", kind: "Comment", network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Thao Dang", ago: "3 h ago", at: minutesAgo(180), postId: 101, text: "So pretty!", asks: false, fresh: true, status: "open" },
  { id: "i11", kind: "Comment", network: "instagram", accountId: 21, page: "@northwindceramics", who: "duc.makes", ago: "3 h ago", at: minutesAgo(190), postId: 104, text: "Love this glaze.", asks: false, fresh: true, status: "open" },
  { id: "i12", kind: "Comment", network: "linkedin", accountId: 41, page: "Northwind Ceramics", who: "Siti Rahman", ago: "4 h ago", at: minutesAgo(240), postId: 101, text: "Great work, team.", asks: false, fresh: true, status: "open" },
  { id: "i13", kind: "Comment", network: "facebook", accountId: 12, page: "Northwind Studio Café", who: "Arif Tan", ago: "5 h ago", at: minutesAgo(300), postId: 103, text: "Best latte cups in town.", asks: false, fresh: true, status: "open" },
  { id: "i14", kind: "Comment", network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Win Big Now", ago: "5 h ago", at: minutesAgo(310), postId: 101, text: "Earn $500 a day from home, DM me!!!", asks: false, spam: true, fresh: true, status: "open" },
  { id: "i15", kind: "Comment", network: "instagram", accountId: 21, page: "@northwindceramics", who: "followers.boost.24", ago: "6 h ago", at: minutesAgo(360), postId: 104, text: "Get 10k followers today, link in bio", asks: false, spam: true, fresh: true, status: "open" },
  // Older, already handled: the Inbox shows them under the open ones.
  { id: "i16", kind: "Comment", network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Grace Lim", ago: "Yesterday", at: minutesAgo(20 * 60), postId: 101, text: "What's the lead time for 60 mugs?", asks: true, status: "replied", privateSent: true, replies: [{ text: "Hi Grace, about 3 weeks for 60 mugs. We'll message you the details.", by: MINH, at: minutesAgo(19 * 60) }] },
  { id: "i17", outside: true, kind: "Comment", network: "linkedin", accountId: 43, page: "Northwind Careers", who: "Rahul Mehta", ago: "Yesterday", at: minutesAgo(22 * 60), text: "Are you hiring glaze technicians this year?", asks: true, draft: "Hi Rahul, not right now, but we post every opening on this page first. Thanks for asking!", status: "open", assignee: CURRENT_USER },
  { id: "i18", outside: true, kind: "Comment", network: "instagram", accountId: 21, page: "@northwindceramics", who: "kiln.and.co", ago: "2 d ago", at: minutesAgo(48 * 60), text: "Love the oat plates. Do you do custom logos?", asks: true, status: "done" },
  // A direct message past the 7-day Human Agent window: locked (AC-SOC-I-14).
  { id: "i19", kind: "Message", network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Lena Hoang", ago: "9 d ago", at: minutesAgo(9 * 24 * 60), text: "Do you still make the speckled bowls?", asks: true, status: "open" },
  // An Instagram mention: a post by someone else that tags the account (Type "Mentions", Meta: Instagram mentions).
  { id: "i20", kind: "Comment", mention: true, outside: true, network: "instagram", accountId: 21, page: "@northwindceramics", who: "saigon.brew", ago: "50 min ago", at: minutesAgo(50), text: "Our new cups from @northwindceramics just landed. Flat whites taste better already.", asks: false, status: "open" },
  // Meta left out who wrote it (EC-SOC-19): "Someone", no tag offered.
  { id: "i21", kind: "Comment", noAuthorId: true, network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Someone", ago: "35 min ago", at: minutesAgo(35), postId: 106, text: "Oat, definitely.", asks: false, status: "open" },
  // Under a post Saella hasn't read yet (EC-SOC-18).
  { id: "i22", kind: "Comment", notLoaded: true, network: "facebook", accountId: 12, page: "Northwind Studio Café", who: "Bich Ngoc", ago: "1 h ago", at: minutesAgo(70), text: "Is the café open on Monday?", asks: true, draft: "Hi Bich Ngoc, yes: we're open Monday from 8 AM to 6 PM.", status: "open" },
  { id: "i23", kind: "Message", network: "facebook", accountId: 12, page: "Northwind Studio Café", who: "Tuan Ho", ago: "3 h ago", at: minutesAgo(185), text: "Can I reserve a table for six on Saturday?", asks: true, draft: "Hi Tuan, yes! A table for six is yours on Saturday. What time suits you?", status: "open" },
  // An old comment on a Facebook post made outside Saella: past 7 days, so no private message (EC-SOC-22).
  { id: "i24", kind: "Comment", outside: true, network: "facebook", accountId: 11, page: "Northwind Ceramics", who: "Khoa Bui", ago: "9 d ago", at: minutesAgo(9 * 24 * 60), text: "Do you ship to Da Nang?", asks: true, status: "replied", replies: [{ text: "Hi Khoa, yes: 2 to 3 days to Da Nang.", by: CURRENT_USER, at: minutesAgo(9 * 24 * 60 - 30) }] },
  // Threads (Meta App Review, designer 2026-12-09): replies under our post can be answered and hidden, not deleted.
  { id: "i25", kind: "Comment", network: "threads", accountId: 31, page: "@northwindceramics", who: "mira.cooks", ago: "15 min ago", at: minutesAgo(15), postId: 101, text: "Is the moss glaze safe for hot soup?", asks: true, draft: "Hi Mira! Yes, every glaze is food-safe, hot soup included.", fresh: true, status: "open" },
  { id: "i26", kind: "Comment", network: "threads", accountId: 31, page: "@northwindceramics", who: "tuan.draws", ago: "2 h ago", at: minutesAgo(130), postId: 101, text: "These colours are so calm.", asks: false, fresh: true, status: "open" },
  // A Threads mention: someone else's post, so it can only be answered (Meta: mentions are read and replied to).
  { id: "i27", kind: "Comment", mention: true, outside: true, network: "threads", accountId: 31, page: "@northwindceramics", who: "hanoi.tables", ago: "45 min ago", at: minutesAgo(45), text: "Set our table with @northwindceramics plates tonight. Do they ship to Hanoi?", asks: true, draft: "Thank you! Yes, we ship to Hanoi in 2 to 3 days.", fresh: true, status: "open" },
];

export const findSocialAccount = (id: number) => socialAccounts.find((a) => a.id === id);
