import { PAST_TASKS, type PastTask } from "@/lib/mock/agent-run";
import { type Entry, type NewEntry, type RunState, freshRun } from "./run-model";
import type { AgentRun } from "./use-agent-run";

// Past chats (designer 2026-12-01), opened as chats of their own (history-menu PastThread): from the dock's history menu or the /agent task list, in place
// of the live run, which goes on untouched. Mock: a few earlier chats get a transcript, built only from entries that
// carry their own data (no `at`, so nothing streams in again); the others still say "Not in this preview."
// Backend: the task's stored messages (PRD-03 AC-AG-T-01/02).

/** Every past chat, newest first: the order of the /agent Chats list and the history menu. */
export const RECENT_CHATS: PastTask[] = [...PAST_TASKS].sort((a, b) => a.daysAgo - b.daysAgo).flatMap((g) => g.tasks);

const chat = (...entries: NewEntry[]): RunState => ({
  ...freshRun(),
  mode: "run",
  // Ids below zero: words sent in the chat get the app's next ids (push), which start at 1, so they never clash.
  feed: entries.map((e, i) => ({ ...e, id: i - 1000 }) as Entry),
});

const TRANSCRIPTS: Record<string, RunState> = {
  c1: chat(
    { t: "user", text: "Send the 2027 price list to our distributors" },
    {
      t: "say",
      text: "Done. The 2027 price list went out to **126** distributors in Spring price list. **123** were delivered and **3** bounced.\n\nWhen someone asks for a quote, I'll tell you here.",
    },
    {
      t: "pageCard",
      table: {
        title: "Spring price list · first email",
        meta: "Rates of delivered",
        columns: ["Sent", "Delivered", "Open", "Reply"],
        rows: [["126", "123", "41.5%", "4.1%"]],
      },
      link: { label: "Open Campaigns", href: "/campaigns" },
    }
  ),
  c2: chat(
    { t: "user", text: "Find resorts in Phu Quoc" },
    { t: "say", text: "I searched for **hotels and resorts in Vietnam with an email**." },
    { t: "companies", filters: { country: "VN", isic: ["5510"], quality: ["email"] }, notes: ["No city filter: used Vietnam for Phu Quoc"] },
    { t: "user", text: "Email the 6 resorts I saved last week" },
    { t: "leadsUnlock", ids: ["co241", "co242", "co244", "co245", "co247", "co248"], outcome: "yes", unlocked: 4, cost: 4 },
    { t: "say", text: "All **6** are unlocked, so you can email them now. Pick a template and a sender in New batch." },
    { t: "batch", ids: ["co241", "co242", "co244", "co245", "co247", "co248"] }
  ),
  c3: chat(
    { t: "user", text: "Draft the intro email for the Phu Quoc resorts" },
    {
      t: "say",
      text: "Here's a first draft.\n\n**Subject:** Tiles for the villa refit\n\nHi Anna, I saw your resort is redoing its guest villas. I'm Linh from Northwind Ceramics. We make glazed wall and floor tiles in Bat Trang, and our Song Hong range holds up well in humid places like Phu Quoc. It comes in eight glazes, from 280,000 VND per m².\n\nIf it helps your team choose, I can send samples of the sand and stone glazes for free.\n\nLinh Tran\nNorthwind Ceramics",
    },
    { t: "user", text: "Make it shorter" },
    {
      t: "say",
      text: "Shorter version:\n\n**Subject:** Tiles for the villa refit\n\nHi Anna, I saw your resort is redoing its guest villas. Our Song Hong tiles hold up well in humid places, from 280,000 VND per m². I can send samples of the sand and stone glazes for free.\n\nLinh Tran\nNorthwind Ceramics",
    }
  ),
  r2: chat(
    { t: "user", text: "Find architecture firms in Singapore" },
    { t: "say", text: "I searched for **architecture firms in Singapore with an email**." },
    { t: "companies", filters: { country: "SG", isic: ["7110"], quality: ["email"] } }
  ),
};

/** A past chat's transcript, if this preview has one. */
export const pastChat = (id: string): RunState | undefined => TRANSCRIPTS[id];
export const pastTask = (id: string): PastTask | undefined => RECENT_CHATS.find((t) => t.id === id);

/** The run as a past chat: its transcript, every action off (nothing in it can change anything). */
export function readOnlyRun(run: AgentRun, s: RunState): AgentRun {
  const off = Object.fromEntries(Object.entries(run).map(([k, v]) => [k, typeof v === "function" ? () => {} : v]));
  return { ...(off as unknown as AgentRun), s };
}
