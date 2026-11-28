// Mock for the /agent page (agent-first, approach 1): one prompt, one scripted run that asks the area, finds companies
// and checks their emails, asks before unlocking the locked ones, asks what to write, writes the sequence and sets up
// the campaign, asks before it sends Day 1, then proposes each follow-up for its own OK. One question at a time, each
// asked when the run reaches it (Salesgear). Every in-scope prompt runs this sample task. Names are fictional, numbers
// illustrative (DESIGN.md §2).
// Backend: the run is the agent's tool calls streamed over SSE (PRD-03 AC-AG-S-01..05); the lead list, the campaign
// and the drafts are real objects in CRM and Campaigns.

import { WORKSPACE, members } from "./workspace";
import { CURRENT_USER_ID } from "./constants";

export const AGENT_USER = members.find((m) => m.id === CURRENT_USER_ID)!;
export const SENDER = `${AGENT_USER.name} · ${AGENT_USER.email}`;
export const COMPANY = WORKSPACE.company;

/** The thread's short name, set by the agent after the first turn (PATTERNS 9.4 "Đầu panel"). */
export const TASK_TITLE = "Email hotels about the new tiles";
export const CAMPAIGN_NAME = "New tile collection – central hotels";
export const SEND_WINDOW = "Weekdays 9:00 AM–5:00 PM GMT+7";
/** Where each result card opens the real object. "Open report" goes to the batch report (numbers per email, designer
 *  2026-11-26). The run's batch isn't in the batches mock, so it opens a sent sample batch (h1); backend:
 *  /batches/<the batch this run sent>/report. */
export const OPEN = {
  crm: "/companies/unlocked",
  campaigns: "/campaigns",
  report: "/batches/h1/report",
} as const;
/** NOW is Tue, Oct 27 2026 (constants.ts); the next Monday morning. */
export const SCHEDULE_AT = "Mon, Nov 2, 9:00 AM GMT+7";
/** On the Schedule button; the card's "When" and the collapsed line give the full time. */
export const SCHEDULE_SHORT = "Monday";
/**
 * When each follow-up would go out after Day 1 is sent now: 3 then 4 days later, moved to the next weekday (the send
 * window is weekdays). The agent proposes each one after Day 1's results are in; none goes out without its own OK.
 */
export const FOLLOW_UP_AT = {
  4: { date: "Mon, Nov 30", time: "9:00" },
  8: { date: "Fri, Dec 4", time: "9:00" },
} as const;

export type ScopeKey = "dn" | "central";
export type Scope = {
  key: ScopeKey;
  /** "Da Nang and Nha Trang" in a sentence. */
  short: string;
  list: string;
  found: number;
  email: number;
  /** Emails this workspace already unlocked: the rest cost 1 credit each to unlock at step 3 (PATTERNS 9.18). */
  unlocked: number;
};

export const SCOPES: Record<ScopeKey, Scope> = {
  dn: { key: "dn", short: "Da Nang and Nha Trang", list: "Hotels – Da Nang & Nha Trang", found: 254, email: 214, unlocked: 38 },
  central: { key: "central", short: "the central coast", list: "Hotels – central coast", found: 612, email: 520, unlocked: 61 },
};

export type SeqKey = "three" | "one";

/** Emails still to unlock in a scope: 1 credit each (run-model unlockCost). */
const toUnlock = (k: ScopeKey) => SCOPES[k].email - SCOPES[k].unlocked;

/** The questions with fixed options, each asked when the run gets to it (Salesgear): the area before the search, what
 *  to write once the emails are unlocked. The unlock question is built from the run's numbers (gate-card.tsx).
 *  `why`: the recommended option's reason in the agent's words, from facts the card doesn't already show. */
export const QUESTIONS = {
  scope: {
    title: "Which area?",
    options: [
      {
        value: "dn",
        title: "Da Nang and Nha Trang",
        detail: "About 254 hotels · 214 with email",
        recommended: true,
        // The Quy Nhon offer after the first send is the "add more later".
        why: `${toUnlock("dn")} emails to unlock instead of ${toUnlock("central")}, and you can add areas after the first send.`,
      },
      { value: "central", title: "The whole central coast", detail: "About 612 hotels · Hue to Phan Thiet", recommended: false },
    ],
  },
  seq: {
    title: "What should I write?",
    options: [
      {
        value: "three",
        title: "Write a 3-email sequence",
        detail: "Day 1 · Day 4 if not opened · Day 8 if opened but not clicked",
        recommended: true,
        why: "Each follow-up waits for your OK, so nothing extra goes out on its own.",
      },
      { value: "one", title: "Just one email", detail: "No follow-ups", recommended: false },
    ],
  },
} as const;

/** One company the registry search returns. `email`: free = already unlocked, lock = costs 1 credit, none = no email.
 *  `registry`: the name as the registry holds it, when it would read oddly as {{company}} in an email (legal form, all
 *  caps): the agent proposes `name` instead, for the user's OK (diff-table.tsx). */
export type LeadRow = { name: string; city: string; email: "free" | "lock" | "none"; registry?: string };

export const LEAD_ROWS: LeadRow[] = [
  { name: "Song Han Riverside Hotel", city: "Da Nang", email: "free" },
  { name: "Hai Van Bay Resort", city: "Da Nang", email: "lock" },
  { name: "My Khe Sunrise Hotel", city: "Da Nang", email: "lock" },
  { name: "Bach Dang Riverside Inn", city: "Da Nang", email: "none" },
  { name: "Coral Garden Hotel", city: "Nha Trang", email: "free", registry: "CORAL GARDEN HOTEL" },
  { name: "Tran Phu Ocean View Hotel", city: "Nha Trang", email: "lock", registry: "Công ty TNHH Khách sạn Trần Phú Ocean View" },
  { name: "Nha Trang Lotus Hotel", city: "Nha Trang", email: "lock", registry: "NHA TRANG LOTUS HOTEL JSC" },
  { name: "Thien An Homestay", city: "Da Nang", email: "none" },
  { name: "Hon Chong Boutique Hotel", city: "Nha Trang", email: "lock" },
  { name: "Son Tra Green Resort", city: "Da Nang", email: "lock", registry: "Son Tra Green Resort Co., Ltd." },
  { name: "Ocean Pearl Hotel", city: "Nha Trang", email: "lock" },
  { name: "Marble Mountain Lodge", city: "Da Nang", email: "none" },
  { name: "Cam Ranh Pearl Hotel", city: "Nha Trang", email: "free", registry: "cam ranh pearl hotel" },
  { name: "Vinh Hoa Garden Hotel", city: "Nha Trang", email: "lock" },
];
export const WITH_EMAIL = LEAD_ROWS.filter((r) => r.email !== "none");

const slug = (n: string) => n.toLowerCase().replace(/[^a-z]/g, "").slice(0, 14);
export const leadEmail = (r: { name: string }) => `sales@${slug(r.name)}.vn`;
/** Masked until unlocked (PATTERNS 9.13 "Che thông tin"). */
export const maskedEmail = (r: { name: string }) => `${slug(r.name)[0]}•••@${slug(r.name).slice(0, 6)}….vn`;

/** A row of the full list in the side panel: every hotel with an email, `free` = already unlocked. */
export type ListRow = { id: string; name: string; city: string; email: "free" | "lock"; registry?: string };

const PLACES = ["Song Han", "Hai Van", "My Khe", "Son Tra", "Non Nuoc", "Bach Dang", "Han River", "Ngu Hanh", "Tran Phu", "Hon Chong", "Vinh Hoa", "Cam Ranh", "Bai Dai", "Hon Tre", "Xom Bong", "Phuoc Long", "An Thuong", "Lang Co", "Bai Bac", "Duong Dong"];
const KINDS = ["Hotel", "Resort", "Boutique Hotel", "Inn", "Riverside Hotel", "Beach Hotel", "Garden Hotel", "Suites", "Ocean Hotel", "Residence", "Lodge", "Grand Hotel", "Bay Hotel", "Central Hotel"];
const CENTRAL = ["Hue", "Hoi An", "Da Nang", "Quy Nhon", "Nha Trang", "Phan Thiet"];

/**
 * Every hotel with an email in the scope, for the list panel: the ones shown in the thread first, then made-up names,
 * with exactly `unlocked` already unlocked. Deterministic, so pages and search stay stable.
 */
export function listRows(sc: Scope): ListRow[] {
  const head = WITH_EMAIL.map((r, i) => ({ id: `h${i}`, name: r.name, city: r.city, email: r.email as "free" | "lock", registry: r.registry }));
  const taken = new Set(head.map((r) => r.name));
  const rest = sc.email - head.length;
  let free = sc.unlocked - head.filter((r) => r.email === "free").length;
  const out: ListRow[] = [...head];
  for (let i = 0; out.length < sc.email; i++) {
    const base = `${PLACES[i % PLACES.length]} ${KINDS[Math.floor(i / PLACES.length) % KINDS.length]}`;
    const name = i < PLACES.length * KINDS.length ? base : `${base} ${Math.floor(i / (PLACES.length * KINDS.length)) + 1}`;
    if (taken.has(name)) continue;
    const k = out.length - head.length;
    // Spread the already-unlocked ones evenly through the list.
    const isFree = free > 0 && Math.floor(((k + 1) * (sc.unlocked - 3)) / rest) > Math.floor((k * (sc.unlocked - 3)) / rest);
    if (isFree) free--;
    const city = sc.key === "dn" ? (i % 2 ? "Nha Trang" : "Da Nang") : CENTRAL[i % CENTRAL.length];
    out.push({ id: `g${i}`, name, city, email: isFree ? "free" : "lock" });
  }
  return out;
}

/** `who`: which recipients get this email (follow-ups go by opens and clicks, boss feedback 2026-11-26); `wait`: days
 *  after the previous email. */
export type EmailDraft = { day: string; when: string; who: string; wait?: number; subject: string; body: string };

/**
 * The sequence written for one hotel, after the edits the user asked for (shorter, no price line). Follow-ups go by
 * what the hotel did with Day 1: Day 4 only to those who didn't open it (so it has its own subject, not "Re:"), Day 8
 * only to those who opened but didn't click (they read it, so it asks for one small next step).
 */
export function emailsFor(company: string, opts: { short: boolean; noPrice: boolean; count: 1 | 3 }): EmailDraft[] {
  const sign = AGENT_USER.name.split(" ")[0];
  const price = opts.noPrice ? "" : "Prices start at 280,000 VND per m², and samples are free for hotels.\n\n";
  const d4 = { day: "Day 4", when: "Only to those who didn't open Day 1", who: "Didn't open Day 1", wait: 3 };
  const d8 = { day: "Day 8", when: "Only to those who opened but didn't click", who: "Opened, didn't click", wait: 4 };
  const all: EmailDraft[] = opts.short
    ? [
        { day: "Day 1", when: "", who: "Every hotel", subject: `New wall tiles for ${company}`, body: `Hello,\n\n${COMPANY} has a new glazed wall tile made for humid coastal buildings. It doesn't stain or fade.\n\n${price}Can I send ${company} a sample box this week?\n\n${AGENT_USER.name}, ${COMPANY}` },
        { ...d4, subject: "Wall tiles that hold up in sea air", body: `Hello,\n\nOur new glazed wall tiles hold up in sea air and are easy to clean. Can I send ${company} a 2-page sheet?\n\n${sign}` },
        { ...d8, subject: `A free sample box for ${company}?`, body: `Hello,\n\nYou read about our new wall tiles last week. Want a free sample box to see them in your rooms?\n\n${sign}` },
      ]
    : [
        { day: "Day 1", when: "", who: "Every hotel", subject: `New wall tiles for ${company}'s next renovation`, body: `Hello,\n\n${COMPANY} has launched a new range of glazed wall tiles made for humid coastal buildings: they don't stain, fade or grow mould, and they're easy to clean between guests.\n\n${price}Could I send ${company} a sample box this week? Reply with an address and it goes out tomorrow.\n\n${AGENT_USER.name}\n${COMPANY}` },
        { ...d4, subject: "Wall tiles that hold up in sea air", body: `Hello,\n\n${COMPANY} makes glazed wall tiles for coastal hotels: they don't stain, fade or grow mould. A 2-page sheet covers how the glaze holds up in sea air and how fast we deliver.\n\nShall I send it to ${company}?\n\n${sign}` },
        { ...d8, subject: `A free sample box for ${company}?`, body: `Hello,\n\nYou had a look at our new wall tiles last week. The easiest next step is to see them in person: I can send a free sample box of the white gloss and the stone finish.\n\nShould I send one to ${company}? Just reply with the address.\n\n${AGENT_USER.name}` },
      ];
  return all.slice(0, opts.count);
}

/** The one reply in the first hour, and the answer the agent drafts for it. */
export const FIRST_REPLY = {
  company: "Hai Van Bay Resort",
  from: "Thu Nguyen, Purchasing",
  after: "14 min after Day 1",
  text: "Hi Linh, we're renovating 40 rooms in March. Could you send samples of the white gloss and a price list?",
  draft: `Hello Thu,\n\nThanks for the quick reply. I'll send the white gloss samples and our 2026 price list tomorrow. Which address should they go to, and who should I mark them for?\n\n${AGENT_USER.name}\n${COMPANY}`,
};

/** Adding Quy Nhon after the first send (a suggestion at the end of the run). */
export const QUY_NHON = { found: 46, email: 39, credits: 33 };

// ---------- non-happy paths (demo) ----------

/**
 * The run's non-happy paths, for demos (PATTERNS 9.19, AI UX "Eight States"). Pick one with `?demo=` on /agent before
 * typing the job (read when the job starts, so it can be switched between runs without a reload):
 *   ?demo=partial  Day 1 ends "Sent to 198 of 214 · 16 bounced": retry the 12 temporary bounces only.
 *   ?demo=mailbox  The sender mailbox disconnects halfway through the Day 1 send: the run pauses, Reconnect resumes it.
 *   ?demo=limit    The domain's daily send limit: warned on the send card, 120 go today, the rest queue for tomorrow.
 * Short of credits: `?credits=100` (not enough for the unlock) or `?credits=180` (enough for the unlock, not for the
 * send after it: the unlock question warns before the wall).
 */
export type Demo = "partial" | "mailbox" | "limit";
export const DEMOS: Demo[] = ["partial", "mailbox", "limit"];

/** Day 1's bounces in the partial demo: soft ones (full inbox, busy server) can be retried; hard ones (the address
 *  doesn't exist) are suppressed and never emailed again (PRD-02 BR-RULE-EC-15). */
export const BOUNCES = { total: 16, temporary: 12, gone: 4 };

/**
 * The daily send limit in the limit demo: the sender's domain cap (warm-up rung, DOMAIN_DAILY_CAP) with most of it used
 * by today's schedules. Rows past it wait for the next day, never fail (PRD-02 BR-RULE-EC-07); the live app's worker
 * defers them to the next UTC midnight (Repo automation-run.ts), which is 7:00 AM in the workspace's GMT+7.
 */
export const SEND_LIMIT = { domain: "northwind-ceramics.com", cap: 1000, usedToday: 880, resets: "tomorrow, 7:00 AM GMT+7" };

// ---------- start screen ----------

/** The lines under the start composer: what the workspace data suggests, each filling the composer with its prompt.
 *  The first runs the sample task. Not the Recents column's tasks again. */
export const SUGGESTIONS: { icon: "mail" | "reply" | "search"; label: string; prompt: string }[] = [
  {
    icon: "mail",
    label: "Email 254 new hotels in Da Nang and Nha Trang",
    prompt: "Find hotels in Da Nang and Nha Trang that could buy wall tiles, email them about our new collection, and follow up if they don't open",
  },
  {
    icon: "reply",
    label: "Follow up with 18 people who opened “Summer tiles” twice",
    prompt: "Draft a short follow-up to the 18 people who opened “Summer tiles” twice but didn't reply",
  },
  {
    icon: "search",
    label: "Find companies like my 10 best customers",
    prompt: "Find companies like my 10 best customers",
  },
];

export type PastTask = { id: string; title: string; when: string; needsYou?: boolean };

/**
 * Earlier chats in the left column, under the campaign they belong to (boss feedback 2026-11-26: history by campaign,
 * not one list), newest campaign first; `campaign: null` is the "Other" group for chats with no campaign yet.
 * `needsYou` puts a dot on it.
 */
// daysAgo: last activity; the column orders campaigns by it and keeps ones idle 30+ days behind "Show all".
export const PAST_TASKS: { campaign: string | null; daysAgo: number; tasks: PastTask[] }[] = [
  { campaign: "Resort renovations", daysAgo: 1, tasks: [{ id: "r1", title: "Reply to 3 interested resorts", when: "Mon", needsYou: true }] },
  {
    campaign: "Summer tiles",
    daysAgo: 6,
    tasks: [
      { id: "r4", title: "Follow-up to openers", when: "Oct 21" },
      { id: "r3", title: "Summer tiles results", when: "Oct 19" },
    ],
  },
  { campaign: "Spring price list", daysAgo: 2, tasks: [{ id: "c1", title: "Send the 2027 price list", when: "Sun" }] },
  {
    campaign: "Coastal resorts – Phu Quoc",
    daysAgo: 3,
    tasks: [
      { id: "c2", title: "Find resorts in Phu Quoc", when: "Sat" },
      { id: "c3", title: "Draft the intro email", when: "Sat" },
    ],
  },
  { campaign: "Hanoi boutique hotels", daysAgo: 4, tasks: [{ id: "c4", title: "Approve the second batch", when: "Fri", needsYou: true }] },
  { campaign: "Architects – Singapore", daysAgo: 8, tasks: [{ id: "c5", title: "Email 40 architecture firms", when: "Oct 19" }] },
  { campaign: "Showroom opening – HCMC", daysAgo: 9, tasks: [{ id: "c6", title: "Invite contractors to the opening", when: "Oct 18" }] },
  { campaign: "Kitchen tiles promo", daysAgo: 12, tasks: [{ id: "c7", title: "Results after one week", when: "Oct 15" }] },
  {
    campaign: "Interior designers – Da Nang",
    daysAgo: 14,
    tasks: [
      { id: "c8", title: "Find interior design studios", when: "Oct 13" },
      { id: "c9", title: "Follow up with openers", when: "Oct 16" },
    ],
  },
  { campaign: "Hospital renovation leads", daysAgo: 18, tasks: [{ id: "c10", title: "Unlock 60 hospitals", when: "Oct 9" }] },
  { campaign: "Q3 newsletter", daysAgo: 25, tasks: [{ id: "c11", title: "Write the Q3 update", when: "Oct 2" }] },
  { campaign: "Villa developers – Nha Trang", daysAgo: 31, tasks: [{ id: "c12", title: "Email villa developers", when: "Sep 26" }] },
  { campaign: "Restaurant fit-outs", daysAgo: 40, tasks: [{ id: "c13", title: "Find new restaurants", when: "Sep 17" }] },
  { campaign: "Hotel chains – Vietnam", daysAgo: 46, tasks: [{ id: "c14", title: "Reach group procurement", when: "Sep 11" }] },
  { campaign: "School renovation season", daysAgo: 58, tasks: [{ id: "c15", title: "Email schools before summer", when: "Aug 30" }] },
  { campaign: "Trade fair follow-up", daysAgo: 72, tasks: [{ id: "c16", title: "Follow up with fair visitors", when: "Aug 16" }] },
  { campaign: null, daysAgo: 5, tasks: [
    { id: "r2", title: "Architects in Singapore", when: "Oct 22" },
    { id: "o2", title: "Which industries reply most?", when: "Oct 20" },
    { id: "o3", title: "Clean my contact upload", when: "Oct 14" },
    { id: "o4", title: "How many credits did I use?", when: "Oct 8" },
  ] },
];

// ---------- requests the platform can't do ----------

/** A row under the agent's "can't do that yet" line: a real page that comes closest. */
export type Alternative = { text: string; href: string };

/**
 * What the agent can't do yet (boss feedback 2026-11-26: answer with an alternative, never pretend). Matched on the
 * typed words, first rule wins; deterministic for the mock. Backend: the agent's tool list decides this.
 */
export const OUT_OF_SCOPE: { match: RegExp; what: string; alternatives: Alternative[] }[] = [
  {
    match: /\b(tiktok|instagram|facebook|linkedin|youtube|threads|pinterest|douyin|social media|social post)\b/i,
    what: "post on social networks from this chat",
    alternatives: [{ text: "Write the post in Social posts", href: "/social/compose" }],
  },
  { match: /\b(meetings?|calendar|appointments?|book a call|schedule a call|zoom|google meet)\b/i, what: "book meetings", alternatives: [] },
  {
    match: /\b(blog|article|landing page|web ?page|website copy|press release|seo)\b/i,
    what: "write blog posts or web pages",
    alternatives: [{ text: "Write it as an email template", href: "/templates" }],
  },
  { match: /\b(phone call|call them|cold call|sms|text message|whatsapp|zalo)\b/i, what: "call or text people", alternatives: [] },
];

/** Always-true rows that fill up the list to at least two. */
export const FALLBACK_ALTERNATIVES: Alternative[] = [
  { text: "Find companies to email", href: "/companies" },
  { text: "Write an email template", href: "/templates" },
];

/** The workspace's standing instructions the agent follows: Settings › Company, "Instructions for the agent" (AC-AG-I-01).
 *  The task column's "Agent instructions" row opens it, like Apollo's "Context center". */
export const AGENT_INSTRUCTIONS_HREF = "/settings/workspace#co-instructions";

/** Tasks the agent runs on a schedule (Unify "Scheduled chats"; PRD-03 AG-SCHED-001). */
export const SCHEDULED_TASKS: { id: string; title: string; when: string }[] = [
  { id: "s1", title: "Check new hotel listings", when: "Every Friday, 9:00" },
];
