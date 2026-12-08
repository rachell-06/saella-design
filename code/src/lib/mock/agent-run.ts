// Mock for the /agent page (agent-first, approach 1; storyboard after the 2026-12-02 meeting, PATTERNS 9.19): the user
// says in one sentence what they sell and to whom; the agent searches, proposes how to sell it as one plan (who, where to
// start, the pitch, the rhythm, the cost), writes the 3 emails, shows email 1 as one recipient will get it for the one
// review before sending, sends the first batch, then reports back against the goal (replies, not hotels found) and
// offers the next batch. Names are fictional, numbers illustrative (DESIGN.md §2).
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

/** When each batch goes out (NOW is Tue, Oct 27 2026, constants.ts): the first one, then the next batch a week on. */
export const SEND_AT = ["Tue 8:30", "Mon 8:30"] as const;
/** When the outreach chat starts, for the time row at its top (a time row opens a chat and every gap of an hour or more). */
export const CHAT_START = "Tue 8:12";
export const TIME_ZONE = "GMT+7";
/** The rhythm the plan proposes: 3 emails over 8 days, each follow-up only to those who haven't replied. */
export const RHYTHM = "3 emails over 8 days, stops when they reply";
/** The second batch the agent proposes once the first is done. */
export const NEXT_BATCH = { size: 50, who: "beachfront hotels" };

export type ScopeKey = "dn" | "central";
export type Scope = {
  key: ScopeKey;
  /** "Da Nang and Nha Trang" in a sentence. */
  short: string;
  /** The area as the plan names it: "Da Nang & Nha Trang". */
  area: string;
  list: string;
  found: number;
  email: number;
  /** Emails this workspace already unlocked before the run (PATTERNS 9.18). */
  unlocked: number;
};

export const SCOPES: Record<ScopeKey, Scope> = {
  dn: { key: "dn", short: "Da Nang and Nha Trang", area: "Da Nang & Nha Trang", list: "Hotels – Da Nang & Nha Trang", found: 254, email: 214, unlocked: 38 },
  central: { key: "central", short: "the central coast", area: "the central coast", list: "Hotels – central coast", found: 612, email: 520, unlocked: 61 },
};
/** Only 4–5 star hotels ("only 4–5 star" typed at the plan): how many of the scope's hotels with an email are left. */
export const STARRED: Record<ScopeKey, number> = { dn: 86, central: 204 };

/** One company the registry search returns. `email`: free = already unlocked, lock = costs 1 credit, none = no email.
 *  `registry`: the name as the registry holds it, when it would read oddly in an email (legal form, all caps): the agent
 *  uses `name` on its own, the registry's spelling only on hover in the list (designer 2026-12-02). */
export type LeadRow = { name: string; city: string; email: "free" | "lock" | "none"; registry?: string };

export const LEAD_ROWS: LeadRow[] = [
  { name: "Song Han Riverside Hotel", city: "Da Nang", email: "free" },
  { name: "Hai Van Bay Resort", city: "Da Nang", email: "lock" },
  { name: "My Khe Sunrise Hotel", city: "Da Nang", email: "lock" },
  { name: "Bach Dang Riverside Inn", city: "Da Nang", email: "none" },
  { name: "Coral Garden Hotel", city: "Nha Trang", email: "free", registry: "CORAL GARDEN HOTEL" },
  { name: "Sala Hotel", city: "Da Nang", email: "lock" },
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

const CONTACTS = ["Mr. Tuan", "Ms. Lan", "Mr. Khoa", "Ms. Thao", "Mr. Bao", "Ms. Vy", "Mr. Duc", "Ms. Hanh", "Mr. Phuc", "Ms. Ngoc"];
/** Places in a batch whose hotel has no contact name: the agent writes "Hi team" for them (the review's warning line). */
const NO_CONTACT = new Set([7, 23, 41]);
/** Who the email is addressed to at the hotel `i`-th in its batch, or null when the registry has no contact name. */
export const contactAt = (i: number) => (NO_CONTACT.has(i) ? null : CONTACTS[i % CONTACTS.length]);
/** How many of the first `size` hotels of a batch have no contact name. */
export const noContactIn = (size: number) => [...NO_CONTACT].filter((i) => i < size).length;

/** `who`: which recipients get this email; `wait`: days after the previous email. */
export type EmailDraft = { day: string; when: string; who: string; wait?: number; subject: string; body: string };

/**
 * The 3 emails written for one hotel, after the edits the user asked for (shorter, no price line). Email 2 goes only to
 * those who didn't open email 1 (so it has its own subject, not "Re:"); email 3 to those who opened but didn't reply.
 * `product`: what the user sells, when it isn't the sample tiles (the same flow for any product, storyboard 2026-12-02);
 * `subjectB`: the subject that got more opens in the first batch; `greet`: the contact's name ("Hi team" without one).
 */
export function emailsFor(
  company: string,
  opts: { short: boolean; noPrice: boolean; product?: string; subjectB?: boolean; greet?: string | null }
): EmailDraft[] {
  const sign = AGENT_USER.name.split(" ")[0];
  const hi = `Hi ${opts.greet === undefined ? "Mr. Tuan" : (opts.greet ?? "team")},`;
  const d2 = { day: "Day 4", when: "Only to those who didn't open email 1", who: "Didn't open email 1", wait: 3 };
  const d3 = { day: "Day 8", when: "Only to those who opened but didn't reply", who: "Opened, didn't reply", wait: 4 };
  const product = opts.product && !/tile/i.test(opts.product) ? opts.product : null;
  if (product) {
    const P = product[0].toUpperCase() + product.slice(1);
    return [
      { day: "Day 1", when: "", who: "Every recipient", subject: `${P} for ${company}`, body: `${hi}\n\n${COMPANY} makes ${product}, and we'd like ${company} to try it before you decide anything.\n\nCould I send a free sample this week? Reply with an address and it goes out tomorrow.\n\n${AGENT_USER.name}, ${COMPANY}` },
      { ...d2, subject: `A free sample of ${product}`, body: `${hi}\n\nA short note in case my last email got buried: a free sample of our ${product} is yours if you'd like one. Shall I send it to ${company}?\n\n${sign}` },
      { ...d3, subject: `Still curious about ${product}?`, body: `${hi}\n\nYou had a look at our ${product} last week. Want a sample to see it for yourself? Just reply with the address.\n\n${sign}` },
    ];
  }
  const price = opts.noPrice ? "" : "Prices start at 280,000 VND per m², and samples are free for hotels.\n\n";
  const subject1 = opts.subjectB ? `Tiles that stay white in sea air, for ${company}` : `New wall tiles for ${company}'s next renovation`;
  return opts.short
    ? [
        { day: "Day 1", when: "", who: "Every hotel", subject: subject1, body: `${hi}\n\n${COMPANY} has a new glazed wall tile made for humid coastal buildings. It doesn't stain or fade.\n\n${price}Can I send ${company} a sample box this week?\n\n${AGENT_USER.name}, ${COMPANY}` },
        { ...d2, subject: "Wall tiles that hold up in sea air", body: `${hi}\n\nOur new glazed wall tiles hold up in sea air and are easy to clean. Can I send ${company} a 2-page sheet?\n\n${sign}` },
        { ...d3, subject: `A free sample box for ${company}?`, body: `${hi}\n\nYou read about our new wall tiles last week. Want a free sample box to see them in your rooms?\n\n${sign}` },
      ]
    : [
        { day: "Day 1", when: "", who: "Every hotel", subject: subject1, body: `${hi}\n\nLow season is when most hotels redo their rooms. ${COMPANY} has a new range of glazed wall tiles made for the coast: they don't stain, fade or grow mould in sea air, and they're easy to clean between guests.\n\n${price}Could I send ${company} a sample box this week? Reply with an address and it goes out tomorrow.\n\n${AGENT_USER.name}\n${COMPANY}` },
        { ...d2, subject: "Wall tiles that hold up in sea air", body: `${hi}\n\n${COMPANY} makes glazed wall tiles for coastal hotels: they don't stain, fade or grow mould. A 2-page sheet covers how the glaze holds up in sea air and how fast we deliver.\n\nShall I send it to ${company}?\n\n${sign}` },
        { ...d3, subject: `A free sample box for ${company}?`, body: `${hi}\n\nYou had a look at our new wall tiles last week. The easiest next step is to see them in person: I can send a free sample box of the white gloss and the stone finish.\n\nShould I send one to ${company}? Just reply with the address.\n\n${AGENT_USER.name}` },
      ];
}

/** The reply that needs the user (step 4), and the answer the agent drafts for it. */
export const FIRST_REPLY = {
  company: "Sala Hotel",
  from: "Thu Nguyen, Purchasing",
  after: "Wed 9:10",
  text: "Hi Linh, we're renovating 40 rooms in March. Could you send samples of the white gloss and a price list?",
  draft: `Hello Thu,\n\nThanks for the quick reply. I'll send the white gloss samples and our 2026 price list tomorrow. Which address should they go to, and who should I mark them for?\n\n${AGENT_USER.name}\n${COMPANY}`,
};
/** The replies that came in without needing the user, by Friday. */
export const MORE_REPLIES = ["My Khe Sunrise Hotel", "Son Tra Green Resort"];

// ---------- non-happy paths (demo) ----------

/**
 * The run's non-happy paths, for demos (PATTERNS 9.19, AI UX "Eight States"). Pick one with `?demo=` on /agent before
 * typing the job (read when the job starts, so it can be switched between runs without a reload):
 *   ?demo=mailbox  The sender mailbox disconnects halfway through the first send: it pauses, Reconnect resumes it.
 *   ?demo=limit    The domain's daily send limit: 20 go today, the rest the next morning, said in the agent's update.
 * Bounces need no demo: the first update always says how many bounced and that the agent took them off the list.
 * Short of credits: `?credits=20` (not enough for the first batch: the review card offers Top up).
 */
export type Demo = "mailbox" | "limit";
export const DEMOS: Demo[] = ["mailbox", "limit"];

/**
 * The daily send limit in the limit demo: the sender's domain cap (warm-up rung, DOMAIN_DAILY_CAP) with most of it used
 * by today's schedules. Rows past it wait for the next day, never fail (PRD-02 BR-RULE-EC-07); the live app's worker
 * defers them to the next UTC midnight (Repo automation-run.ts), which is 7:00 AM in the workspace's GMT+7.
 */
export const SEND_LIMIT = { domain: "northwind-ceramics.com", cap: 1000, usedToday: 980, resets: "tomorrow, 7:00 AM GMT+7" };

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

/** What a chat did, for its small icon in Recents: a task of one feature, or a plain question (`chat`). */
export type ChatKind = "outreach" | "social" | "inbox" | "leads" | "chat";
export type PastTask = { id: string; title: string; when: string; kind: ChatKind; needsYou?: boolean };

/**
 * Earlier chats, by the campaign they belong to (`campaign: null`: none). The left column lists them as one Recents
 * list, newest first, each with its kind's icon (designer 2026-12-04, was grouped by campaign); the campaigns stay for
 * the composer's `@` menu. `needsYou` puts a dot on it.
 */
// daysAgo: last activity; Recents orders chats by it.
export const PAST_TASKS: { campaign: string | null; daysAgo: number; tasks: PastTask[] }[] = [
  { campaign: "Resort renovations", daysAgo: 1, tasks: [{ id: "r1", title: "Reply to 3 interested resorts", when: "Mon", kind: "outreach", needsYou: true }] },
  {
    campaign: "Summer tiles",
    daysAgo: 6,
    tasks: [
      { id: "r4", title: "Follow-up to openers", when: "Oct 21", kind: "outreach" },
      { id: "r3", title: "Summer tiles results", when: "Oct 19", kind: "outreach" },
    ],
  },
  { campaign: "Spring price list", daysAgo: 2, tasks: [{ id: "c1", title: "Send the 2027 price list", when: "Sun", kind: "outreach" }] },
  {
    campaign: "Coastal resorts – Phu Quoc",
    daysAgo: 3,
    tasks: [
      { id: "c2", title: "Find resorts in Phu Quoc", when: "Sat", kind: "outreach" },
      { id: "c3", title: "Draft the intro email", when: "Sat", kind: "outreach" },
    ],
  },
  { campaign: "Hanoi boutique hotels", daysAgo: 4, tasks: [{ id: "c4", title: "Approve the second batch", when: "Fri", kind: "outreach", needsYou: true }] },
  { campaign: "Architects – Singapore", daysAgo: 8, tasks: [{ id: "c5", title: "Email 40 architecture firms", when: "Oct 19", kind: "outreach" }] },
  { campaign: "Showroom opening – HCMC", daysAgo: 9, tasks: [{ id: "c6", title: "Invite contractors to the opening", when: "Oct 18", kind: "outreach" }] },
  { campaign: "Kitchen tiles promo", daysAgo: 12, tasks: [{ id: "c7", title: "Results after one week", when: "Oct 15", kind: "outreach" }] },
  {
    campaign: "Interior designers – Da Nang",
    daysAgo: 14,
    tasks: [
      { id: "c8", title: "Find interior design studios", when: "Oct 13", kind: "outreach" },
      { id: "c9", title: "Follow up with openers", when: "Oct 16", kind: "outreach" },
    ],
  },
  { campaign: "Hospital renovation leads", daysAgo: 18, tasks: [{ id: "c10", title: "Unlock 60 hospitals", when: "Oct 9", kind: "outreach" }] },
  { campaign: "Q3 newsletter", daysAgo: 25, tasks: [{ id: "c11", title: "Write the Q3 update", when: "Oct 2", kind: "outreach" }] },
  { campaign: "Villa developers – Nha Trang", daysAgo: 31, tasks: [{ id: "c12", title: "Email villa developers", when: "Sep 26", kind: "outreach" }] },
  { campaign: "Restaurant fit-outs", daysAgo: 40, tasks: [{ id: "c13", title: "Find new restaurants", when: "Sep 17", kind: "outreach" }] },
  { campaign: "Hotel chains – Vietnam", daysAgo: 46, tasks: [{ id: "c14", title: "Reach group procurement", when: "Sep 11", kind: "outreach" }] },
  { campaign: "School renovation season", daysAgo: 58, tasks: [{ id: "c15", title: "Email schools before summer", when: "Aug 30", kind: "outreach" }] },
  { campaign: "Trade fair follow-up", daysAgo: 72, tasks: [{ id: "c16", title: "Follow up with fair visitors", when: "Aug 16", kind: "outreach" }] },
  { campaign: null, daysAgo: 5, tasks: [
    { id: "r2", title: "Architects in Singapore", when: "Oct 22", kind: "outreach" },
    { id: "o2", title: "Which industries reply most?", when: "Oct 20", kind: "chat" },
    { id: "o3", title: "Clean my contact upload", when: "Oct 14", kind: "leads" },
    { id: "o4", title: "How many credits did I use?", when: "Oct 8", kind: "chat" },
  ] },
  // Tasks of the other features (designer 2026-12-04): an outreach run, a post waiting at its Review, the inbox.
  { campaign: null, daysAgo: 0, tasks: [
    { id: "p1", title: "Ember mugs · Da Nang", when: "Mon", kind: "outreach" },
    { id: "p2", title: "Weekly promo post", when: "Mon", kind: "social", needsYou: true },
    { id: "p3", title: "Inbox replies", when: "Sun", kind: "inbox" },
  ] },
];

// ---------- requests the platform can't do ----------

/** A row under the agent's "can't do that yet" line: a real page that comes closest. */
export type Alternative = { text: string; href: string };

/**
 * What the agent can't do yet (boss feedback 2026-11-26: answer with an alternative, never pretend). Matched on the
 * typed words, first rule wins; deterministic for the mock. Backend: the agent's tool list decides this. `answer`: an
 * off-topic question the agent answers in its own words (rich text, rich-text.tsx) instead of "I can't … yet".
 */
export const OUT_OF_SCOPE: { match: RegExp; what: string; answer?: string; alternatives: Alternative[] }[] = [
  { match: /\b(meetings?|calendar|appointments?|book a call|schedule a call|zoom|google meet)\b/i, what: "book meetings", alternatives: [] },
  {
    match: /\b(blog|article|landing page|web ?page|website copy|press release|seo)\b/i,
    what: "write blog posts or web pages",
    alternatives: [{ text: "Write it as an email template", href: "/templates" }],
  },
  { match: /\b(phone call|call them|cold call|sms|text message|whatsapp|zalo)\b/i, what: "call or text people", alternatives: [] },
  {
    match: /\b(best time|what time|which day|when (should|to) (i )?send)\b/i,
    what: "advise on send times",
    answer:
      "**Midweek mornings work best: Tuesday to Thursday, 9 to 11 in the reader's time zone.**\n\n" +
      "## Why\n" +
      "- **Midweek** — Monday inboxes are full, and Friday emails wait until next week.\n" +
      "- **Morning** — managers clear their inbox before the day fills up.\n" +
      "- **Follow-ups** — 3 to 4 days apart, at the same time of day.\n\n" +
      "## In Saella\n" +
      `- **Send window** — ${SEND_WINDOW}.\n\n` +
      "Want to start with one of these?",
    alternatives: [],
  },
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
