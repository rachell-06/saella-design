import { type Company, companies } from "@/lib/mock/companies";
import { getContacts } from "@/lib/mock/contacts";
import { agentMatches, checkUpload, commonFilters, describeSearch, filtersSummary, readSessionUpload } from "@/lib/mock/lead-agent";
import { hasContact, quoteUnlock, readUnlocked } from "@/lib/mock/unlocks";
import { type RunState, askNext, freshRun, n, push } from "./run-model";

// The Leads session (PATTERNS 9.20): "Run with agent" on a Leads tab starts a new chat in the agent dock, from what the
// tab shows. The user's first message is written from the context ("Help me with the 3 companies I selected"); the
// agent answers in one line and asks which task with the options card (Apollo's AI Assistant). Results come back as
// cards in the chat, not as changes to the table. It is the same run as /agent (one thread, one dock): a run with
// `leads` set and no outreach job. Pure helpers, like run-model.ts; the hook (use-agent-run.ts) does what spends or
// changes data (the unlock, the clean-up).

export type LeadsTab = "find" | "unlocked" | "upload";
export type LeadsTask = "describe" | "email" | "more" | "clean";

/** What the tab showed when the session started: the companies ticked and the companies listed (Unlocked). */
export type LeadsContext = { tab: LeadsTab; selected: string[]; listed: string[] };

export type LeadsSession = {
  ctx: LeadsContext;
  /** The chat's name (the sidebar's live row, the dock's header): the user's first message. */
  title: string;
  /** The agent asked for a description: the next words are read as one. */
  awaiting: "describe" | null;
};

/** One option on the card: a title, one line of what it will do, or (blocked) what it needs first. */
export type LeadsOption = { value: LeadsTask; title: string; detail?: string; blocked?: string; recommended?: boolean };

const byId = new Map(companies.map((c) => [c.id, c]));
const pick = (ids: readonly string[]) => ids.map((id) => byId.get(id)).filter((c): c is Company => !!c);
const many = (k: number, one: string, more = `${one}s`) => `${n(k)} ${k === 1 ? one : more}`;
const companiesWord = (k: number) => many(k, "company", "companies");

/** The tasks each tab offers, its own first: a contacts task makes no sense on the companies tabs and back. */
const TASKS: Record<LeadsTab, LeadsTask[]> = {
  find: ["describe", "email", "more"],
  unlocked: ["email", "more", "describe"],
  upload: ["clean", "describe", "more"],
};

/** The user's first words, from the tab and the selection. */
export function openingAsk(ctx: LeadsContext) {
  const k = ctx.selected.length;
  if (ctx.tab === "upload") return "Help me with my uploaded contacts";
  if (k > 0) return k === 1 ? "Help me with the company I selected" : `Help me with the ${n(k)} companies I selected`;
  if (ctx.tab === "unlocked") return `Help me with my ${n(ctx.listed.length)} unlocked ${ctx.listed.length === 1 ? "company" : "companies"}`;
  return "Help me find leads";
}

/** The agent's one line before the options. */
function openingSay(ctx: LeadsContext) {
  const k = ctx.selected.length;
  if (ctx.tab === "upload") return "Sure. What should I do with your contacts?";
  if (k > 0) return `Sure. What should I do with the **${n(k)}** ${k === 1 ? "company" : "companies"}?`;
  if (ctx.tab === "unlocked") return `Sure. What should I do with your **${n(ctx.listed.length)}** unlocked ${ctx.listed.length === 1 ? "company" : "companies"}?`;
  return "Sure. Where should we start?";
}

/** The group "Find similar companies" reads: the selection or the list on Unlocked, else every unlocked company. */
function similarGroup(ctx: LeadsContext, unlocked: ReadonlySet<string>) {
  if (ctx.tab === "unlocked") return { ids: ctx.selected.length ? ctx.selected : ctx.listed, from: ctx.selected.length ? ("selected" as const) : ("listed" as const) };
  return { ids: [...unlocked], from: "unlocked" as const };
}

/**
 * The options, with numbers where they are known ("Like your 36 unlocked"). A task that can't run yet stays on the card
 * with what it needs instead of what it does. The best fit for the context is Recommended (never a blocked one).
 */
export function leadsOptions(ctx: LeadsContext, unlocked: ReadonlySet<string>, upload: readonly string[] | null): LeadsOption[] {
  const rows: Record<LeadsTask, LeadsOption> = {
    describe: { value: "describe", title: "Find companies from a description", detail: "Say who you're looking for, I'll set the filters" },
    email: (() => {
      const o = { value: "email" as const, title: "Email the selected companies" };
      const sel = pick(ctx.selected);
      if (sel.length === 0) return { ...o, blocked: "Select companies first" };
      const targets = sel.filter(hasContact);
      if (targets.length === 0) return { ...o, blocked: `None of the ${n(sel.length)} has an email` };
      const cost = quoteUnlock(targets, unlocked).cost;
      return { ...o, detail: `${n(sel.length)} selected · ${cost > 0 ? `unlock ${n(cost)}, then New batch` : "open New batch"}` };
    })(),
    more: (() => {
      const o = { value: "more" as const, title: "Find similar companies" };
      const g = similarGroup(ctx, unlocked);
      if (g.ids.length === 0) return { ...o, blocked: "Unlock companies first" };
      return { ...o, detail: g.from === "unlocked" ? `Like your ${n(g.ids.length)} unlocked` : `Like the ${n(g.ids.length)} ${g.from}` };
    })(),
    clean: upload
      ? { value: "clean", title: "Clean this upload", detail: `Duplicates, mistyped emails, missing names · ${many(upload.length, "contact")}` }
      : { value: "clean", title: "Clean this upload", blocked: "Upload contacts first" },
  };
  const list = TASKS[ctx.tab].map((t) => rows[t]);
  const best: LeadsTask =
    ctx.tab === "upload" ? "clean" : ctx.selected.length > 0 ? "email" : ctx.tab === "unlocked" ? "more" : "describe";
  const rec = list.find((o) => o.value === best && !o.blocked) ?? list.find((o) => !o.blocked);
  return list.map((o) => (o === rec ? { ...o, recommended: true } : o));
}

/** A new session: the user's words, the agent's line, and the options card above the composer. */
export function startLeads(ctx: LeadsContext): RunState {
  const title = openingAsk(ctx);
  const st: RunState = { ...freshRun(), mode: "run", startedAt: Date.now(), leads: { ctx, title, awaiting: null } };
  return askNext(push(st, { t: "user", text: title }, { t: "say", text: openingSay(ctx) }), "leads");
}

const say = (s: RunState, text: string) => push(s, { t: "say", text });
const awaiting = (s: RunState, a: LeadsSession["awaiting"]): RunState => (s.leads ? { ...s, leads: { ...s.leads, awaiting: a } } : s);

/** A task picked on the card (or read from the user's words). Its result lands in the thread as a card. */
export function runLeadsTask(st: RunState, task: LeadsTask): RunState {
  const s = awaiting(st, null);
  const ctx = s.leads?.ctx;
  if (!ctx) return s;
  const unlocked = readUnlocked();
  const blocked = leadsOptions(ctx, unlocked, readSessionUpload()).find((o) => o.value === task)?.blocked;
  if (blocked) return askNext(say(s, `${blocked}, then ask me again. Or pick another task.`), "leads");

  // Ready descriptions to pick (designer 2026-11-30: picking the recommended task shouldn't mean typing); own words
  // still work, through "Something else…" or the composer.
  if (task === "describe")
    return askNext(awaiting(say(s, "Who should I look for? Pick one, or tell me in your own words."), "describe"), "leadsWho");

  if (task === "email") {
    const sel = pick(ctx.selected);
    const targets = sel.filter(hasContact);
    const q = quoteUnlock(targets, unlocked);
    const left = sel.length - targets.length;
    const skipped = left > 0 ? ` **${n(left)}** ${left === 1 ? "has" : "have"} no email, so I left ${left === 1 ? "it" : "them"} out.` : "";
    const ids = targets.map((c) => c.id);
    if (q.cost > 0)
      return push(
        s,
        {
          t: "say",
          text: `${q.fresh.length === targets.length ? (targets.length === 1 ? "It's" : `All **${n(targets.length)}** are`) : `**${n(q.fresh.length)}** of the ${companiesWord(targets.length)} ${q.fresh.length === 1 ? "is" : "are"}`} locked. I'll unlock ${q.fresh.length === 1 ? "it" : "them"} first, then you can email ${targets.length === 1 ? "it" : `all **${n(targets.length)}**`} from New batch.${skipped}`,
        },
        { t: "leadsUnlock", ids }
      );
    return push(s, { t: "say", text: `${targets.length === 1 ? "It's" : `All **${n(targets.length)}** are`} unlocked, so you can email them now. Pick a template and a sender in New batch.${skipped}` }, { t: "batch", ids });
  }

  if (task === "more") {
    const g = similarGroup(ctx, unlocked);
    const group = pick(g.ids);
    const f = commonFilters(group);
    const who = g.from === "selected" ? `The **${n(group.length)}** you selected` : g.from === "listed" ? `The **${n(group.length)}** listed` : `Your **${n(group.length)}** unlocked companies`;
    if (!f) return say(s, `${who} have too little in common to search on. Select a closer group and ask me again.`);
    const found = agentMatches(f, unlocked).length;
    return push(
      s,
      { t: "say", text: `${who} mostly share **${filtersSummary(f)}**. I found **${n(found)}** more like them that you haven't unlocked.` },
      { t: "companies", filters: f }
    );
  }

  // Clean this upload: what the last upload added or updated, checked against the whole book.
  const upload = readSessionUpload() ?? [];
  const book = getContacts();
  const ids = new Set(upload);
  const fixes = checkUpload(book.filter((c) => ids.has(c.id)), book);
  if (fixes.length === 0) return say(s, `I checked the **${n(upload.length)}** contacts from your last upload. Nothing needs fixing.`);
  return push(
    s,
    { t: "say", text: `I checked the **${n(upload.length)}** contacts from your last upload and found **${n(fixes.length)}** to fix. Nothing changes until you apply them.` },
    { t: "clean", fixes, upload: [...upload] }
  );
}

/** Descriptions a seller of tiles and ceramics would search for (mock; live: from the workspace's ICP and past
 *  searches). Only those that read as filters and find someone are offered, most matches first. */
const WHO = [
  "hotels in Vietnam with an email",
  "restaurants in Vietnam",
  "construction companies in Vietnam",
  "interior design firms in Vietnam",
  "real estate developers in Vietnam",
  "hotels in Singapore",
  "architecture firms in Singapore",
];

export type WhoOption = { value: string; title: string; detail: string; recommended?: boolean };

/** The ready descriptions for "Who should I look for?": the words, then what they search and how many match. */
export function whoOptions(): WhoOption[] {
  const unlocked = readUnlocked();
  const found = WHO.flatMap((text) => {
    const d = describeSearch(text);
    if (!d.mapped) return [];
    const k = agentMatches(d.filters, unlocked).length;
    return k > 0 ? [{ value: text, title: text[0].toUpperCase() + text.slice(1), detail: `${d.summary} · ${companiesWord(k)}`, k }] : [];
  })
    .sort((a, b) => b.k - a.k)
    .slice(0, 3);
  return found.map((o, i) => ({ value: o.value, title: o.title, detail: o.detail, recommended: i === 0 }));
}

/** A ready description picked on the card. */
export function leadsDescribe(s: RunState, text: string): RunState {
  return describe(s, text);
}

/** A description, read into filters: the companies card, or one line on what to say instead. */
function describe(s: RunState, text: string): RunState {
  const d = describeSearch(text);
  if (!d.mapped)
    return awaiting(say(s, `I couldn't turn that into filters${d.notes.length ? ` (${d.notes.join("; ")})` : ""}. Try an industry, a country or a founding year.`), "describe");
  const found = agentMatches(d.filters, readUnlocked()).length;
  const notes = d.notes.length ? ` ${d.notes.join(". ")}.` : "";
  return push(awaiting(s, null), { t: "say", text: `I searched for **${d.summary}**: **${n(found)}** ${found === 1 ? "company matches" : "companies match"}.${notes}` }, { t: "companies", filters: d.filters, notes: d.notes });
}

/**
 * The user's own words in a Leads session (the card's "Something else…", or the composer), after their bubble is in.
 * Mock: plain keywords pick the task; a sentence that reads as filters is a description; anything else brings the
 * options back.
 */
export function leadsText(s: RunState, text: string): RunState {
  if (!s.leads) return s;
  if (s.leads.awaiting === "describe") return describe(s, text);
  const low = text.toLowerCase();
  const tasks = TASKS[s.leads.ctx.tab];
  const has = (t: LeadsTask) => tasks.includes(t);
  if (has("clean") && /clean|duplicat|typo|mistyp|fix/.test(low)) return runLeadsTask(s, "clean");
  if (has("more") && /similar|like (these|them|my)|more like|lookalike/.test(low)) return runLeadsTask(s, "more");
  if (has("email") && /\b(email|send|write to|reach)\b/.test(low)) return runLeadsTask(s, "email");
  if (describeSearch(text).mapped) return describe(s, text);
  return askNext(say(s, "I can help with one of these. Which one?"), "leads");
}
