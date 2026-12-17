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
export const SEND_WINDOW = "Weekdays 9:00 AM–5:00 PM GMT+7";

/** When each batch goes out (NOW is Tue, Oct 27 2026, constants.ts): the first one, then the next batch a week on.
 *  12-hour clock like the rest of the app (PATTERNS 9.8, 9.13); the zone is added where the time is tied to the send. */
export const SEND_AT = ["Tue 8:30 AM", "Mon 8:30 AM"] as const;
/** When the outreach chat starts, for the time row at its top (a time row opens a chat and every gap of an hour or more). */
export const CHAT_START = "Tue 8:12 AM";
export const TIME_ZONE = "GMT+7";
/** The rhythm the plan proposes: 3 emails over 8 days, each follow-up only to those who haven't replied. */
export const RHYTHM = "3 emails over 8 days, stops when they reply";
/** The second batch the agent proposes once the first is done. */
export const NEXT_BATCH = { size: 50, who: "beachfront hotels" };

/** Where the agent searches, as the user said it: both cities, one of them, or the whole central coast. */
export type ScopeKey = "dn" | "danang" | "nhatrang" | "central";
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
  /** Where the first batch starts when the area has more than one city; none for one city. */
  start?: string;
  /** A one-city scope: the two-city list's rows in this city, nothing else. */
  city?: string;
  /** Only 4–5 star hotels ("only 4–5 star" typed at the plan): how many of the hotels with an email are left. */
  starred: number;
};

const DN: Scope = { key: "dn", short: "Da Nang and Nha Trang", area: "Da Nang & Nha Trang", list: "Hotels – Da Nang & Nha Trang", found: 254, email: 214, unlocked: 38, start: "Da Nang", starred: 86 };
const CENTRAL_COAST: Scope = { key: "central", short: "the central coast", area: "the central coast", list: "Hotels – central coast", found: 612, email: 520, unlocked: 61, start: "Da Nang", starred: 204 };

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
  // One city: the same hotels as the two-city search, only that city's (so its counts add up to the two-city ones).
  if (sc.city) return listRows(DN).filter((r) => r.city === sc.city);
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

/**
 * One city of the two-city search ("Find hotels in Da Nang…"): its rows, how many are unlocked, and the found and 4–5
 * star counts in the same share as the two-city search, so found → with an email → this batch holds together.
 */
function cityScope(key: ScopeKey, city: string): Scope {
  const rows = listRows({ ...DN, city });
  const share = rows.length / DN.email;
  return {
    key,
    short: city,
    area: city,
    list: `Hotels – ${city}`,
    found: Math.round(DN.found * share),
    email: rows.length,
    unlocked: rows.filter((r) => r.email === "free").length,
    city,
    starred: Math.round(DN.starred * share),
  };
}

export const SCOPES: Record<ScopeKey, Scope> = {
  dn: DN,
  danang: cityScope("danang", "Da Nang"),
  nhatrang: cityScope("nhatrang", "Nha Trang"),
  central: CENTRAL_COAST,
};

const CONTACTS = ["Mr. Tuan", "Ms. Lan", "Mr. Khoa", "Ms. Thao", "Mr. Bao", "Ms. Vy", "Mr. Duc", "Ms. Hanh", "Mr. Phuc", "Ms. Ngoc"];
/** Places in a batch whose hotel has no contact name: the agent writes "Hi team" for them (the review's warning line). */
const NO_CONTACT = new Set([7, 23, 41]);
/** Who the email is addressed to at the hotel `i`-th in its batch, or null when the registry has no contact name. */
export const contactAt = (i: number) => (NO_CONTACT.has(i) ? null : CONTACTS[i % CONTACTS.length]);
/** How many of the first `size` hotels of a batch have no contact name. */
export const noContactIn = (size: number) => [...NO_CONTACT].filter((i) => i < size).length;

/** `who`: which recipients get this email; `wait`: days after the previous email. */
export type EmailDraft = { day: string; when: string; who: string; wait?: number; subject: string; body: string };

/** What the user sells when it isn't the sample tiles, in plain words. */
const otherProduct = (p?: string) => {
  const named = p === "your product" ? "ceramics" : p?.replace(/^(?:your|the)\s+/i, "");
  return named && !/tile/i.test(named) ? named : null;
};
/** The emails carry a price line: only those for the sample tiles do. */
export const hasPrice = (product?: string) => !otherProduct(product);

/**
 * The 3 emails written for one hotel, after the edits the user asked for (shorter, no price line). Email 2 goes only to
 * those who didn't open email 1 (so it has its own subject, not "Re:"); email 3 to those who opened but didn't reply.
 * `product`: what the user sells, when it isn't the sample tiles (the same flow for any product, storyboard 2026-12-02);
 * `subjectB`: the subject that got more opens in the first batch; `greet`: the contact's name ("Hi team" without one).
 * Words the agent keeps as the user's ("your new mugs") read "our new mugs" in the email, which is in the sender's voice.
 * Copy rules (PATTERNS 9.27): email 1 has 60–110 words and signs in full; each follow-up is under 60 words, signs
 * "Linh" and adds something email 1 didn't say (a hotel we tiled, the lead time, the sample box, the price date).
 * lib/mock/rewrite.ts matches phrases of these emails: change both together.
 */
export function emailsFor(
  company: string,
  opts: { short: boolean; noPrice: boolean; product?: string; subjectB?: boolean; greet?: string | null }
): EmailDraft[] {
  const sign = AGENT_USER.name.split(" ")[0];
  const full = `${AGENT_USER.name}\n${COMPANY}`;
  const hi = `Hi ${opts.greet === undefined ? "Mr. Tuan" : (opts.greet ?? "team")},`;
  const d2 = { day: "Day 4", when: "Only to those who didn't open email 1", who: "Didn't open email 1", wait: 3 };
  const d3 = { day: "Day 8", when: "Only to those who opened but didn't reply", who: "Opened, didn't reply", wait: 4 };
  const product = otherProduct(opts.product);
  if (product) {
    const P = product[0].toUpperCase() + product.slice(1);
    const subject = opts.subjectB ? `Try our ${product} at no cost` : `${P} for ${company}`;
    if (opts.short)
      return [
        { day: "Day 1", when: "", who: "Every recipient", subject, body: `${hi}\n\nI'm ${sign} from ${COMPANY}, in Bat Trang. I'd like you to try our ${product} in your own place.\n\nReply with an address and I'll send ${company} a sample, at no cost.\n\n${full}` },
        { ...d2, subject: `A sample for ${company}`, body: `${hi}\n\nI can send ${company} a sample of our ${product}. Reply with an address and it ships the next working day.\n\n${sign}` },
        { ...d3, subject: `Prices for ${product}`, body: `${hi}\n\nWould a price list help more than a sample? Reply and I'll send it.\n\n${sign}` },
      ];
    return [
      { day: "Day 1", when: "", who: "Every recipient", subject, body: `${hi}\n\nI'm ${sign} from ${COMPANY}, in Bat Trang. I'm writing about our ${product}: the quickest way to judge them is to try one in your own place before you decide anything.\n\nReply with an address and I'll send ${company} a sample, at no cost. It ships from our workshop the next working day, and there's nothing to send back.\n\n${full}` },
      { ...d2, subject: `A sample for ${company}`, body: `${hi}\n\nA quick one: I can send ${company} a sample of our ${product} to try first. Reply with an address and it ships the next working day.\n\n${sign}` },
      { ...d3, subject: `Prices for ${product}`, body: `${hi}\n\nIf a price list is more useful to you than a sample, I can send that instead. One reply is enough either way.\n\n${sign}` },
    ];
  }
  const price = opts.noPrice ? "" : "Prices start at 280,000 VND per m², and samples cost hotels nothing.\n\n";
  const priceDate = opts.noPrice ? "" : " Orders confirmed by December 15 keep 2026 prices.";
  const subject1 = opts.subjectB ? "Tiles that stay white by the sea" : `Wall tiles for ${company}`;
  return opts.short
    ? [
        { day: "Day 1", when: "", who: "Every hotel", subject: subject1, body: `${hi}\n\n${COMPANY} has a new glazed wall tile for hotels on the coast. Salt air and damp don't mark the glaze.\n\n${price}Reply with an address and I'll send ${company} a sample box this week.\n\n${full}` },
        { ...d2, subject: "A hotel bathroom we tiled in Quy Nhon", body: `${hi}\n\nLast year we tiled a beachfront hotel in Quy Nhon in our white gloss. It still looks new. I have photos if you want them.\n\n${sign}` },
        { ...d3, subject: `Samples for ${company}`, body: `${hi}\n\nA sample box for ${company} is ready: white gloss and stone finish.${priceDate} Send me an address and it goes out the same day.\n\n${sign}` },
      ]
    : [
        { day: "Day 1", when: "", who: "Every hotel", subject: subject1, body: `${hi}\n\nI'm ${sign} from ${COMPANY}, a tile workshop in Bat Trang. We have a new glazed wall tile for hotels on the coast. Salt air and damp don't mark the glaze, so white walls stay white between refits.\n\n${price}If you'd like to see the white gloss in one of ${company}'s rooms, reply with an address and I'll send a sample box tomorrow.\n\n${full}` },
        { ...d2, subject: "A hotel bathroom we tiled in Quy Nhon", body: `${hi}\n\nLast year we tiled the bathrooms of a hotel in Quy Nhon, two streets from the beach, in our white gloss. After a year of sea air they still look new.\n\nWe deliver anywhere on the coast in about two weeks. I have photos from that project if you want to see them.\n\n${sign}` },
        { ...d3, subject: `Samples for ${company}`, body: `${hi}\n\nOne more thing on the wall tiles. I've put aside a sample box for ${company}: the white gloss and the stone finish, one of each size.${priceDate}\n\nSend me an address and the box goes out the same day.\n\n${sign}` },
      ];
}

/** The reply that needs the user (step 4), and the answer the agent drafts for it. */
export const FIRST_REPLY = {
  company: "Sala Hotel",
  from: "Thu Nguyen, Purchasing",
  after: "Wed 9:10 AM",
  text: "Hi Linh, we're renovating 40 rooms in March. Could you send samples of the white gloss and a price list?",
  draft: `Hello Thu,\n\nThanks for the quick reply. March works: our lead time for 40 rooms is about two weeks. I'll send the white gloss samples and the 2026 price list tomorrow.\n\nWhich address should they go to, and who should I mark them for?\n\n${AGENT_USER.name.split(" ")[0]}`,
};
/** The same reply for anything but the sample tiles to hotels: `what` is the user's product ("new mugs"). */
export const plainReply = (what: string) => ({
  text: `Hi Linh, thanks for writing. Could you send us a sample of your ${what} and a price list?`,
  draft: `Hello Thu,\n\nThanks for the quick reply. I'll send a sample of our ${what} and the price list tomorrow.\n\nWhich address should they go to, and who should I mark them for?\n\n${AGENT_USER.name.split(" ")[0]}`,
});
/** The replies that came in without needing the user, by Friday. */
export const MORE_REPLIES = [
  { company: "My Khe Sunrise Hotel", from: "Minh Le, Manager", after: "Thu 2:20 PM", text: "Thanks, I've passed this on to our buyer. She'll write if we need samples." },
  { company: "Son Tra Green Resort", from: "Hoa Pham, Owner", after: "Thu 4:45 PM", text: "Not this season, but please write again in the spring." },
];

// ---------- non-happy paths (demo) ----------

/**
 * The run's non-happy paths, for demos (PATTERNS 9.19, AI UX "Eight States"). Pick one with `?demo=` on /agent before
 * typing the job (read when the job starts, so it can be switched between runs without a reload):
 *   ?demo=mailbox  The sender mailbox disconnects halfway through the first send: it pauses, Reconnect resumes it.
 *   ?demo=limit    The domain's daily send limit: 20 go today, the rest the next morning, said in the agent's update.
 *   ?demo=bounces  12% bounce in a workspace already past 200 sent this week: sending pauses (PRD BR-RULE-EC-18). Any
 *                  other run bounces under 10%, said in its first update.
 * Short of credits: `?credits=20` (not enough for the first batch: the review card offers Top up).
 */
export type Demo = "mailbox" | "limit" | "bounces";
export const DEMOS: Demo[] = ["mailbox", "limit", "bounces"];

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
  { id: "s1", title: "Check new hotel listings", when: "Every Friday, 9:00 AM GMT+7" },
];
