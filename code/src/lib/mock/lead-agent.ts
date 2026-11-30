// The Leads agent (agent-first, approach 2; PATTERNS 9.20): "Run with agent" on a Leads tab starts a chat in the agent
// dock, and its answers come back as cards in that chat (app/(app)/agent/_components/leads-session.ts). Mocked in the
// front end, deterministic:
// - describeSearch: a plain-language description → Find companies' real filters (Apollo "describe your audience").
// - commonFilters: what a group of unlocked companies share → filters for "Find similar companies".
// - checkUpload: duplicates, malformed emails and missing names in the contacts just uploaded → proposed fixes.
// Saella has no per-lead reasons, sources, job titles or fit scores: nothing here invents them.
// Backend: describeSearch and commonFilters are one agent call each (registry fields only: country, ISIC, status,
// founded, data); checkUpload is the import preflight (PRD Contacts: invalid, typo, role addresses) run on saved rows.

import { useSyncExternalStore } from "react";
import {
  type Company,
  type CompanyQuery,
  DEFAULT_COMPANY_STATUS,
  FOUNDED,
  ISIC,
  type CountryCode,
  ageYears,
  countryLabel,
  foundedLabel,
  isicLabel,
  matchCompanies,
} from "@/lib/mock/companies";
import { type Contact, getContacts, normalizeTags, removeContacts, updateContacts } from "@/lib/mock/contacts";

// ---------------------------------------------------------------------------------------------------------------
// Describe → filters

export type AgentFilters = {
  country?: CountryCode;
  isic: string[];
  /** undefined = leave the screen's default (Active). "any" = every status. */
  status?: string;
  founded?: string;
  quality: ("email" | "phone" | "fdi")[];
};

export type Described = {
  filters: AgentFilters;
  /** Did any filter come out of it? */
  mapped: boolean;
  /** What the agent couldn't use, one short clause each ("No city filter: used Vietnam for Da Nang"). */
  notes: string[];
  /** "Hotels & resorts · Vietnam · 2016 or later": the filters in reading order. */
  summary: string;
};

const MANUFACTURING = ISIC.find((g) => g.value === "C")!.options.map((o) => o.value);

/** Phrases → ISIC classes. Longer phrases first so "building materials" wins over "building". */
const INDUSTRY: [string[], string[]][] = [
  [["building materials", "building supply", "construction materials"], ["4663"]],
  [["interior designers", "interior designer", "interior design", "interiors"], ["7410"]],
  [["household goods", "housewares", "home goods"], ["4649"]],
  [["real estate", "property", "properties", "developers"], ["6810"]],
  [["hotels", "hotel", "resorts", "resort", "hospitality", "homestays"], ["5510"]],
  [["restaurants", "restaurant", "dining", "cafes", "cafe", "f&b"], ["5610"]],
  [["software", "tech", "technology", "it companies"], ["6201"]],
  [["logistics"], ["5229", "5210"]],
  [["freight", "forwarders", "forwarding"], ["5229"]],
  [["warehouses", "warehouse", "warehousing", "storage"], ["5210"]],
  [["construction", "builders", "builder", "contractors", "contractor"], ["4100"]],
  [["fit-out", "fitout", "finishing"], ["4330"]],
  [["architects", "architect", "architecture", "engineering"], ["7110"]],
  [["ceramics", "ceramic", "porcelain", "tiles", "tile"], ["2393"]],
  [["bricks", "brick", "clay"], ["2392"]],
  [["plastics", "plastic"], ["2220"]],
  [["apparel", "garments", "garment", "clothing", "textiles", "fashion"], ["1410"]],
  [["food products", "foods", "food"], ["1079"]],
  [["hardware", "paint"], ["4752"]],
  [["wholesalers", "wholesale", "distributors", "distributor"], ["4649", "4663"]],
  [["manufacturers", "manufacturing", "factories", "factory"], MANUFACTURING],
];

const COUNTRY: [string[], CountryCode][] = [
  [["vietnam", "vietnamese", "viet nam"], "VN"],
  [["singapore", "singaporean"], "SG"],
  [["malaysia", "malaysian"], "MY"],
  [["indonesia", "indonesian"], "ID"],
  [["philippines", "filipino", "philippine"], "PH"],
];

/** Cities the registry has in its addresses but no filter for: they narrow to the country, and the agent says so. */
const CITY: [string[], string, CountryCode][] = [
  [["ho chi minh city", "ho chi minh", "hcmc", "saigon"], "Ho Chi Minh City", "VN"],
  [["hanoi", "ha noi"], "Hanoi", "VN"],
  [["da nang", "danang"], "Da Nang", "VN"],
  [["hai phong", "haiphong"], "Hai Phong", "VN"],
  [["kuala lumpur"], "Kuala Lumpur", "MY"],
  [["penang"], "Penang", "MY"],
  [["johor bahru"], "Johor Bahru", "MY"],
  [["jakarta"], "Jakarta", "ID"],
  [["surabaya"], "Surabaya", "ID"],
  [["bali"], "Bali", "ID"],
  [["manila"], "Manila", "PH"],
  [["cebu"], "Cebu", "PH"],
  [["davao"], "Davao", "PH"],
];

/** Markets Saella doesn't serve (COUNTRIES is the list it does). */
const NOT_SERVED = ["thailand", "thai", "cambodia", "laos", "myanmar", "china", "japan", "korea", "india", "australia"];

const QUALITY: [string[], AgentFilters["quality"][number]][] = [
  [["with an email", "with email", "with emails", "has email", "have email", "have an email"], "email"],
  [["with a phone", "with phone", "has phone", "have phone"], "phone"],
  [["foreign-invested", "foreign invested", "foreign owned", "foreign-owned", "fdi"], "fdi"],
];

const STATUS: [string[], string][] = [
  [["inactive", "dormant"], "inactive"],
  [["ceased", "closed", "dissolved"], "ceased"],
  [["any status", "all statuses"], "any"],
];

const STOP = new Set(
  "in at of the a an and or with from based located companies company businesses business firms founded established registered incorporated after since before that are is which who find show me all any list near around for to have has new old older than over under years year ago active".split(" ")
);

/** Clean the text for matching: lower case, single spaces, padded so phrases match on word edges. */
const norm = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}&\-\s]/gu, " ").replace(/\s+/g, " ").trim()} `;

/** Remove a phrase from the text if it's there (whole words). Returns the text without it, or null. */
function take(text: string, phrase: string) {
  const i = text.indexOf(` ${phrase} `);
  return i < 0 ? null : `${text.slice(0, i)} ${text.slice(i + phrase.length + 2)}`;
}

/**
 * Read a description into filters. Unknown industries, cities and markets aren't dropped silently: each one becomes a
 * note, and whatever could be mapped is kept.
 */
export function describeSearch(input: string): Described {
  let text = norm(input);
  const filters: AgentFilters = { isic: [], quality: [] };
  const notes: string[] = [];

  for (const [phrases, q] of QUALITY)
    for (const p of phrases) {
      const rest = take(text, p);
      if (rest !== null) {
        text = rest;
        if (!filters.quality.includes(q)) filters.quality.push(q);
      }
    }
  for (const [phrases, codes] of INDUSTRY)
    for (const p of phrases) {
      const rest = take(text, p);
      if (rest !== null) {
        text = rest;
        codes.forEach((c) => !filters.isic.includes(c) && filters.isic.push(c));
      }
    }
  for (const [phrases, code] of COUNTRY)
    for (const p of phrases) {
      const rest = take(text, p);
      if (rest !== null) {
        text = rest;
        filters.country = code;
      }
    }
  for (const [phrases, name, code] of CITY)
    for (const p of phrases) {
      const rest = take(text, p);
      if (rest !== null) {
        text = rest;
        if (!filters.country) filters.country = code;
        notes.push(`No city filter: used ${countryLabel(filters.country)} for ${name}`);
      }
    }
  for (const p of NOT_SERVED) {
    const rest = take(text, p);
    if (rest !== null) {
      text = rest;
      notes.push(`${p[0].toUpperCase()}${p.slice(1)} isn't covered`);
    }
  }
  for (const [phrases, s] of STATUS)
    for (const p of phrases) {
      const rest = take(text, p);
      if (rest !== null) {
        text = rest;
        filters.status = s;
      }
    }

  // Founded: "after 2015", "since 2015", "founded in or after 2015", "before 2010", "older than 10 years", "last year".
  const range = text.match(/ (after|since|from|before) ((?:19|20)\d{2}) /);
  if (range) {
    text = text.replace(range[0], " ");
    const y = Number(range[2]);
    // "after 2015" leaves 2015 out, "since 2015" keeps it.
    filters.founded = range[1] === "before" ? `to:${y - 1}` : `from:${range[1] === "after" ? y + 1 : y}`;
  }
  if (!filters.founded && / (?:older than|over|more than) 10 years /.test(text)) {
    filters.founded = "10y+";
    text = text.replace(/ (?:older than|over|more than) 10 years /, " ");
  } else if (!filters.founded && / (?:last|past) year /.test(text)) {
    filters.founded = "1y";
    text = text.replace(/ (?:last|past) year /, " ");
  }

  // What's left that isn't filler: an industry or place the agent doesn't know.
  const unknown = text
    .split(" ")
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
  if (unknown.length) notes.push(`No filter for “${unknown.join(" ")}”`);

  const mapped = Boolean(filters.country || filters.isic.length || filters.status || filters.founded || filters.quality.length);
  return { filters, mapped, notes, summary: filtersSummary(filters) };
}

/** "Hotels & resorts · Vietnam · Founded 2016 or later": the filters in reading order. */
export function filtersSummary(f: AgentFilters) {
  const parts: string[] = [];
  if (f.isic.length) parts.push(f.isic.length > 2 ? `${isicLabel(f.isic[0])} +${f.isic.length - 1}` : f.isic.map(isicLabel).join(", "));
  if (f.country) parts.push(countryLabel(f.country));
  if (f.founded) {
    const label = foundedLabel(f.founded);
    parts.push(`Founded ${label[0].toLowerCase()}${label.slice(1)}`);
  }
  if (f.status) parts.push(f.status === "any" ? "Any status" : `${f.status[0].toUpperCase()}${f.status.slice(1)}`);
  if (f.quality.includes("email")) parts.push("Has email");
  if (f.quality.includes("phone")) parts.push("Has phone");
  if (f.quality.includes("fdi")) parts.push("Foreign-invested");
  return parts.join(" · ");
}

/** Is this worth offering as a description? Plain keywords ("Lotus", a tax code, an email) aren't. */
export function looksLikeDescription(input: string, d: Described) {
  const t = input.trim();
  if (t.length < 4 || t.includes("@") || /^\d[\d\s-]*$/.test(t)) return false;
  if (d.mapped) return true;
  return t.split(/\s+/).length >= 3 && / (in|from|founded|after|before|since|with) /i.test(` ${t} `);
}

// ---------------------------------------------------------------------------------------------------------------
// Find more like these

/**
 * The filters most of these companies share, from fields the registry really has: country, ISIC class, founded
 * bucket, FDI, and an email (every unlocked company has one). A field enters only when it covers most of the group;
 * null when nothing but the email is shared.
 */
export function commonFilters(rows: Company[]): AgentFilters | null {
  const n = rows.length;
  if (n === 0) return null;
  const tally = <K extends string>(keys: K[]) => {
    const m = new Map<K, number>();
    keys.forEach((k) => m.set(k, (m.get(k) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const out: AgentFilters = { isic: [], quality: ["email"] };

  const [topCountry] = tally(rows.map((c) => c.country));
  if (topCountry && topCountry[1] / n >= 0.6) out.country = topCountry[0];

  // Up to three industries, each at least a tenth of the group, together a good part of it.
  const industries = tally(rows.map((c) => c.isic)).filter(([, k]) => k / n >= 0.1).slice(0, 3);
  if (industries.reduce((s, [, k]) => s + k, 0) / n >= 0.4) out.isic = industries.map(([code]) => code);

  const bucket = (c: Company) => FOUNDED.find((f) => ageYears(c.incorporatedOn) >= f.min && ageYears(c.incorporatedOn) < f.max)?.value ?? "";
  const [topFounded] = tally(rows.map(bucket));
  if (topFounded && topFounded[0] && topFounded[1] / n >= 0.6) out.founded = topFounded[0];

  if (rows.filter((c) => c.fdi).length / n >= 0.6) out.quality.push("fdi");

  return out.country || out.isic.length || out.founded || out.quality.length > 1 ? out : null;
}

/** The agent's filters as a registry search: status left alone stays the Active default, "any" lists every status. */
export function toCompanyQuery(f: AgentFilters): CompanyQuery {
  return {
    country: f.country,
    isic: [...f.isic],
    founded: f.founded,
    quality: [...f.quality],
    status: f.status === undefined ? DEFAULT_COMPANY_STATUS : f.status === "any" ? undefined : f.status,
  };
}

/** What Find companies lists for these filters: the matches not unlocked yet (unlocked ones are on Unlocked). */
export function agentMatches(f: AgentFilters, unlocked: ReadonlySet<string>) {
  return matchCompanies(toCompanyQuery(f)).filter((c) => !unlocked.has(c.id));
}

/** Find companies' URL for these filters, marked as set by the agent (the screen shows them with Undo). */
export function findCompaniesHref(f: AgentFilters) {
  const q = new URLSearchParams();
  if (f.country) q.set("country", f.country);
  if (f.status) q.set("status", f.status);
  if (f.isic.length) q.set("isic", f.isic.join(","));
  if (f.founded) q.set("founded", f.founded);
  if (f.quality.length) q.set("data", f.quality.join(","));
  q.set("by", "agent");
  return `/companies?${q}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Clean this upload

export type CleanFix =
  /** Same address saved twice under different company spellings: fold this one into `into` (tags and blanks). */
  | { kind: "duplicate"; contact: Contact; into: Contact }
  /** The address passed the import's format check but is clearly mistyped. */
  | { kind: "email"; contact: Contact; email: string }
  /** No name, and the address reads like one ("somsak.chai@…"). */
  | { kind: "name"; contact: Contact; firstName: string; lastName: string };

const TYPO_DOMAINS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "outlok.com": "outlook.com",
};
/** Shared inboxes: no person's name to read from them. */
const ROLE = new Set(["info", "sales", "contact", "admin", "hello", "support", "purchasing", "office", "enquiries", "marketing"]);

function fixedEmail(email: string) {
  let e = email.trim().replace(/\s+/g, "").replace(/\.{2,}/g, ".").replace(/\.+$/, "");
  const [local, domain = ""] = e.split("@");
  if (TYPO_DOMAINS[domain]) e = `${local}@${TYPO_DOMAINS[domain]}`;
  return e === email ? undefined : e;
}

const cap = (s: string) => (s ? `${s[0].toUpperCase()}${s.slice(1)}` : s);

function nameFromEmail(email: string) {
  const m = email.split("@")[0].match(/^([a-z]{2,})[._-]([a-z]{2,})$/i);
  if (!m || ROLE.has(m[1].toLowerCase())) return undefined;
  return { firstName: cap(m[1].toLowerCase()), lastName: cap(m[2].toLowerCase()) };
}

/** Proposed fixes for the contacts of one upload, checked against the whole book. One fix per contact at most. */
export function checkUpload(upload: Contact[], book: Contact[]): CleanFix[] {
  const fixes: CleanFix[] = [];
  const merged = new Set<string>();
  for (const c of upload) {
    if (merged.has(c.id)) continue;
    // Keep the contact that was there first (outside this upload), else the first of the pair.
    const twin = book.find((o) => o.id !== c.id && o.email.toLowerCase() === c.email.toLowerCase() && !merged.has(o.id));
    if (twin) {
      const twinInUpload = upload.some((u) => u.id === twin.id);
      const [drop, keep] = twinInUpload && upload.indexOf(twin) > upload.indexOf(c) ? [twin, c] : [c, twin];
      merged.add(drop.id);
      fixes.push({ kind: "duplicate", contact: drop, into: keep });
      continue;
    }
    const email = fixedEmail(c.email);
    if (email) {
      fixes.push({ kind: "email", contact: c, email });
      continue;
    }
    if (!c.firstName.trim() && !c.lastName.trim()) {
      const name = nameFromEmail(c.email);
      if (name) fixes.push({ kind: "name", contact: c, ...name });
    }
  }
  return fixes;
}

/**
 * Apply the fixes the user kept: a duplicate folds into the contact kept (its tags, its blanks filled) and goes; a
 * mistyped address and a missing name are set. Returns the contacts as they were, for Undo (restoreContacts).
 */
export function applyCleanFixes(kept: CleanFix[]): Contact[] {
  const touched = new Set(kept.flatMap((f) => (f.kind === "duplicate" ? [f.contact.id, f.into.id] : [f.contact.id])));
  const originals = getContacts().filter((c) => touched.has(c.id));
  for (const f of kept) {
    if (f.kind === "duplicate") {
      const drop = f.contact;
      updateContacts([f.into.id], (c) => ({
        ...c,
        firstName: c.firstName || drop.firstName,
        lastName: c.lastName || drop.lastName,
        position: c.position || drop.position,
        phone: c.phone || drop.phone,
        tags: normalizeTags([...c.tags, ...drop.tags]),
      }));
      removeContacts([drop.id]);
    } else if (f.kind === "email") updateContacts([f.contact.id], (c) => ({ ...c, email: f.email }));
    else updateContacts([f.contact.id], (c) => ({ ...c, firstName: f.firstName, lastName: f.lastName }));
  }
  return originals;
}

// ---------------------------------------------------------------------------------------------------------------
// This session's last upload: the contacts "Clean this upload" checks. Kept outside Self-upload so the agent knows
// whether there is one from any Leads tab (backend: the last import job of this user).

let sessionUpload: readonly string[] | null = null;
const uploadListeners = new Set<() => void>();

/** Remember the ids the last upload added or updated (null: none, or already cleaned). */
export function rememberUpload(ids: readonly string[] | null) {
  sessionUpload = ids && ids.length ? ids : null;
  uploadListeners.forEach((l) => l());
}

export function readSessionUpload() {
  return sessionUpload;
}

export function useSessionUpload() {
  return useSyncExternalStore(
    (l) => {
      uploadListeners.add(l);
      return () => void uploadListeners.delete(l);
    },
    () => sessionUpload,
    () => null
  );
}

