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
  plainReply,
  TASK_TITLE,
  WITH_EMAIL,
  type ListRow,
  type Scope,
  type ScopeKey,
} from "@/lib/mock/agent-run";
import type { AgentFilters, CleanFix } from "@/lib/mock/lead-agent";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import type { Contact } from "@/lib/mock/contacts";
import type { SetupStepKey } from "@/lib/mock/setup-progress";
import { type Brief, isTiles } from "./brief";
import type { LeadsSession } from "./leads-session";
import { fold, isPlainYes, partsOf } from "./plain-yes";
import { rateInfo } from "@/components/saella/rate-meter";
import type { SentFile } from "@/components/features/agent-chat/data";
import type { SocialMedia } from "@/lib/mock/social";
import type { AnswerDoc, AnswerLink, AnswerTable, PageFollow, PageRef, PageSession } from "./page-answers";
import { isOpen, readListEdits, scopeRows } from "./list-edits";
import { fitRows, ownArea, sameArea } from "./sample-rows";
import { taskDef } from "./tasks";
import { taskBusy, taskWaits } from "./tasks/engine";
import type { ExecItem, ItemState, TaskDraft, TaskState } from "./tasks/types";

// The scripted run behind /agent: plain state plus pure helpers, so the screen only renders and the hook only ticks.
// Five steps (PATTERNS 9.19, storyboard after the 2026-12-02 meeting): 1 the user says what they sell and to whom (one
// follow-up only if who or where is missing); 2 the agent searches and proposes how to sell it as one Plan card; 3 it
// writes the emails and shows email 1 as one recipient gets it, the only gate (credits are charged when the user sends);
// 4 it reports back against the goal (replies), each update a short message, one button only when the user must act;
// 5 after the reply it sums up what it learned and offers the next batch, which repeats step 3. One decision at a time,
// one primary button. The mailbox send-limit and bounces demos (`?demo=`, lib/mock/agent-run) arrive inside steps 3 and 4.

export type Edit = "short" | "price";
/** An object the agent made, opened in full in the result modal ("See list", "Edit email", "Details"). */
export type CardKind = "list" | "emails" | "campaign" | "results";
/** The object a say line points to, so a turn that changes something never ends in prose only. */
export type Points = "emails";
/** One row under an out-of-scope answer: a real page, the sample job before one starts, a job's words put in the
 *  composer (`fill`, not sent), one of the open page's questions (`ask`, answered at once), or the Upload contacts
 *  dialog with the list the user attached (`upload`). */
export type AltRow =
  | ({ kind: "link" } & Alternative)
  | { kind: "job"; text: string }
  | { kind: "fill"; text: string; fill: string }
  | { kind: "upload"; text: string; file?: File }
  | { kind: "ask"; text: string; page: PageRef; key: string };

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

/** What a finished send of email 1 reached: `to` of `of`, named as the plan names them (`who`). */
export type SentCount = { batch: number; to: number; of: number; who: string };

export type Entry =
  /** `files`: what they attached, shown above the words (no words: a file sent on its own). */
  | { id: number; t: "user"; text: string; files?: SentFile[]; at?: number }
  /** An answered choice: the user's bubble, plain text like a typed message. */
  | { id: number; t: "picked"; text: string; at?: number }
  /** The agent's words; `at` is when it said them (the hover row's "2 min ago"). Paragraphs split on a blank line. */
  // `rich`: a free-form answer (a page answer), drawn with bold, headings and bullets (rich-text.tsx).
  | { id: number; t: "say"; text: string; rich?: boolean; undo?: Edit; undone?: boolean; points?: Points; at?: number }
  /** `result` is set once the work is done: the one line that stays. `at` / `doneAt` time the folded "Searched for 7s". */
  // `sent`: a send that finished, how many of how many went out (fewer: the daily limit, the rest go out tomorrow).
  | { id: number; t: "work"; key: WorkKey; result?: string; sent?: SentCount; at?: number; doneAt?: number }
  /** The Plan card of step 2: `ok` once approved, `changed` when a newer plan replaced it; `edit` keeps the plan as it
   *  was decided, so its collapsed box reads the same after a later change. */
  | { id: number; t: "plan"; outcome?: "ok" | "changed"; edit?: PlanEdit; cost?: number; at?: number }
  /** The review of email 1 before batch `batch` goes out (step 3), `sent` once approved, `undone` when Undo took the
   *  send back in its window (a new review comes under it). */
  | { id: number; t: "review"; batch: number; outcome?: "sent" | "undone"; at?: number }
  /** An update of step 4, with its small time label ("Tue 5:00 PM"). `lead` is the bold start of an action message;
   *  `details` links the results; `reply` carries the Review reply button; `bounce` flags a bounce rate past its band. */
  | {
      id: number;
      t: "update";
      tone: UpdateTone;
      time: string;
      text: string;
      lead?: string;
      details?: boolean;
      reply?: boolean;
      email?: { step: number; meta: string; to: number };
      bounce?: { part: number; whole: number };
      at?: number;
    }
  /** The reply the agent drafted, opened from "Review reply". */
  | { id: number; t: "reply"; at?: number }
  /** The next batch, offered at the end of step 5. */
  | { id: number; t: "next"; outcome?: "yes" | "no"; cost?: number; at?: number }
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
      /** The same contacts right after it. */
      after?: Contact[];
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
  /** Parts of the first sentence the agent can't do, named once above the plan (firstEdits). */
  missed: string[];
  /** The question open, if any: its options show under the agent's words. */
  ask: Ask | null;
  /** The work running now, if any. */
  work: WorkKey | null;
  /** Where the conversation waits, if anywhere. */
  step: Step | null;
  stopped: boolean;
  /** Send was pressed and the Undo window is open (UNDO_MS from `at`): nothing has gone out yet, `cost` credits were
   *  taken for these companies (`paid`) and come back on Undo. Cleared when the window ends, and the send runs. */
  pending: { at: number; cost: number; paid: string[] } | null;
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
  /** The reply's words as the user edited them; null while it's the agent's draft. Kept here, so every place that shows
   *  the reply shows the same words, and leaving the page loses nothing. */
  replyText: string | null;
  replySent: boolean;
  credits: number;
  /** What the last batch sent cost: once it is paid, its emails count as unlocked. */
  charged: number;
  short: boolean;
  noPrice: boolean;
  tested: boolean;
  /** The non-happy path this run plays, from `?demo=` when the job started. */
  demo: Demo | null;
  /** The send is paused on an error that retrying won't fix (mailbox demo). */
  halt: "mailbox" | null;
  /** The mailbox was reconnected once: the send runs to the end. */
  mailboxFixed: boolean;
  /** Bounces reached 10% (designer 2026-12-16): no more emails go out from this job. Only Saella lifts it. */
  paused: boolean;
  /** Emails past today's send limit, queued for tomorrow morning (limit demo). */
  deferred: number;
  /** A Leads session ("Run with agent" on a Leads tab), not the outreach job. */
  leads: LeadsSession | null;
  /** A question about the page beside the dock (page-answers.ts), not the outreach job. */
  page: PageSession | null;
  /** A task of another type (social, inbox, leads), run by tasks/engine.ts. */
  task: TaskState | null;
  /** Pictures attached before there was a post to put them in: its draft starts with them (tasks/engine.ts). */
  photos: SocialMedia[];
};

export const FIRST_BATCH = 50;

export const freshRun = (): RunState => ({
  mode: "start",
  job: false,
  feed: [],
  brief: null,
  scope: "dn",
  edit: { stars: false, first: FIRST_BATCH, city: null },
  missed: [],
  ask: null,
  work: null,
  step: null,
  stopped: false,
  pending: null,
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
  replyText: null,
  replySent: false,
  credits: 0,
  charged: 0,
  short: false,
  noPrice: false,
  tested: false,
  demo: null,
  halt: null,
  mailboxFixed: false,
  paused: false,
  deferred: 0,
  leads: null,
  page: null,
  task: null,
  photos: [],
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

/** The user has said something in it: a chat worth keeping when another one opens. */
export const spoken = (s: RunState) => s.mode === "run" && s.feed.some((e) => e.t === "user" || e.t === "picked");
/** The chat's name in the lists: its title, else the user's first words. */
export const chatName = (s: RunState): string | undefined => {
  const first = s.feed.find((e) => e.t === "user");
  return threadTitle(s) ?? (first?.t === "user" ? first.text || first.files?.[0]?.name : undefined);
};
/** When the chat started. */
export const chatStart = (s: RunState) => s.startedAt || (s.feed[0] as { at?: number } | undefined)?.at;

/** The kind of task this chat runs, for its icon in Recents. */
export const threadKind = (s: RunState) => (s.task ? s.task.kind : s.job ? ("outreach" as const) : ("chat" as const));

export const scopeOf = (s: RunState): Scope => SCOPES[s.scope];
/** Who the user sells to, plural ("hotels"). */
export const target = (s: RunState) => s.brief?.target ?? "hotels";
const tiles = (s: RunState) => !s.brief || isTiles(s.brief);
/** The area as the plan names it. */
export const areaOf = (s: RunState) => s.brief?.area ?? scopeOf(s).area;
/** "in Da Nang", "on the central coast". */
export const inArea = (a: string) => `${/\bcoast$/i.test(a) ? "on" : "in"} ${a}`;
/** Where the first batch starts: the city typed at the plan, else the scope's first city when the area has more than
 *  one (Da Nang & Nha Trang, the central coast); null for one city, or an area the mock has no rows for. */
export function startCity(s: RunState): string | null {
  if (s.edit.city) return s.edit.city;
  const sc = scopeOf(s);
  return sc.start && sameArea(areaOf(s), sc.area) ? sc.start : null;
}

/** Everyone on the plan, in order: the buyers with an email in the area, only the 4–5 star ones when asked. "See list",
 *  the batches, the emails and the replies all read these rows, so they name the same companies (sample-rows.ts). */
export function planList(s: RunState): ListRow[] {
  const sc = scopeOf(s);
  const rows = fitRows(sc, scopeRows(sc), target(s), areaOf(s));
  const k = sc.starred / rows.length;
  // Mock: the starred ones spread evenly, exactly as many as the plan says.
  const kept = s.edit.stars ? rows.filter((_, i) => Math.floor((i + 1) * k + 1e-9) > Math.floor(i * k + 1e-9)) : rows;
  const gone = readListEdits(s.startedAt).removed;
  return gone.length ? kept.filter((r) => !gone.includes(r.id)) : kept;
}

/** The hotels the plan is about (PATTERNS 9.19 "Số liệu"): every one with an email in the area the user named, or
 *  only the 4–5 star ones. The chain found → with an email → this batch starts here. */
export const planTotal = (s: RunState) => planList(s).length;
/** How many get email 1 in batch `b` (the current one by default), never more than the plan still holds: 0 for the next
 *  batch once everyone on it got one. */
export const batchSize = (s: RunState, b = s.batch): number =>
  b <= 1 ? Math.min(s.edit.first, planTotal(s)) : Math.min(NEXT_BATCH.size, planTotal(s) - batchSize(s, 1));
export const recipients = (s: RunState) => batchSize(s);
/** Emails sent in the batches before the current one. */
export const sentBefore = (s: RunState) => s.sizes.slice(0, Math.max(0, s.batch - 1)).reduce((a, b) => a + b, 0);
/**
 * The credits a batch costs: 1 for each email still locked, unlocked when the user sends (PATTERNS 9.18: already
 * unlocked ones, before the run or by hand in the list, are free; sending is free). The Plan, the review's Send and the
 * Next batch card all read this one number.
 */
export const batchCost = (s: RunState, b = s.batch) => lockedRows(s, b).length;
/** The companies of batch `b` whose email is still to unlock. */
export function lockedRows(s: RunState, b = s.batch) {
  const st = readListEdits(s.startedAt);
  return batchRows(s, b).filter((r) => !isOpen(r, st, s.startedAt));
}

/**
 * Who gets batch `b`, in order, all from the plan's list (the user's filter holds for every batch): the first batch from
 * the start city, then elsewhere if it has too few; the next one the ones left, the beachfront hotels first.
 */
export function batchRows(s: RunState, b = s.batch): ListRow[] {
  const rows = planList(s);
  const city = startCity(s);
  const pool = city ? [...rows.filter((r) => r.city === city), ...rows.filter((r) => r.city !== city)] : rows;
  const first = pool.slice(0, batchSize(s, 1));
  if (b <= 1) return first;
  const taken = new Set(first.map((r) => r.id));
  const left = rows.filter((r) => !taken.has(r.id));
  const beach = (r: ListRow) => (/beach|ocean|bay|my khe|bai /i.test(r.name) ? 0 : 1);
  return [...left].sort((x, y) => beach(x) - beach(y)).slice(0, batchSize(s, b));
}
/** The start city holds the whole first batch. */
const cityHolds = (s: RunState, city: string) => planList(s).filter((r) => r.city === city).length >= batchSize(s, 1);

/** What the agent saw so far: every email 1 sent, how many bounced, opened and replied. Rates by rateKpi (PATTERNS 9.7). */
export const stats = (s: RunState) => ({ ...statsOf(s, s.sent), replied: s.replies });
function statsOf(s: RunState, sent: number) {
  // Rounded down, so a small batch never reads 10% while nothing pauses; `?demo=bounces` is the list that goes past it.
  const bounced = s.demo === "bounces" ? Math.ceil(sent * 0.12) : Math.floor(sent * 0.08);
  const delivered = sent - bounced;
  return { sent, bounced, delivered, opened: Math.round(delivered * 0.67), clicked: Math.round(delivered * 0.13) };
}
/** Batch `b`'s own part of those numbers (replies come to the first one). */
export function batchStats(s: RunState, b: number) {
  const before = b > 1 ? (s.sizes[0] ?? 0) : 0;
  const all = statsOf(s, b < s.batch ? s.sizes[0] : s.sent);
  const was = statsOf(s, before);
  const part = (k: keyof typeof all) => all[k] - was[k];
  return { sent: part("sent"), bounced: part("bounced"), delivered: part("delivered"), opened: part("opened"), clicked: part("clicked"), replied: b > 1 ? 0 : s.replies };
}
/** What the user sells, without "your": "new mugs". */
export const sells = (s: RunState) => (s.brief && s.brief.product !== "your product" ? s.brief.product.replace(/^(?:your|the)\s+/i, "") : "product");
/**
 * The replies of the first batch, in the order they come (mock): the first one needs the user. From companies that got
 * the email; about the tiles only when the user sells them.
 */
export function replyList(s: RunState) {
  const rows = batchRows(s, 1);
  const own = tiles(s) ? {} : plainReply(sells(s));
  const all = [{ ...FIRST_REPLY, ...own }, ...MORE_REPLIES].map((r) => ({ ...r, row: rows.find((x) => x.name === r.company) }));
  const spare = rows.filter((r, i) => i % 2 === 1 && !all.some((x) => x.row === r));
  return all.map((r) => {
    const row = r.row ?? spare.shift() ?? rows[0];
    return { ...r, row, company: row?.name ?? r.company };
  });
}
/** The reply that needs the user. */
export const firstReply = (s: RunState) => replyList(s)[0] as ReturnType<typeof replyList>[number] & { draft: string };
/** The reply to the customer as it stands: the user's words, else the agent's draft. */
export const replyWords = (s: RunState) => s.replyText ?? firstReply(s).draft;
/** The campaign the emails go out in: "New tiles – hotels, Da Nang & Nha Trang". */
export const campaignName = (s: RunState) =>
  s.brief && s.brief.product !== "your product" ? `${upper(sells(s))} – ${target(s)}, ${areaOf(s)}` : `${upper(target(s))} – ${areaOf(s)}`;
/** Something has gone out: the results exist. */
export const resultsIn = (s: RunState) => s.sizes.length > 0;

// ---------- the plan (step 2) ----------

/** The agent's case for how to sell it: the bubble above the Plan card. */
export function planSay(s: RunState) {
  if (tiles(s))
    return "Here's how I'd sell it. Hotels by the sea need wall tiles that salt air and damp don't mark, so I'd lead with that and offer free samples.";
  const b = s.brief!;
  return `Here's how I'd sell it. ${upper(target(s))} try a new supplier when it costs them nothing to test, so I'd lead with a free sample of ${lower(b.product)}.`;
}

/**
 * The Plan card's rows: who, where to start, the pitch (the cost and the rhythm are in the card), and `first`, the
 * decided Plan's short line. One chain of numbers (designer 2026-12-15): who = every hotel with an email in the area the
 * user named, start = this batch out of them; only words the user or the data gave (no "boutique").
 */
export function planRows(s: RunState) {
  const t = target(s);
  const total = planTotal(s);
  const size = batchSize(s, 1);
  const city = startCity(s);
  const star = s.edit.stars ? "4–5 star " : "";
  return {
    who: `${n(total)} ${star}${t} ${inArea(areaOf(s))} with an email`,
    start: size >= total ? `All ${n(total)} at once` : !city ? `${n(size)} of them first` : cityHolds(s, city) ? `${n(size)} in ${city} first` : `${n(size)} of them, ${city} first`,
    first: `${n(size)} ${star}${t}${city ? (cityHolds(s, city) ? ` in ${city} first` : `, ${city} first`) : " first"}`,
    pitch: tiles(s) ? "Wall tiles that stay white in sea air, with free samples" : `A free sample of ${lower(s.brief!.product)}, then one clear reason to switch`,
  };
}

/** The composer's hint while the Plan waits ("Change something" puts the cursor there). */
export const PLAN_HINT = "Tell me what to change, e.g. only 4–5 star, or start with 20";

const STARS = /\b(4|5|four|five)\b[^.]*\bstars?\b|\b[45]\s*sao\b|luxury|high.?end|upscale/i;
/** A number about the companies ("more than 20 employees", "30 rooms"), not how many go first. */
const SIZE = /\b(?:more|less|fewer) than\b|\b(?:at least|over|under|above|below)\b|\d\s*(?:\+|%|(?:employees|staff|rooms|workers|people|years|reviews|branches|nhân viên|phòng)(?![a-z]))/i;
const FIRST = /(?:\b(?:start(?:ing)?|begin|first|only|just|batch|send)\b|^with\b|bắt đầu|chỉ)\D{0,12}?(\d{1,3})\b|\b(\d{1,3})\s*(?:first|to start|at first)\b/i;
/** "I can't do this part yet: “…”.": what the agent couldn't do is named, never dropped in silence (2026-12-16). */
export const missedSay = (parts: string[]) => (parts.length ? ` I can't do this part yet: “${parts.join(", ")}”.` : "");

/** A change typed at the plan, read for the mock ("only 4–5 star", "start with 20", "start in Nha Trang"), part by part;
 *  `missed` are the parts it can't do. Null when the words change nothing the plan can show. */
export function planChange(s: RunState, text: string): { edit: PlanEdit; said: string; missed: string[] } | null {
  const edit = { ...s.edit };
  const said: string[] = [];
  const missed: string[] = [];
  for (const part of partsOf(text)) {
    let read = false;
    if (STARS.test(part)) {
      read = true;
      if (!edit.stars) said.push(`only 4–5 star ${target(s)}`);
      edit.stars = true;
    }
    const k = SIZE.test(part) ? null : part.replace(/\b\d\s*(?:[–-]|to|and|or)?\s*\d?\s*(?:stars?|sao)\b/gi, "").match(FIRST);
    if (k) {
      read = true;
      const first = Math.min(100, Math.max(5, Number(k[1] ?? k[2])));
      if (first !== edit.first) said.push(`starting with ${first}`);
      edit.first = first;
    }
    // A start city only inside an area of several cities (one-city scopes have nowhere else to start).
    const city = !scopeOf(s).start ? null : /nha trang/i.test(part) ? "Nha Trang" : /da nang|đà nẵng/i.test(part) ? "Da Nang" : null;
    if (city) {
      read = true;
      if (city !== startCity({ ...s, edit })) said.push(`starting in ${city}`);
      edit.city = city;
    }
    if (!read) missed.push(part);
  }
  return said.length ? { edit, said: said.join(", "), missed } : null;
}

const OTHER_STARS = /\b(?:[1-3]|one|two|three)[\s-]*stars?\b/i;
/** What the first sentence already says about the plan: 4–5 star, how many first. `missed`: a filter on the companies it
 *  names and the agent doesn't have ("with more than 20 employees"), said with the plan. */
export function firstEdits(s: RunState, text: string): Pick<RunState, "edit" | "missed"> {
  const c = planChange(s, text);
  // "Find 30 restaurants in Hue": the number of buyers asked for goes first.
  const asked = text.match(/\b(?:find|get|reach|email|contact|to|for)\s+(\d{1,3})\s+(?!stars?\b)(?=\p{L})/iu)?.[1];
  const first = asked && (c?.edit.first ?? s.edit.first) === s.edit.first ? Math.min(100, Math.max(5, Number(asked))) : undefined;
  const filter = text.match(/\b(?:with|having|that have)\s+[^,.;]*\d[^,.;]*/i)?.[0] ?? text.match(/\b(?:more|less|fewer) than \d[^,.;]*/i)?.[0];
  const missed = [filter && SIZE.test(filter) && !STARS.test(filter) && !/%/.test(filter) ? filter : null, text.match(OTHER_STARS)?.[0]].filter((x): x is string => !!x);
  return { edit: { ...(c ? { ...c.edit, city: s.edit.city } : s.edit), ...(first && { first }) }, missed: [...s.missed, ...missed] };
}

/** A change to the emails typed while they're written or reviewed: shorter, without the price. `missed`: its other
 *  parts, less a "send it" (nothing goes out with a change). Null: no change it knows. */
export function emailChange(text: string): { edits: Edit[]; missed: string[] } | null {
  const edits: Edit[] = [];
  const missed: string[] = [];
  for (const part of partsOf(text)) {
    const t = fold(part);
    const asks = /^(?:what|which|how|why|who|where|when|is|are|does|should)\b/.test(t);
    const short = /\b(?:short|shorter|shorten|brief|briefer|ngan)\b/.test(t) && !/\b(?:not|dont|do not|khong|dung)\b.*\b(?:short|shorter|shorten|ngan)\b|\btoo short\b/.test(t);
    const price =
      (/\b(?:no|without|remove|drop|take|cut|delete|hide|skip|leave|bo|xoa|khong)\b.*\b(?:price|prices|pricing|gia)\b/.test(t) && !/\b(?:dont|do not|dung) (?:remove|drop|take|cut|delete|hide|skip|bo|xoa)\b/.test(t)) ||
      /\b(?:dont|do not|dung)\b.*\b(?:mention|show|include|say|put|de|ghi|nhac)\b.*\b(?:price|gia)\b/.test(t);
    if (!asks && short) edits.push("short");
    if (!asks && price) edits.push("price");
    if ((asks || (!short && !price)) && !isPlainYes(part, "send")) missed.push(part);
  }
  return edits.length ? { edits: [...new Set(edits)], missed } : null;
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

export const running = (s: RunState) => s.mode === "run" && ((s.work !== null && !s.stopped && !s.halt && !s.pending) || taskBusy(s.task));
/** Working as the user sees it: Send's Undo window counts, the send is under way, only not out yet. */
export const busy = (s: RunState) => running(s) || !!s.pending;
/** How long Undo stays open after Send (designer 2026-12-15): nothing goes out before it ends. */
export const UNDO_MS = 30_000;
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
function finishWork(s: RunState, result: string, sent?: SentCount): RunState {
  const i = s.feed.findLastIndex((e) => e.t === "work");
  const doneAt = Date.now();
  return { ...s, work: null, feed: s.feed.map((e, j) => (j === i && e.t === "work" ? { ...e, result, sent, doneAt } : e)) };
}

/** A finished send in a few words, the same in the chat, the toast and the bell. "Sent", never "Delivered": some may
 *  still bounce. */
export const sentTitle = (x: SentCount) => `Sent to ${x.to < x.of ? `${n(x.to)} of ` : ""}${n(x.of)} ${x.who}`;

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
  if (key === "find") return { phases: [`Searching the registry for ${t} ${inArea(areaOf(s))}`, "Checking which ones have an email"], at: checking(s) ? 1 : 0 };
  if (key === "write")
    return {
      phases: [/ and |,/.test(t) ? `Writing email 1 for all the ${t}` : `Writing email 1 for every ${t.replace(/s$/, "")}`, "Writing email 2 for those who don't open", "Writing email 3 for those who open but don't reply"],
      at: Math.min(2, Math.floor(s.write / (WRITE_TICKS / 3))),
    };
  const cost = s.pending?.cost ?? s.charged;
  const send = `Sending email 1 to ${n(batchSize(s))} ${t}`;
  return cost ? { phases: [`Unlocking ${n(cost)} emails`, send], at: 1 } : { phases: [send], at: 0 };
}

// ---------- the review (step 3) ----------

/** The bubble above the review's buttons says all the user needs (designer 2026-12-02): who, that each one is
 *  personal, when it goes. The email itself is a click away (Preview, the modal). */
/** When batch `b` goes out, with the zone: a time tied to an action always states it (DESIGN.md §2, PATTERNS 9.8). */
export const sendAt = (b: number) => `${SEND_AT[Math.min(Math.max(1, b), SEND_AT.length) - 1]} ${WORKSPACE_TZ_LABEL}`;

export function reviewSay(s: RunState) {
  const at = sendAt(s.batch);
  const who = `${n(batchSize(s))} ${target(s)}`;
  if (s.batch > 1) return `Email 1 for the next ${who} is ready, with subject line B. It goes out ${at}.`;
  return `Email 1 is ready for ${who}, each with its own name and contact. It goes out ${at}.`;
}

/** Writing is done: the review of email 1 for the batch, the only gate before sending. */
export const toReview = (s: RunState): RunState =>
  push({ ...s, campaign: true, step: "review" }, { t: "say", text: reviewSay(s) }, { t: "review", batch: s.batch });

// ---------- the updates (step 4) and the next batch (step 5) ----------

type UpdateMore = Partial<Pick<Extract<Entry, { t: "update" }>, "lead" | "details" | "reply" | "email" | "bounce">>;
const update = (s: RunState, tone: UpdateTone, time: string, text: string, more: UpdateMore = {}) => push(s, { t: "update", tone, time, text, ...more });

/** The bounces of email 1 so far, for the update's warning line (shown only past the warning band, PATTERNS 9.7). */
const bounceOf = (s: RunState) => {
  const x = stats(s);
  return x.bounced ? { part: x.bounced, whole: x.sent } : undefined;
};

/** The first update's numbers, in one sentence each: sent, opened, bounced (and that the agent took them off). */
function statsLine(s: RunState) {
  const x = stats(s);
  const bounced = x.bounced ? x.bounced === 1 ? " 1 address bounced, I took it off the list." : ` ${n(x.bounced)} addresses bounced, I took them off the list.` : "";
  return `${n(x.sent)} sent. ${n(x.opened)} opened.${bounced}`;
}

/** The agent's case for the next batch: the bubble above the Next card. */
export function wrapSay(s: RunState) {
  const learnt = beachside(s) ? "Hotels near the beach answered most." : `Smaller ${target(s)} answered most.`;
  const left = batchSize(s, 2);
  const done = `First batch is done: ${n(s.replies)} replies from ${n(batchSize(s, 1))} ${target(s)}. ${learnt}`;
  if (!left) return `${done} That was everyone on your list.`;
  const next = `${left < NEXT_BATCH.size ? "last" : "next"} ${n(left)}`;
  return `${done} Want me to do the ${next}${s.edit.stars ? "" : `, starting with ${beachside(s) ? "beachfront" : "smaller"} ones`}?`;
}
/** The sample tiles to hotels by the sea: the one job whose list has beachfront hotels. */
const beachside = (s: RunState) => tiles(s) && ownArea(scopeOf(s), areaOf(s));
/** Who the next batch goes to: the filter the user set first, always. */
export const nextWho = (s: RunState) => (s.edit.stars ? `${target(s)}, 4–5 star` : beachside(s) ? NEXT_BATCH.who : `smaller ${target(s)}`);

/** Step 4's updates for the batch just sent, one per beat; the hook plays them on a timer while `step` is "report". */
function script(s: RunState): ((st: RunState) => RunState)[] {
  if (s.batch > 1)
    return [
      (st) =>
        update(
          { ...st, step: "done" },
          "info",
          "Mon 5:00 PM",
          `${n(batchSize(st))} more sent${st.edit.stars ? "" : `, to ${nextWho(st)}`}. ${n(batchStats(st, st.batch).opened)} opened. I'll tell you as soon as one replies.`
        ),
    ];
  const limit: ((st: RunState) => RunState)[] = s.deferred
    ? [
        (st) =>
          update(st, "info", "Tue 5:00 PM", `${n(st.sent)} went out today: that's the daily limit on ${SEND_LIMIT.domain}. The other ${n(st.deferred)} go out ${SEND_LIMIT.resets}, nothing to do.`),
        (st) => {
          const all = { ...st, sent: st.sent + st.deferred, deferred: 0 };
          return pauseOnBounces(update(all, "info", "Wed 7:00 AM", `The other ${n(st.deferred)} went out this morning. ${statsLine(all)}`, { details: true, bounce: bounceOf(all) }));
        },
      ]
    : [(st) => pauseOnBounces(update(st, "info", "Tue 5:00 PM", statsLine(st), { details: true, bounce: bounceOf(st) }))];
  return [
    ...limit,
    (st) =>
      update({ ...st, replies: 1, step: "reply" }, "action", FIRST_REPLY.after, `they want ${tiles(st) ? "samples for 40 rooms" : "a sample and a price list"}. I drafted an answer.`, {
        lead: `${firstReply(st).company} replied`,
        reply: true,
      }),
    // Each follow-up that goes out says so with its box, so the email it sent can be read again (designer 2026-12-02).
    (st) => {
      const x = stats(st);
      const to = x.delivered - x.opened;
      return update(
        { ...st, replies: 1 + MORE_REPLIES.length },
        "info",
        "Fri 9:00 AM",
        `Email 2 went to the ${n(to)} that hadn't opened. ${MORE_REPLIES.length} more replies came in, from ${replyList(st).slice(1).map((r) => r.company).join(" and ")}.`,
        { details: true, email: { step: 2, meta: `${n(to)} ${target(st)} · Fri 9:00 AM`, to } }
      );
    },
    (st) => {
      const x = stats(st);
      const to = Math.max(0, x.opened - st.replies);
      return update(st, "info", "Mon 9:00 AM", `Email 3 went to the ${n(to)} that opened but haven't replied yet.`, {
        email: { step: 3, meta: `${n(to)} ${target(st)} · Mon 9:00 AM`, to },
      });
    },
    // Nobody left on the plan: no next batch to offer.
    (st) => (batchSize(st, 2) ? push({ ...st, step: "wrap" }, { t: "say", text: wrapSay(st) }, { t: "next" }) : push({ ...st, step: "done" }, { t: "say", text: wrapSay(st) })),
  ];
}

/** The pause counts the whole workspace's last 7 days, from 200 sent (PRD BR-RULE-EC-18; designer 2026-12-17). */
const PAUSE_MIN_SENT = 200;
/** At the auto-pause level (10%, rate-meter.tsx). Mock: `?demo=bounces` is a workspace already past 200 sent, so this job
 *  tips it over; otherwise only the job's own numbers are known. */
const bouncedOut = (s: RunState, part: number, whole: number) => (s.demo === "bounces" || whole >= PAUSE_MIN_SENT) && rateInfo("bounce", part, whole).flag === "danger";
/** Why nothing more goes out, and what ends it: the same words as the app's other paused alerts. No Resume: only Saella
 *  lifts the pause (decisions.md, designer 2026-11-18). */
export const PAUSED_SAY = "Unsent emails go out once Saella reviews and lifts the pause.";
/** At 10% bounces the job stops sending (designer 2026-12-16): no follow-ups, no next batch, and what the user can do. */
function pauseOnBounces(s: RunState): RunState {
  const b = bounceOf(s);
  if (!b || !bouncedOut(s, b.part, b.whole)) return s;
  return push({ ...s, paused: true, step: "done" }, {
    t: "oos",
    text: `**Sending is paused.**\n\nBounces reached 10%. Remove the bad addresses from your lists. ${PAUSED_SAY}`,
    rows: [
      { kind: "link", text: "Review lists", href: "/contacts" },
      { kind: "link", text: "Sending health", href: "/settings/sending" },
    ],
  });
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
    return push({ ...st, step: "plan" }, { t: "say", text: planSay(st) + missedSay(st.missed) }, { t: "plan" });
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
    return finishWork({ ...next, deferred: left, sizes: [...s.sizes, size], step: "report", beat: 0 }, result, { batch: s.batch, to: size - left, of: size, who: target(s) });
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
