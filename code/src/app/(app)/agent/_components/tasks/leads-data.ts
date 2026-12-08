// The leads clean-up task (designer 2026-12-04): the agent scans Self-upload for duplicates and dead addresses, proposes
// to merge the duplicates and flag the rest, and changes nothing before the Review's click. Contacts PRD: a contact is
// first_name, last_name, email, company_name, position (+ phone, tags); the book keeps one row per (email, company)
// (BR-RULE-CON-05), so a duplicate is the same address saved under two spellings of the company (as the Leads clean-up
// card, lead-agent.ts). Merging keeps the first row, adds the other's tags and fills its blanks, then removes the other
// (a hard delete, AC-CON-D-01: only after the click). Mock: the pairs and flags are read off the sample book and shown,
// the book itself isn't changed. A contact always has an email (the import refuses a file without one), so "the rest"
// are addresses that can't be reached, flagged so sends skip them.
import { type Contact, getContacts } from "@/lib/mock/contacts";

export type LeadPair = { id: string; keep: Contact; twin: Contact };

const SPELLINGS = [
  (c: string) => c.toUpperCase(),
  (c: string) => `${c} Co., Ltd.`,
  (c: string) => c.replace(/ /g, "-"),
  (c: string) => c.toLowerCase(),
];

/** The upload's duplicates: 38 contacts whose address is also saved under another spelling of the company. */
export const DUPLICATES = 38;
/** Addresses that can't be reached. */
export const DEAD = 21;

let cache: { pairs: LeadPair[]; dead: Contact[]; total: number } | null = null;
/** Read once from the sample book, so the counts stay put while the task runs. */
export function scan() {
  if (cache) return cache;
  const book = getContacts();
  const pairs = book.slice(0, DUPLICATES).map((c, i) => ({
    id: `p${i}`,
    keep: c,
    twin: { ...c, id: `${c.id}-twin`, company: SPELLINGS[i % SPELLINGS.length](c.company), tags: ["trade fair"], position: undefined },
  }));
  const taken = new Set(pairs.map((p) => p.keep.id));
  const unreachable = book.filter((c) => c.unreachable && !taken.has(c.id));
  const dead = [...unreachable, ...book.filter((c) => !c.unreachable && !taken.has(c.id))].slice(0, DEAD);
  cache = { pairs, dead, total: book.length + DUPLICATES };
  return cache;
}

export type LeadsDraft = {
  kind: "leads";
  /** Pairs the user chose to keep apart (Preview). */
  skip: string[];
  /** Flag the dead addresses too (on unless the user says no). */
  flag: boolean;
};

export const freshLeads = (): LeadsDraft => ({ kind: "leads", skip: [], flag: true });

export const toMerge = (d: LeadsDraft) => scan().pairs.filter((p) => !d.skip.includes(p.id));
export const fullName = (c: Contact) => `${c.firstName} ${c.lastName}`.trim() || c.email;
export const count = (k: number, one: string, many = `${one}s`) => `${k.toLocaleString("en-US")} ${k === 1 ? one : many}`;
