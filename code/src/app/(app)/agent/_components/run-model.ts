import {
  type Alternative,
  type Demo,
  FALLBACK_ALTERNATIVES,
  FIRST_REPLY,
  LEAD_ROWS,
  MORE_REPLIES,
  NEXT_BATCH,
  OUT_OF_SCOPE,
  SCOPES,
  SEND_AT,
  SEND_LIMIT,
  STARRED,
  TASK_TITLE,
  WITH_EMAIL,
  type ListRow,
  type Scope,
  type ScopeKey,
} from "@/lib/mock/agent-run";
import type { AgentFilters, CleanFix } from "@/lib/mock/lead-agent";
import type { Contact } from "@/lib/mock/contacts";
import type { SetupStepKey } from "@/lib/mock/setup-progress";
import { type Brief, isTiles } from "./brief";
import type { LeadsSession } from "./leads-session";
import type { AnswerDoc, AnswerLink, AnswerTable, PageFollow, PageSession } from "./page-answers";
import { listCounts, scopeRows } from "./list-edits";
import { taskDef } from "./tasks";
import { taskBusy, taskWaits } from "./tasks/engine";
import type { ExecItem, ItemState, TaskDraft, TaskState } from "./tasks/types";

// The scripted run behind /agent: plain state plus pure helpers, so the screen only renders and the hook only ticks.
// Five steps (PATTERNS 9.19, storyboard after the 2026-12-02 meeting): 1 the user says what they sell and to whom (one
// follow-up only if who or where is missing); 2 the agent searches and proposes how to sell it as one Plan card; 3 it
// writes the emails and shows email 1 as one recipient gets it, the only gate (credits are charged when the user sends);
// 4 it reports back against the goal (replies), each update a short message, one button only when the user must act;
// 5 after the reply it sums up what it learned and offers the next batch, which repeats step 3. One decision at a time,
// one primary button. The mailbox and send-limit demos (`?demo=`, lib/mock/agent-run) arrive inside steps 3 and 4.

export type Edit = "short" | "price";
/** An object the agent made, opened in full in the result modal ("See list", "Edit email", "Details"). */
export type CardKind = "list" | "emails" | "campaign" | "results";
/** The object a say line points to, so a turn that changes something never ends in prose only. */
export type Points = "emails";
/** One row under an out-of-scope answer: a real page, or the sample job before one starts. */
export type AltRow = ({ kind: "link" } & Alternative) | { kind: "job"; text: string };

/** The questions: the one follow-up of step 1 when who or where is missing (`brief`); in a Leads session
 *  (leads-session.ts) which task (`leads`) and which companies to look for (`leadsWho`). Options are ↳ rows under the
 *  agent's words (choice-card ChoiceRows); the composer takes any other answer. */
/** `post`: "New post with agent" asked what to post (designer 2026-12-09); the answer starts the social task. */
export type Ask = "brief" | "leads" | "leadsWho" | "task" | "post";
/** A piece of work between two stops: one line in the thread, live while it runs, one result line once done. */
export type WorkKey = "find" | "write" | "send";
/** Where the conversation waits: the plan (step 2), the review (step 3), the agent's updates coming in (step 4), a
 *  reply that needs the user, the next batch (step 5), or nothing more for now. */
export type Step = "plan" | "review" | "report" | "reply" | "wrap" | "done";
/** What the user changed on the plan by typing ("only 4–5 star", "start with 20", "start in Nha Trang"). */
export type PlanEdit = { stars: boolean; first: number; city: string | null };
/** An update of step 4: muted info, a message that needs the user (one button), or a done line. */
export type UpdateTone = "info" | "action" | "success";

export type Entry =
  | { id: number; t: "user"; text: string; at?: number }
  /** An answered choice: the user's bubble, plain text like a typed message. */
  | { id: number; t: "picked"; text: string; at?: number }
  /** The agent's words; `at` is when it said them (the hover row's "2 min ago"). Paragraphs split on a blank line. */
  // `rich`: a free-form answer (a page answer), drawn with bold, headings and bullets (rich-text.tsx).
  | { id: number; t: "say"; text: string; rich?: boolean; undo?: Edit; undone?: boolean; points?: Points; at?: number }
  /** `result` is set once the work is done: the one line that stays. `at` / `doneAt` time the folded "Searched for 7s". */
  | { id: number; t: "work"; key: WorkKey; result?: string; at?: number; doneAt?: number }
  /** The Plan card of step 2: `ok` once approved, `changed` when a newer plan replaced it; `edit` keeps the plan as it
   *  was decided, so its collapsed box reads the same after a later change. */
  | { id: number; t: "plan"; outcome?: "ok" | "changed"; edit?: PlanEdit; at?: number }
  /** The review of email 1 before batch `batch` goes out (step 3), `sent` once approved. */
  | { id: number; t: "review"; batch: number; outcome?: "sent"; at?: number }
  /** An update of step 4, with its small time label ("Tue 17:00"). `lead` is the bold start of an action message;
   *  `details` links the results; `reply` carries the Review reply button. */
  | { id: number; t: "update"; tone: UpdateTone; time: string; text: string; lead?: string; details?: boolean; reply?: boolean; email?: { step: number; meta: string }; at?: number }
  /** The reply the agent drafted, opened from "Review reply". */
  | { id: number; t: "reply"; at?: number }
  /** The next batch, offered at the end of step 5. */
  | { id: number; t: "next"; outcome?: "yes" | "no"; at?: number }
  | { id: number; t: "oos"; text: string; rows: AltRow[]; at?: number }
  /** The send paused on an error (mailbox demo); `fixed` once reconnected. */
  | { id: number; t: "halt"; fixed?: boolean }
  // ---- a Leads session's cards (leads-session.ts, leads-cards.tsx) ----
  /** Companies the agent found for these filters, with the way into Find companies. */
  | { id: number; t: "companies"; filters: AgentFilters; notes?: string[]; at?: number }
  /** Unlock the locked ones of these companies before emailing them: asked first, with the cost (PATTERNS 9.18). */
  | { id: number; t: "leadsUnlock"; ids: string[]; outcome?: "yes" | "no"; unlocked?: number; cost?: number; at?: number }
  /** Companies ready to email: the hand-off to New batch with them picked. */
  | { id: number; t: "batch"; ids: string[]; at?: number }
  /** The clean-up the agent proposes for the last upload; `originals` keep what Undo puts back. */
  | {
      id: number;
      t: "clean";
      fixes: CleanFix[];
      upload: string[];
      outcome?: "applied" | "skipped" | "undone";
      applied?: number;
      originals?: Contact[];
      at?: number;
    }
  // ---- the Getting started chat (guide.ts, guide-card.tsx) ----
  /** Its question as a card: the greeting's route and two paths (no `step`), one setup step with its action and Skip
   *  for now, or step 1 by the website (`kind`: which site, then the draft read from `site`). `outcome` once answered
   *  (`website`: a step card left for the website path); `live` on the one card still waiting. */
  | {
      id: number;
      t: "guide";
      step?: SetupStepKey;
      kind?: "site" | "draft" | "matches" | "email" | "dns" | "batch";
      site?: string;
      /** Step 5's path (`dns`, and the step card it answered): the user adds the records, or they went to IT (`to`). */
      via?: "self" | "it";
      to?: string;
      outcome?: "yes" | "checklist" | "done" | "skipped" | "open" | "website" | "saved" | "edit" | "answered" | "written";
      live?: boolean;
      at?: number;
    }
  // ---- a page answer's card (page-answers.ts): a small table and/or the way to the page ----
  | { id: number; t: "pageCard"; table?: AnswerTable; doc?: AnswerDoc; link?: AnswerLink; at?: number }
  /** The answer's follow-ups (Gemini): shown on the latest answer only; a proposal's question stays once answered. */
  | ({ id: number; t: "pageFollow"; at?: number } & PageFollow)
  // ---- a task of another type (social, inbox, leads; tasks/engine.ts), drawn by the shared thread parts ----
  /** Reading the ask before the Plan: a row per step. */
  | { id: number; t: "tthink"; steps: string[]; result: string; step: number; doneAt?: number; stopped?: boolean; at?: number }
  /** The Plan as proposed (its own copy of the draft: a typed change makes a new Plan). */
  | { id: number; t: "tplan"; snap: TaskDraft; outcome?: "ok" | "changed"; at?: number }
  /** The steps after Start; `snap` freezes them once the task went out. */
  | { id: number; t: "tsteps"; step: number; doneAt?: number; stopped?: boolean; snap?: TaskDraft; at?: number }
  /** The Review, the only gate; `snap` is the draft as it was sent (or as it was before a typed change). */
  | { id: number; t: "treview"; snap?: TaskDraft; outcome?: "sent" | "changed"; at?: number }
  /** Carrying it out item by item; `when` once scheduled instead; `fail` is the item that fails once (mock). */
  | {
      id: number;
      t: "texec";
      snap: TaskDraft;
      items: ExecItem[];
      states: Record<string, ItemState>;
      retrying: string[];
      when?: string;
      fail?: string;
      at?: number;
    };

export type RunState = {
  mode: "start" | "run";
  /** The outreach job has started; false while the thread only holds out-of-scope asks. */
  job: boolean;
  feed: Entry[];
  /** What the user sells, to whom and where (step 1, brief.ts). */
  brief: Brief | null;
  scope: ScopeKey;
  /** The plan as the user changed it. */
  edit: PlanEdit;
  /** The question open, if any: its options show under the agent's words. */
  ask: Ask | null;
  /** The work running now, if any. */
  work: WorkKey | null;
  /** Where the conversation waits, if anywhere. */
  step: Step | null;
  stopped: boolean;
  /** Live counters of each kind of work. `sent` counts every email 1 sent so far, across batches. */
  found: number;
  checked: number;
  write: number;
  sent: number;
  startedAt: number;
  /** The emails exist (written): from then on the chat sits under the campaign in the task list. */
  campaign: boolean;
  /** The batch being written, reviewed or sent: 1, then 2. */
  batch: number;
  /** The batches sent so far, their sizes. */
  sizes: number[];
  /** The next update of step 4 for this batch. */
  beat: number;
  /** Replies so far: the goal tracker counts them. */
  replies: number;
  replyDraft: boolean;
  replySent: boolean;
  credits: number;
  short: boolean;
  noPrice: boolean;
  tested: boolean;
  /** The non-happy path this run plays, from `?demo=` when the job started. */
  demo: Demo | null;
  /** The send is paused on an error that retrying won't fix (mailbox demo). */
  halt: "mailbox" | null;
  /** The mailbox was reconnected once: the send runs to the end. */
  mailboxFixed: boolean;
  /** Emails past today's send limit, queued for tomorrow morning (limit demo). */
  deferred: number;
  /** A Leads session ("Run with agent" on a Leads tab), not the outreach job. */
  leads: LeadsSession | null;
  /** A question about the page beside the dock (page-answers.ts), not the outreach job. */
  page: PageSession | null;
  /** A task of another type (social, inbox, leads), run by tasks/engine.ts. */
  task: TaskState | null;
};

export const FIRST_BATCH = 50;

export const freshRun = (): RunState => ({
  mode: "start",
  job: false,
  feed: [],
  brief: null,
  scope: "dn",
  edit: { stars: false, first: FIRST_BATCH, city: null },
  ask: null,
  work: null,
  step: null,
  stopped: false,
  found: 0,
  checked: 0,
  write: 0,
  sent: 0,
  startedAt: 0,
  campaign: false,
  batch: 0,
  sizes: [],
  beat: 0,
  replies: 0,
  replyDraft: false,
  replySent: false,
  credits: 0,
  short: false,
  noPrice: false,
  tested: false,
  demo: null,
  halt: null,
  mailboxFixed: false,
  deferred: 0,
  leads: null,
  page: null,
  task: null,
});

export const n = (v: number) => v.toLocaleString("en-US");
const upper = (t: string) => t[0].toUpperCase() + t.slice(1);
const lower = (t: string) => t[0].toLowerCase() + t.slice(1);

/** The chat's name in the dock, on /agent and in the sidebar: the task's, the outreach job's, the Leads session's first
 *  ask, or the page question asked. */
export const threadTitle = (s: RunState): string | undefined =>
  s.task
    ? taskDef(s.task.kind).title(s.task.draft)
    : s.job
      ? s.brief && s.brief.target && !isTiles(s.brief)
        ? `Sell ${lower(s.brief.product)} to ${s.brief.target}`
        : TASK_TITLE
      : (s.leads?.title ?? s.page?.title ?? undefined);

/** The kind of task this chat runs, for its icon in Recents. */
export const threadKind = (s: RunState) => (s.task ? s.task.kind : s.job ? ("outreach" as const) : ("chat" as const));

export const scopeOf = (s: RunState): Scope => SCOPES[s.scope];
/** Who the user sells to, plural ("hotels"). */
export const target = (s: RunState) => s.brief?.target ?? "hotels";
const tiles = (s: RunState) => !s.brief || isTiles(s.brief);
/** The area as the plan names it. */
export const areaOf = (s: RunState) => s.brief?.area ?? scopeOf(s).area;
/** Where the first batch starts: the city typed at the plan, else the first place of the area. */
export const startCity = (s: RunState) => s.edit.city ?? areaOf(s).replace(/^the\s+/i, "").split(/\s*&\s*|\s+and\s+/)[0];

/** How many get email 1 in batch `b` (the current one by default). */
export const batchSize = (s: RunState, b = s.batch) => (b <= 1 ? s.edit.first : NEXT_BATCH.size);
export const recipients = (s: RunState) => batchSize(s);
/** Emails sent in the batches before the current one. */
export const sentBefore = (s: RunState) => s.sizes.slice(0, Math.max(0, s.batch - 1)).reduce((a, b) => a + b, 0);
/** The credits a batch costs: 1 a hotel, its email unlocked when the user sends (PATTERNS 9.18; sending is free). */
export const batchCost = (s: RunState, b = s.batch) => batchSize(s, b);

/**
 * Who gets batch `b`, in order (the review card flips through them): the first batch from the start city (only the
 * 4–5 star ones when asked; mock: every third), the next one the beachfront hotels left.
 */
export function batchRows(s: RunState, b = s.batch): ListRow[] {
  const rows = scopeRows(scopeOf(s));
  const starred = rows.filter((r, i) => !s.edit.stars || i % 2 === 0);
  const inCity = starred.filter((r) => r.city === startCity(s));
  const pool = inCity.length >= batchSize(s, 1) ? inCity : starred;
  const first = pool.slice(0, batchSize(s, 1));
  if (b <= 1) return first;
  const taken = new Set(first.map((r) => r.id));
  const left = rows.filter((r) => !taken.has(r.id));
  const beach = (r: ListRow) => (/beach|ocean|bay|my khe|bai /i.test(r.name) ? 0 : 1);
  return [...left].sort((x, y) => beach(x) - beach(y)).slice(0, NEXT_BATCH.size);
}

/** What the agent saw so far: every email 1 sent, how many bounced, opened and replied. Rates by rateKpi (PATTERNS 9.7). */
export function stats(s: RunState) {
  const sent = s.sent;
  const bounced = Math.round(sent * 0.08);
  const delivered = sent - bounced;
  return { sent, bounced, delivered, opened: Math.round(delivered * 0.67), clicked: Math.round(delivered * 0.13), replied: s.replies };
}
/** Something has gone out: the results exist. */
export const resultsIn = (s: RunState) => s.sizes.length > 0;

// ---------- the plan (step 2) ----------

/** The agent's case for how to sell it: the bubble above the Plan card. */
export function planSay(s: RunState) {
  if (tiles(s))
    return "Here's how I'd sell it. Hotels renovate rooms in low season and care about tiles that survive sea air, so I'd lead with that.";
  const b = s.brief!;
  return `Here's how I'd sell it. ${upper(target(s))} try a new supplier when it costs them nothing to test, so I'd lead with a free sample of ${lower(b.product)}.`;
}

/** The Plan card's rows: who, where to start, the pitch (the cost and the rhythm are in the card). */
export function planRows(s: RunState) {
  const t = target(s);
  const total = s.edit.stars ? STARRED[s.scope] : listCounts(s.startedAt, scopeOf(s), false).total;
  const star = s.edit.stars ? "4–5 star " : "";
  const kind = s.edit.stars ? "4–5 star " : tiles(s) ? "boutique " : "";
  return {
    who: `${n(total)} ${star}${t} in ${areaOf(s)} with an email`,
    start: `The ${n(s.edit.first)} ${kind}${t} in ${startCity(s)} first`,
    pitch: tiles(s) ? "Tiles that don't stain or fade in sea air, with free samples before low season" : `A free sample of ${lower(s.brief!.product)}, then one clear reason to switch`,
  };
}

/** The composer's hint while the Plan waits ("Change something" puts the cursor there). */
export const PLAN_HINT = "Tell me what to change, e.g. only 4–5 star, or start with 20";

/** A change typed at the plan, read for the mock ("only 4–5 star", "start with 20", "start in Nha Trang"); null when
 *  the words change nothing the plan can show. */
export function planChange(s: RunState, text: string): { edit: PlanEdit; said: string } | null {
  const edit = { ...s.edit };
  const said: string[] = [];
  if (/\b(4|5|four|five)\b[^.]*\bstars?\b|luxury|high.?end|upscale/i.test(text) && !s.edit.stars) {
    edit.stars = true;
    said.push(`only 4–5 star ${target(s)}`);
  }
  const plain = text.replace(/\b\d\s*[–-]?\s*\d?\s*stars?\b/gi, "");
  const k = plain.match(/\b(?:start|begin|first|only|batch|with)\D{0,12}?(\d{1,3})\b|\b(\d{1,3})\s*(?:first|to start|at first)\b/i);
  const first = k ? Math.min(100, Math.max(5, Number(k[1] ?? k[2]))) : null;
  if (first && first !== s.edit.first) {
    edit.first = first;
    said.push(`starting with ${first}`);
  }
  const city = /nha trang/i.test(text) ? "Nha Trang" : /da nang/i.test(text) ? "Da Nang" : null;
  if (city && city !== startCity(s)) {
    edit.city = city;
    said.push(`starting in ${city}`);
  }
  return said.length ? { edit, said: said.join(", ") } : null;
}

// ---------- the work ----------

// Each piece of work takes a few seconds with live counts, so the user sees it happen; slow enough to follow.
export const ROW_MS = 220;
export const CHECK_MS = 180;
export const WRITE_MS = 150;
export const SEND_MS = 280;
const SEND_STEP = 5;
const WRITE_TICKS = 18;
/** The pause between two updates of step 4: the days between them, played fast. */
export const BEAT_MS = 2600;

const ROWS = LEAD_ROWS.length;
/** Finding first, then checking each email. */
export const checking = (s: RunState) => s.found >= ROWS;

export const running = (s: RunState) => s.mode === "run" && ((s.work !== null && !s.stopped && !s.halt) || taskBusy(s.task));
/** Waiting at a card that needs the user's OK: the plan, the review, the next batch (a task's Plan or Review). */
export const waitingOk = (s: RunState) =>
  s.mode === "run" && (s.task ? taskWaits(s.task) : !s.work && (s.step === "plan" || s.step === "review" || s.step === "wrap"));

/** The composer's hint at each stop: what can be typed to change the card waiting, or any answer. */
export function composerHint(s: RunState) {
  const hint = (h: string | ((d: TaskDraft) => string), d: TaskDraft) => (typeof h === "string" ? h : h(d));
  if (s.task && !s.task.ask && s.task.phase === "plan") return hint(taskDef(s.task.kind).planHint, s.task.draft);
  if (s.task && s.task.phase === "review") return hint(taskDef(s.task.kind).reviewHint, s.task.draft);
  if (!s.task && s.step === "plan" && !s.work) return PLAN_HINT;
  if (s.ask === "post") return "Describe your post…";
  if (s.ask || waitingOk(s)) return "Or tell me what you want…";
  return s.leads?.awaiting ? "Type your answer" : "Ask anything";
}
export const needsYou = (s: RunState) => s.mode === "run" && (s.ask !== null || s.halt !== null || waitingOk(s) || s.step === "reply");

/** Sends left today on the sender's domain (limit demo, first batch only); unlimited otherwise. */
const sendsLeftToday = (s: RunState) => (s.demo === "limit" && s.batch === 1 ? Math.max(0, SEND_LIMIT.cap - SEND_LIMIT.usedToday) : Infinity);
/** Where the mailbox drops in the mailbox demo: past halfway through the first send. */
const mailboxDropAt = (s: RunState) => (s.demo === "mailbox" && s.batch === 1 && !s.mailboxFixed ? sentBefore(s) + Math.round(batchSize(s) * 0.6) : Infinity);

/** The running line: what the agent is doing and the live count ("Searching the registry", "Found 127 of about 254"). */
export function liveLabel(s: RunState): { label: string; count?: string } {
  const sc = scopeOf(s);
  if (s.work === "find") {
    if (!checking(s)) return { label: "Searching the registry", count: `Found ${n(Math.round((sc.found * s.found) / ROWS))} of about ${n(sc.found)}` };
    const withEmail = LEAD_ROWS.slice(0, s.checked).filter((r) => r.email !== "none").length;
    return { label: "Checking emails", count: `${n(Math.round((sc.email * withEmail) / WITH_EMAIL.length))} with email` };
  }
  if (s.work === "write") {
    const i = Math.min(2, Math.floor(s.write / (WRITE_TICKS / 3)));
    return { label: `Writing email ${i + 1}`, count: `${i + 1} of 3` };
  }
  if (s.work === "send") return { label: "Sending email 1", count: `${n(s.sent - sentBefore(s))} of ${n(batchSize(s))}` };
  return { label: "" };
}

/** The wait before the running work's next tick. */
export function tickMs(s: RunState) {
  if (s.work === "find") return checking(s) ? CHECK_MS : ROW_MS;
  if (s.work === "write") return WRITE_MS;
  return SEND_MS;
}

export const duration = (ms: number) => (ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`);

let entryId = 0;
/** An entry before it gets its id (distributes over the union, so each kind keeps its own fields). */
export type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, "id"> : never) : never;

export function push(s: RunState, ...entries: NewEntry[]): RunState {
  const at = Date.now();
  return { ...s, feed: [...s.feed, ...entries.map((e) => ({ ...e, id: ++entryId, at }) as Entry)] };
}

/** Opens a question: the say line just pushed asks it, its options show under it. */
export const askNext = (s: RunState, ask: Ask): RunState => ({ ...s, ask });

/** Starts a piece of work: its live line comes in at the end of the thread. */
export const startWork = (s: RunState, key: WorkKey): RunState => push({ ...s, work: key, step: null, stopped: false }, { t: "work", key });

/** The work is done: its line keeps one result, "✓ Searched the registry · Found 254 hotels, 214 with email". */
function finishWork(s: RunState, result: string): RunState {
  const i = s.feed.findLastIndex((e) => e.t === "work");
  const doneAt = Date.now();
  return { ...s, work: null, feed: s.feed.map((e, j) => (j === i && e.t === "work" ? { ...e, result, doneAt } : e)) };
}

/** The verb of the folded work log (Apollo's "Hustled for 6 seconds", in plain words): "Searched for 7s". */
export const WORK_VERB: Record<WorkKey, string> = { find: "Searched", write: "Wrote", send: "Worked" };

/**
 * What a piece of work drew on, in the Sources section of the work modal (Grok, 2026-12-02). The send unlocks the
 * batch's emails, so it draws on the unlock and the credits too. Backend: the tool calls of that step (PRD-03
 * AC-AG-S-01..05), by their user-facing names.
 */
export function workTools(_s: RunState, key: WorkKey): string[] {
  if (key === "find") return ["Company registry", "Email check"];
  if (key === "write") return ["Company settings", "Agent instructions"];
  return ["Email unlock", "Credits", "Campaigns", "Sender mailbox"];
}

/** "7s", "1m 5s": how long a piece of work took, for its folded line. */
export const workTime = (ms: number) => {
  const sec = Math.max(1, Math.round(ms / 1000));
  return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`;
};

/** The working notes inside the work modal, one per phase ("Searching the registry for hotels in Da Nang"), and the
 *  phase running now (`at`; all done once the work has its result). */
export function workPhases(s: RunState, key: WorkKey): { phases: string[]; at: number } {
  const t = target(s);
  if (key === "find") return { phases: [`Searching the registry for ${t} in ${areaOf(s)}`, "Checking which ones have an email"], at: checking(s) ? 1 : 0 };
  if (key === "write")
    return {
      phases: [`Writing email 1 for every ${t.replace(/s$/, "")}`, "Writing email 2 for those who don't open", "Writing email 3 for those who open but don't reply"],
      at: Math.min(2, Math.floor(s.write / (WRITE_TICKS / 3))),
    };
  return { phases: [`Unlocking ${n(batchSize(s))} emails`, `Sending email 1 to ${n(batchSize(s))} ${t}`], at: 1 };
}

// ---------- the review (step 3) ----------

/** The bubble above the review's buttons says all the user needs (designer 2026-12-02): who, that each one is
 *  personal, when it goes. The email itself is a click away (Preview, the modal). */
export function reviewSay(s: RunState) {
  const at = SEND_AT[Math.min(s.batch, SEND_AT.length) - 1];
  const who = `${n(batchSize(s))} ${target(s)}`;
  if (s.batch > 1) return `Email 1 for the next ${who} is ready, with subject line B. It goes out ${at}.`;
  return `Email 1 is ready for ${who}, each with its own name and contact. It goes out ${at}.`;
}

/** Writing is done: the review of email 1 for the batch, the only gate before sending. */
export const toReview = (s: RunState): RunState =>
  push({ ...s, campaign: true, step: "review" }, { t: "say", text: reviewSay(s) }, { t: "review", batch: s.batch });

// ---------- the updates (step 4) and the next batch (step 5) ----------

const update = (s: RunState, tone: UpdateTone, time: string, text: string, more: { lead?: string; details?: boolean; reply?: boolean; email?: { step: number; meta: string } } = {}) =>
  push(s, { t: "update", tone, time, text, ...more });

/** The first update's numbers, in one sentence each: sent, opened, bounced (and that the agent took them off). */
function statsLine(s: RunState) {
  const x = stats(s);
  const bounced = x.bounced ? ` ${n(x.bounced)} addresses bounced, I took them off the list.` : "";
  return `${n(x.sent)} sent. ${n(x.opened)} opened so far.${bounced}`;
}

/** The agent's case for the next batch: the bubble above the Next card. */
export function wrapSay(s: RunState) {
  const learnt = tiles(s) ? "Hotels near the beach answered most." : `Smaller ${target(s)} answered most.`;
  return `First batch is done: ${n(s.replies)} replies from ${n(batchSize(s, 1))} ${target(s)}. ${learnt} Want me to do the next ${n(NEXT_BATCH.size)}, starting with ${nextWho(s).replace(/ \w+$/, " ones")}?`;
}
/** Who the next batch goes to. */
export const nextWho = (s: RunState) => (tiles(s) ? NEXT_BATCH.who : `smaller ${target(s)}`);

/** Step 4's updates for the batch just sent, one per beat; the hook plays them on a timer while `step` is "report". */
function script(s: RunState): ((st: RunState) => RunState)[] {
  if (s.batch > 1)
    return [
      (st) =>
        update(
          { ...st, step: "done" },
          "info",
          "Mon 17:00",
          `${n(batchSize(st))} more sent, to ${nextWho(st)}. ${n(Math.round(batchSize(st) * 0.58))} opened so far. I'll tell you as soon as one replies.`
        ),
    ];
  const limit: ((st: RunState) => RunState)[] = s.deferred
    ? [
        (st) =>
          update(st, "info", "Tue 17:00", `${n(st.sent)} went out today: that's the daily limit on ${SEND_LIMIT.domain}. The other ${n(st.deferred)} go out ${SEND_LIMIT.resets}, nothing to do.`),
        (st) => {
          const all = { ...st, sent: st.sent + st.deferred, deferred: 0 };
          return update(all, "info", "Wed 7:00", `The other ${n(st.deferred)} went out this morning. ${statsLine(all)}`, { details: true });
        },
      ]
    : [(st) => update(st, "info", "Tue 17:00", statsLine(st), { details: true })];
  return [
    ...limit,
    (st) =>
      update({ ...st, replies: 1, step: "reply" }, "action", FIRST_REPLY.after, "they want samples for 40 rooms. I drafted an answer.", {
        lead: `${FIRST_REPLY.company} replied`,
        reply: true,
      }),
    // Each follow-up that goes out says so with its box, so the email it sent can be read again (designer 2026-12-02).
    (st) => {
      const x = stats(st);
      const to = x.delivered - x.opened;
      return update(
        { ...st, replies: 1 + MORE_REPLIES.length },
        "info",
        "Fri 9:00",
        `Email 2 went to the ${n(to)} that hadn't opened. ${MORE_REPLIES.length} more replies came in, from ${MORE_REPLIES.join(" and ")}. They're in your inbox.`,
        { email: { step: 2, meta: `${n(to)} ${target(st)} · Fri 9:00` } }
      );
    },
    (st) => {
      const x = stats(st);
      const to = Math.max(0, x.opened - st.replies);
      return update(st, "info", "Mon 9:00", `Email 3 went to the ${n(to)} that opened but haven't replied yet.`, {
        email: { step: 3, meta: `${n(to)} ${target(st)} · Mon 9:00` },
      });
    },
    (st) => push({ ...st, step: "wrap" }, { t: "say", text: wrapSay(st) }, { t: "next" }),
  ];
}

/** One beat of step 4: the next update for this batch (nothing while a reply waits for the user). */
export function beat(s: RunState): RunState {
  if (s.step !== "report") return s;
  const f = script(s)[s.beat];
  return f ? f({ ...s, beat: s.beat + 1 }) : { ...s, step: "done" };
}

/** One tick of the running work. Returns the next state; when the work is complete, reports it and moves on. */
export function tick(s: RunState): RunState {
  if (!running(s)) return s;
  const sc = scopeOf(s);
  if (s.work === "find") {
    if (!checking(s)) return { ...s, found: s.found + 1 };
    const next = { ...s, checked: s.checked + 1 };
    if (next.checked < ROWS) return next;
    // Found and checked: the agent's case for how to sell it, then the Plan card.
    const st = finishWork(next, `Searched the registry · Found ${n(sc.found)} ${target(s)}, ${n(sc.email)} with email`);
    return push({ ...st, step: "plan" }, { t: "say", text: planSay(st) }, { t: "plan" });
  }
  if (s.work === "write") {
    const next = { ...s, write: s.write + 1 };
    if (next.write < WRITE_TICKS) return next;
    return toReview(finishWork(next, "Wrote 3 emails"));
  }
  if (s.work === "send") {
    const size = batchSize(s);
    const end = sentBefore(s) + size;
    // The daily limit is a wall the send stops at (limit demo); the rest are queued, not failed.
    const wall = Math.min(end, sentBefore(s) + sendsLeftToday(s));
    const drop = mailboxDropAt(s);
    const next = { ...s, sent: Math.min(wall, drop, s.sent + SEND_STEP) };
    // The mailbox disconnects (mailbox demo): the send pauses where it is, nothing is lost, only reconnecting helps.
    if (next.sent >= drop) return push({ ...next, halt: "mailbox" }, { t: "say", text: "I lost the connection to your mailbox, so I've paused the send." }, { t: "halt" });
    if (next.sent < wall) return next;
    const left = end - next.sent;
    const result = left
      ? `Sent email 1 to ${n(size - left)} of ${n(size)} · ${n(left)} queued for tomorrow`
      : `Sent email 1 to ${n(size)} ${target(s)}`;
    // Sent: the goal tracker shows, and the agent's updates come in (step 4).
    return finishWork({ ...next, deferred: left, sizes: [...s.sizes, size], step: "report", beat: 0 }, result);
  }
  return s;
}

// ---------- requests the platform can't do ----------

/** Out-of-scope rule for the typed words, or undefined when Saella can do it (simple and deterministic for the mock). */
export const outOfScope = (text: string) => OUT_OF_SCOPE.find((r) => r.match.test(text));

/**
 * The agent's answer to an out-of-scope ask: one line, then 2–3 rows it can do (Unify's ↳ list): the closest real
 * page first, the sample job before one starts, then plain pages to fill up.
 */
export function outOfScopeReply(s: RunState, rule: (typeof OUT_OF_SCOPE)[number]): { text: string; rows: AltRow[] } {
  const now: AltRow[] = !s.job ? [{ kind: "job", text: "Email hotels in Da Nang and Nha Trang about the new tiles" }] : [];
  const rows: AltRow[] = [...rule.alternatives.map((a) => ({ kind: "link" as const, ...a })), ...now];
  for (const a of FALLBACK_ALTERNATIVES) if (rows.length < 2 && !rows.some((r) => r.kind === "link" && r.href === a.href)) rows.push({ kind: "link", ...a });
  // Rich text (rich-text.tsx): a bold lead, then the closing question in regular weight.
  return { text: rule.answer ?? `**I can't ${rule.what} yet.**\n\nHere's what I can do instead. Would one of these help?`, rows: rows.slice(0, 3) };
}

export type { ScopeKey };
