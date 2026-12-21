// The leads clean-up task (designer 2026-12-04): the agent scans Self-upload for duplicates and dead addresses, proposes
// to merge the duplicates and flag the rest, and changes nothing before the Review's click. Contacts PRD: a contact is
// first_name, last_name, email, company_name, position (+ phone, tags); the book keeps one row per (email, company)
// (BR-RULE-CON-05), so a duplicate is the same address saved under two spellings of the company (as the Leads clean-up
// card, lead-agent.ts). Merging keeps the first row, adds the other's tags and fills its blanks, then removes the other
// (a hard delete, AC-CON-D-01: only after the click). Mock: the pairs and flags are read off the sample book; the other
// rows aren't in it, so a merge shows in Self-upload as the kept contact with both rows' tags (syncMerges). A contact always has an email (the import refuses a file without one), so "the rest"
// are addresses that can't be reached, flagged so sends skip them.
import { type Contact, getContacts, updateContacts } from "@/lib/mock/contacts";
import type { ExecItem, ItemState } from "./types";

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
  /** Pairs an earlier job merged: not duplicates any more. */
  merged: string[];
};

/** What earlier jobs of this session did to the book. */
const merged = new Set<string>();
let flagged = false;
export const freshLeads = (): LeadsDraft => ({ kind: "leads", skip: [], flag: !flagged, merged: [...merged] });
/** The duplicates this job found. */
export const pairsOf = (d: LeadsDraft) => scan().pairs.filter((p) => !d.merged.includes(p.id));

/** The merge lands in Self-upload pair by pair; the flags at its end, so sends skip them. */
export function syncMerges(d: LeadsDraft, items: ExecItem[], states: Record<string, ItemState>) {
  const now = scan().pairs.filter((p) => states[p.id] === "done" && !merged.has(p.id) && items.some((x) => x.id === p.id));
  for (const p of now) {
    merged.add(p.id);
    updateContacts([p.keep.id], (c) => ({ ...c, tags: [...new Set([...c.tags, ...p.twin.tags])] }));
  }
  if (flagged || !d.flag || items.some((x) => states[x.id] === "queued" || states[x.id] === "running")) return;
  flagged = true;
  updateContacts(scan().dead.map((c) => c.id), (c) => ({ ...c, unreachable: c.unreachable ?? "flagged" }));
}

/** Pairs whose contact was deleted or changed since the scan: left out just before merging. */
export function recheckPairs(d: LeadsDraft, ids: string[]) {
  const book = new Map(getContacts().map((c) => [c.id, c]));
  const gone = scan()
    .pairs.filter((p) => ids.includes(p.id))
    .filter((p) => {
      const c = book.get(p.keep.id);
      return !c || c.email !== p.keep.email || c.company !== p.keep.company;
    })
    .map((p) => p.id);
  if (!gone.length) return null;
  const one = gone.length === 1;
  return { gone, next: { ...d, skip: [...d.skip, ...gone] }, said: `${count(gone.length, "contact")} changed since I looked, so I left ${one ? "that pair" : "those pairs"} out.` };
}

export const toMerge = (d: LeadsDraft) => pairsOf(d).filter((p) => !d.skip.includes(p.id));
export const fullName = (c: Contact) => `${c.firstName} ${c.lastName}`.trim() || c.email;
export const count = (k: number, one: string, many = `${one}s`) => `${k.toLocaleString("en-US")} ${k === 1 ? one : many}`;
