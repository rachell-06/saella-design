import { type BillableAction, creditsFor } from "@/components/features/agent-chat/data";
import {
  type Alternative,
  BOUNCES,
  type Demo,
  FALLBACK_ALTERNATIVES,
  FIRST_REPLY,
  LEAD_ROWS,
  OUT_OF_SCOPE,
  QUY_NHON,
  SCHEDULE_AT,
  SCOPES,
  SEND_LIMIT,
  TASK_TITLE,
  WITH_EMAIL,
  type Scope,
  type ScopeKey,
  type SeqKey,
} from "@/lib/mock/agent-run";
import type { AgentFilters, CleanFix } from "@/lib/mock/lead-agent";
import type { Contact } from "@/lib/mock/contacts";
import type { LeadsSession } from "./leads-session";
import type { AnswerLink, AnswerTable, PageFollow, PageSession } from "./page-answers";
import { listCounts } from "./list-edits";

// The scripted run behind /agent: plain state plus pure helpers, so the screen only renders and the hook only ticks.
// Conversational, one step at a time (Salesgear copilot, PATTERNS 9.19): the agent asks one question, does that step
// with a live line ("Searching the registry · Found 127 of about 254…"), reports it in one line ("✓ Searched the
// registry · …"), shows what it made as a card, then asks the next question. No plan shown up front. Every run ends in
// a result, a retry or an explanation. Non-happy paths (bounces, a disconnected mailbox, the daily send limit) are demo
// cases, `?demo=` (lib/mock/agent-run).

export type Gate = "now" | "schedule" | "draft" | null;
export type Split = "first" | "all";
export type Edit = "short" | "price";
export type SuggestionId = "sendnow" | Edit | "test" | "reply" | "qn" | "weekly" | "rest";

/** A follow-up the agent proposes after Day 1's results are in: Day 4 (didn't open) or Day 8 (opened, didn't click). */
export type FollowDay = 4 | 8;
/** Each follow-up needs its own OK (designer 2026-11-26): proposed, approved or skipped. */
export type FollowUp = "ask" | "yes" | "skip" | null;
/** A follow-up the user changed before approving it ("Edit first"); `{{company}}` is filled per hotel. */
export type EmailEdit = { subject: string; body: string };

/** A result card in the thread: what the agent made, opened in full in the side panel ("View …") or on the real page
 *  ("Open in … ↗"). */
export type CardKind = "list" | "emails" | "campaign" | "results";
/** The object a say line points to, so a turn that changes something never ends in prose only. */
export type Points = "emails" | "weekly";
/** One row under an out-of-scope answer: a real page, a step this run can take now, or the sample job. */
export type AltRow = ({ kind: "link" } & Alternative) | { kind: "act"; id: SuggestionId; text: string } | { kind: "job"; text: string };

/** Where a say line got its facts, shown as a small source chip after its first sentence (only real Saella sources). */
export type SourceKey = "registry" | "instructions";
/** The questions, each asked when the run gets to it: the area, the unlock, what to write. `leads`: which task, in a
 *  Leads session (leads-session.ts); `leadsWho`: which companies to look for, as ready descriptions. */
export type Ask = "scope" | "unlock" | "seq" | "leads" | "leadsWho";
/** The questions every run asks, in the order it asks them. */
export const ASK_ORDER: Ask[] = ["scope", "unlock", "seq"];
/** A piece of work between two questions: one line in the thread, live while it runs, one result line once done. `retry`
 *  re-sends only the bounces that can be retried (partial demo). */
export type WorkKey = "find" | "unlock" | "write" | "setup" | "send" | "retry";

export type Entry =
  | { id: number; t: "user"; text: string; at?: number }
  /** An answered choice: a small check pill on the user's side, never a bubble. */
  | { id: number; t: "picked"; text: string; at?: number }
  /** The agent's words; `at` is when it said them (the hover row's "2 min ago"). Paragraphs split on a blank line. */
  | { id: number; t: "say"; text: string; undo?: Edit; undone?: boolean; points?: Points; src?: SourceKey[]; at?: number }
  /** `result` is set once the work is done: the one line that stays. `at` / `doneAt` time the folded "Searched for 7s". */
  | { id: number; t: "work"; key: WorkKey; result?: string; at?: number; doneAt?: number }
  | { id: number; t: "card"; card: CardKind }
  | { id: number; t: "reply" }
  | { id: number; t: "oos"; text: string; rows: AltRow[]; at?: number }
  | { id: number; t: "gate"; outcome?: Exclude<Gate, null>; sentNow?: number; cost?: number }
  | { id: number; t: "rest"; outcome?: "yes" | "no" }
  | { id: number; t: "followup"; day: FollowDay; cost?: number }
  | { id: number; t: "qn" }
  /** Day 1 came back with bounces (partial demo): retry the temporary ones or skip. */
  | { id: number; t: "bounce"; outcome?: "retry" | "skip"; cost?: number }
  /** The send paused on an error (mailbox demo); `fixed` once reconnected. */
  | { id: number; t: "halt"; fixed?: boolean }
  /** The run's last line once it's over: time and credits (PATTERNS 9.18). */
  | { id: number; t: "closing"; text: string }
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
  // ---- a page answer's card (page-answers.ts): a small table and/or the way to the page ----
  | { id: number; t: "pageCard"; table?: AnswerTable; link?: AnswerLink; at?: number }
  /** The answer's follow-ups (Gemini): shown on the latest answer only; a proposal's question stays once answered. */
  | ({ id: number; t: "pageFollow"; at?: number } & PageFollow);

/** The answer to the unlock question: unlock every locked email, or keep to the ones already unlocked. */
export type Unlock = "all" | "kept";

export type RunState = {
  mode: "start" | "run";
  /** The outreach job has started; false while the thread only holds out-of-scope asks. */
  job: boolean;
  feed: Entry[];
  scope: ScopeKey | null;
  unlock: Unlock | null;
  seq: SeqKey | null;
  /** The question open above the composer, if any. */
  ask: Ask | null;
  /** The user closed the question card (×) to answer in the composer instead. */
  dismissed: boolean;
  /** The work running now, if any. */
  work: WorkKey | null;
  stopped: boolean;
  done: boolean;
  /** Live counters of each kind of work. */
  found: number;
  checked: number;
  unlocking: number;
  write: number;
  setup: number;
  sent: number;
  startedAt: number;
  endedAt: number;
  /** The campaign exists (its setup is done): from then on the chat sits under it in the task list. */
  campaign: boolean;
  gate: Gate;
  split: Split;
  /** Approval for the rest after the first 20 (send to a few first, PATTERNS 9.4). */
  rest: "ask" | "yes" | "no" | null;
  /** The follow-ups, each with its own OK once Day 1 is out. */
  fu: Record<FollowDay, FollowUp>;
  fuEdit: Partial<Record<FollowDay, EmailEdit>>;
  credits: number;
  short: boolean;
  noPrice: boolean;
  tested: boolean;
  replyDraft: boolean;
  replySent: boolean;
  weekly: boolean;
  qn: "ask" | "added" | "no" | null;
  /** The non-happy path this run plays, from `?demo=` when the job started. */
  demo: Demo | null;
  /** The send is paused on an error that retrying won't fix (mailbox demo). */
  halt: "mailbox" | null;
  /** The mailbox was reconnected once: the send runs to the end. */
  mailboxFixed: boolean;
  /** Day 1's bounces (partial demo): waiting for a decision, retried, or left. */
  bounce: "ask" | "retry" | "skip" | null;
  retried: number;
  /** Day 1 rows past today's send limit, queued for tomorrow (limit demo). */
  deferred: number;
  /** A Leads session ("Run with agent" on a Leads tab), not the outreach job. */
  leads: LeadsSession | null;
  /** A question about the page beside the dock (page-answers.ts), not the outreach job. */
  page: PageSession | null;
};

export const freshRun = (): RunState => ({
  mode: "start",
  job: false,
  feed: [],
  scope: null,
  unlock: null,
  seq: null,
  ask: null,
  dismissed: false,
  work: null,
  stopped: false,
  done: false,
  found: 0,
  checked: 0,
  unlocking: 0,
  write: 0,
  setup: 0,
  sent: 0,
  startedAt: 0,
  endedAt: 0,
  campaign: false,
  gate: null,
  split: "first",
  rest: null,
  fu: { 4: null, 8: null },
  fuEdit: {},
  credits: 0,
  short: false,
  noPrice: false,
  tested: false,
  replyDraft: false,
  replySent: false,
  weekly: false,
  qn: null,
  demo: null,
  halt: null,
  mailboxFixed: false,
  bounce: null,
  retried: 0,
  deferred: 0,
  leads: null,
  page: null,
});

/** The chat's name in the dock, on /agent and in the sidebar: the outreach job's, the Leads session's first ask, or
 *  the page question asked. */
export const threadTitle = (s: RunState): string | undefined => (s.job ? TASK_TITLE : (s.leads?.title ?? s.page?.title ?? undefined));

export const scopeOf = (s: RunState): Scope => SCOPES[s.scope ?? "dn"];
export const seqCount = (s: RunState): 1 | 3 => (s.seq === "one" ? 1 : 3);
/** Credits to unlock every email that isn't unlocked yet (1 credit a company, PRD-05), charged when the user picks it.
 *  Rows the user unlocked or removed by hand in the list panel (list-edits.ts) aren't charged again. */
export const unlockCost = (s: RunState) => listCounts(s.startedAt, scopeOf(s), false).locked;
/** Hotels on the list whose email is unlocked without the agent's unlock: before the run, or by hand in this run. */
export const unlockedNow = (s: RunState) => listCounts(s.startedAt, scopeOf(s), false).open;
/** Hotels with an email still on the list (the user may have removed some by hand). */
export const listTotal = (s: RunState) => listCounts(s.startedAt, scopeOf(s), false).total;
/** Who gets the campaign: every hotel left on the list once unlocked, only the already-unlocked ones when kept. */
export const recipients = (s: RunState) => (s.unlock === "kept" ? unlockedNow(s) : listTotal(s));
export const FIRST = 20;
/** Send to 20 first only from 100 recipients (PATTERNS 9.4 "Gửi thật"); fewer go out all at once. */
export const canSplit = (s: RunState) => recipients(s) >= 100;
export const sendsFirst = (s: RunState) => canSplit(s) && s.split === "first";

/**
 * Agent actions the send approval pays for (decisions.md "Agent tính credit theo hành động": 1 credit each; the run is
 * free while it waits for approval): the recipient filter, the campaign, Day 1 and its send. Each follow-up is its own
 * send, paid when the user approves it (followPrice).
 */
export const runActions = (): BillableAction[] => ["filter", "campaign", "draft", "send"];
/** What a yes costs: unlocks (only Quy Nhon has its own; the run's were paid at the unlock), plus the agent's actions. */
export type Price = { unlock: number; actions: BillableAction[]; total: number };
const price = (unlock: number, actions: BillableAction[]): Price => ({ unlock, actions, total: unlock + creditsFor(actions) });
export const sendPrice = () => price(0, runActions());
export const restPrice = () => price(0, ["send"]);
export const followPrice = () => price(0, ["send"]);
export const quyNhonPrice = () => price(QUY_NHON.credits, ["filter", "send"]);

// ---------- the task rows ----------

export type TaskKey = "find" | "unlock" | "write" | "send" | "follow";
/** One task row: its label (from the answers so far, else a neutral one) and what it costs (0 = free). */
export type TaskStep = { key: TaskKey; label: string; cost: number; costText: string };

/**
 * The run's steps with their costs, for the task rows (step-tracker.tsx), from the same price functions that charge
 * later (unlockCost's 1 credit a company, sendPrice, restPrice, followPrice), never a separate number. The unlock is an
 * estimate until it is charged ("~"). Writing and setting up the campaign charge nothing on their own: those agent
 * actions are paid with the send.
 */
export function taskSteps(s: RunState): TaskStep[] {
  const toUnlock = unlockCost(s);
  const send = sendPrice().total + (sendsFirst(s) ? restPrice().total : 0);
  const steps: TaskStep[] = [
    { key: "find", label: "Find hotels with an email", cost: 0, costText: "Free" },
    s.unlock === "kept"
      ? { key: "unlock", label: `Use the ${n(unlockedNow(s))} already unlocked`, cost: 0, costText: "Free" }
      : { key: "unlock", label: s.unlock === "all" ? `Unlock ${n(toUnlock)} emails` : "Unlock the emails", cost: toUnlock, costText: `~${plural(toUnlock, "credit")}` },
    {
      key: "write",
      label: s.seq === "one" ? "Write 1 email, set up the campaign" : s.seq === "three" ? "Write 3 emails, set up the campaign" : "Write the emails, set up the campaign",
      cost: 0,
      costText: "Free",
    },
    { key: "send", label: s.seq === "one" ? "Send the email" : "Send Day 1", cost: send, costText: plural(send, "credit") },
  ];
  if (s.seq !== "one") steps.push({ key: "follow", label: "Follow-ups", cost: 2 * followPrice().total, costText: "1 credit each" });
  return steps;
}

/** Credits the run still needs after the unlock (the send and the follow-ups): what the balance should keep once the
 *  unlock is paid, so the unlock question can warn before the wall. */
export const afterUnlock = (s: RunState) => taskSteps({ ...s, unlock: "all" }).filter((x) => x.key === "send" || x.key === "follow").reduce((t, x) => t + x.cost, 0);

// ---------- the work ----------

// Each piece of work takes a few seconds with live counts, so the user sees it happen; slow enough to follow.
export const ROW_MS = 260;
export const CHECK_MS = 220;
export const UNLOCK_MS = 300;
export const UNLOCK_TICKS = 5;
export const WRITE_MS = 200;
export const SETUP_MS = 450;
export const SEND_MS = 300;
const SEND_STEP = 18;

export const SETUP_FIELDS = ["Name", "Audience", "Sender", "Send window"] as const;

/** Ticks of the writing: Day 1 takes longest, follow-ups are short. */
export const writeSpans = (s: RunState): [number, number][] => (seqCount(s) === 3 ? [[0, 12], [12, 18], [18, 24]] : [[0, 12]]);
export const writeTicks = (s: RunState) => writeSpans(s).at(-1)![1];
const ROWS = LEAD_ROWS.length;
/** Finding first, then checking each email. */
export const checking = (s: RunState) => s.found >= ROWS;

export const n = (v: number) => v.toLocaleString("en-US");
/** Why the agent asks what to write, said right before the question. */
export const SEQ_WHY = "A short sequence with follow-ups usually gets more replies than a single email. What should I write?";
const plural = (k: number, one: string) => `${n(k)} ${one}${k === 1 ? "" : "s"}`;
const emailsWord = (s: RunState) => (seqCount(s) === 3 ? "3 emails" : "1 email");
const day1Word = (s: RunState) => (seqCount(s) === 3 ? "Day 1" : "the email");

/** Day 1 has gone out to everyone: its results are in, and the follow-ups can be proposed. */
export const resultsIn = (s: RunState) => s.gate === "now" && s.sent >= recipients(s);

export const running = (s: RunState) => s.mode === "run" && s.work !== null && !s.stopped && !s.halt;
export const waitingOk = (s: RunState) => s.mode === "run" && s.campaign && !s.gate && !s.work && !s.done;
export const waitingFollow = (s: RunState) => s.mode === "run" && !s.done && (s.fu[4] === "ask" || s.fu[8] === "ask");
export const needsYou = (s: RunState) =>
  s.mode === "run" &&
  (s.ask !== null ||
    s.halt !== null ||
    s.bounce === "ask" ||
    waitingOk(s) ||
    waitingFollow(s) ||
    s.rest === "ask" ||
    s.qn === "ask" ||
    (s.replyDraft && !s.replySent));

/** Where the send stops next: at 20 when sending to a few first, else at the end. */
const sendCap = (s: RunState) => (sendsFirst(s) && s.rest !== "yes" ? FIRST : recipients(s));

/** Sends left today on the sender's domain (limit demo); unlimited otherwise. Day 1's own sends count against it. */
export const sendsLeftToday = (s: RunState) => (s.demo === "limit" ? Math.max(0, SEND_LIMIT.cap - SEND_LIMIT.usedToday - s.sent) : Infinity);
/** Where the mailbox drops in the mailbox demo: halfway through the long send (the rest after 20, or all at once). */
const mailboxDropAt = (s: RunState) => (s.demo === "mailbox" && !s.mailboxFixed && (s.rest === "yes" || !sendsFirst(s)) ? Math.round(recipients(s) * 0.6) : Infinity);

/** The running line: what the agent is doing and the live count ("Searching the registry", "Found 127 of about 254"). */
export function liveLabel(s: RunState): { label: string; count?: string } {
  const sc = scopeOf(s);
  if (s.work === "find") {
    if (!checking(s)) return { label: "Searching the registry", count: `Found ${n(Math.round((sc.found * s.found) / ROWS))} of about ${n(sc.found)}` };
    const withEmail = LEAD_ROWS.slice(0, s.checked).filter((r) => r.email !== "none").length;
    return { label: "Checking emails", count: `${n(Math.round((sc.email * withEmail) / WITH_EMAIL.length))} with email` };
  }
  if (s.work === "unlock") {
    const cost = unlockCost(s);
    return { label: "Unlocking emails", count: `${n(Math.round((cost * s.unlocking) / UNLOCK_TICKS))} of ${n(cost)}` };
  }
  if (s.work === "write") {
    if (seqCount(s) === 1) return { label: "Writing the email" };
    const k = writeSpans(s).findIndex(([, b]) => s.write < b);
    const i = k < 0 ? 2 : k;
    return { label: `Writing Day ${[1, 4, 8][i]}`, count: `${i + 1} of 3` };
  }
  if (s.work === "setup") return { label: "Setting up the campaign", count: SETUP_FIELDS[Math.min(s.setup, SETUP_FIELDS.length - 1)].toLowerCase() };
  if (s.work === "send") return { label: seqCount(s) === 3 ? "Sending Day 1" : "Sending the email", count: `${n(s.sent)} of ${n(recipients(s))}` };
  if (s.work === "retry") return { label: "Retrying the bounces", count: `${n(s.retried)} of ${n(BOUNCES.temporary)}` };
  return { label: "" };
}

/** The wait before the running work's next tick. */
export function tickMs(s: RunState) {
  if (s.work === "find") return checking(s) ? CHECK_MS : ROW_MS;
  if (s.work === "unlock") return UNLOCK_MS;
  if (s.work === "write") return WRITE_MS;
  if (s.work === "setup") return SETUP_MS;
  if (s.work === "retry") return RETRY_MS;
  return SEND_MS;
}
const RETRY_MS = 500;
const RETRY_STEP = 4;

export const duration = (ms: number) => (ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`);

let entryId = 0;
/** An entry before it gets its id (distributes over the union, so each kind keeps its own fields). */
export type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, "id"> : never) : never;

export function push(s: RunState, ...entries: NewEntry[]): RunState {
  const at = Date.now();
  return { ...s, feed: [...s.feed, ...entries.map((e) => ({ ...e, id: ++entryId, at }) as Entry)] };
}

/** Opens a question above the composer. */
export const askNext = (s: RunState, ask: Ask): RunState => ({ ...s, ask, dismissed: false });

/** Starts a piece of work: its live line comes in at the end of the thread. */
export const startWork = (s: RunState, key: WorkKey): RunState => push({ ...s, work: key, stopped: false }, { t: "work", key });

/** The work is done: its line keeps one result, "✓ Searched the registry · Found 254 hotels, 214 with email". */
function finishWork(s: RunState, result: string): RunState {
  const i = s.feed.findLastIndex((e) => e.t === "work");
  const doneAt = Date.now();
  return { ...s, work: null, feed: s.feed.map((e, j) => (j === i && e.t === "work" ? { ...e, result, doneAt } : e)) };
}

/** The verb of the folded work log (Apollo's "Hustled for 6 seconds", in plain words): "Searched for 7s". */
export const WORK_VERB: Record<WorkKey, string> = { find: "Searched", unlock: "Worked", write: "Wrote", setup: "Worked", send: "Worked", retry: "Worked" };

/**
 * What a piece of work drew on, as quiet chips inside its open fold (after Beautiful UI's ToolChips, MIT): the Saella
 * sources and settings behind the notes, not the notes again. Keeping the already-unlocked emails used nothing.
 * Backend: the tool calls of that step (PRD-03 AC-AG-S-01..05), by their user-facing names.
 */
export function workTools(s: RunState, key: WorkKey): string[] {
  if (key === "find") return ["Company registry", "Email check"];
  if (key === "unlock") return s.unlock === "kept" ? [] : ["Email unlock", "Credits"];
  if (key === "write") return ["Company settings", "Agent instructions"];
  if (key === "setup") return ["Campaigns", "Sending settings"];
  return ["Campaigns", "Sender mailbox"];
}

/** "7s", "1m 5s": how long a piece of work took, for its folded line. */
export const workTime = (ms: number) => {
  const sec = Math.max(1, Math.round(ms / 1000));
  return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`;
};

/**
 * The working notes inside the fold, one per phase of the work ("Searching the registry for hotels in Da Nang and Nha
 * Trang"), and the phase running now (`at`; all done once the work has its result). Keeping to the already-unlocked
 * emails has no phases: only its result line.
 */
export function workPhases(s: RunState, key: WorkKey): { phases: string[]; at: number } {
  let phases: string[] = [];
  let at = 0;
  if (key === "find") {
    phases = [`Searching the registry for hotels ${where(s)}`, "Checking which hotels have an email"];
    at = checking(s) ? 1 : 0;
  }
  if (key === "unlock") phases = s.unlock === "kept" ? [] : [`Unlocking ${n(unlockCost(s))} locked emails`];
  if (key === "write") {
    phases = seqCount(s) === 3 ? ["Writing Day 1", "Writing Day 4 for hotels that don't open", "Writing Day 8 for hotels that open but don't click"] : ["Writing the email"];
    const k = writeSpans(s).findIndex(([, b]) => s.write < b);
    at = k < 0 ? phases.length - 1 : k;
  }
  if (key === "setup") phases = ["Setting up the campaign: name, audience, sender and send window"];
  if (key === "send") phases = [seqCount(s) === 3 ? "Sending Day 1" : "Sending the email"];
  if (key === "retry") phases = [`Sending again to the ${n(BOUNCES.temporary)} temporary bounces`];
  return { phases, at };
}

/** Where the hotels are, in a sentence: "in Da Nang and Nha Trang", "along the central coast". */
const where = (s: RunState) => (scopeOf(s).key === "dn" ? `in ${scopeOf(s).short}` : `along ${scopeOf(s).short}`);
const upper = (t: string) => t[0].toUpperCase() + t.slice(1);

/** The agent's last words, by how the send ended; `lead` goes first in the same message (what just happened). */
function closingSay(s: RunState, lead?: string) {
  // The question that used to end here ("Anything else I can do?") is now the what-next block's lead (nextSteps).
  const last = s.deferred
    ? `The rest goes out ${SEND_LIMIT.resets}.`
    : s.gate === "now"
      ? "That's everything for now. I'll tell you as soon as more hotels reply."
      : s.gate === "schedule"
        ? `All set: ${day1Word(s)} goes out ${SCHEDULE_AT}.`
        : "I've kept the campaign as a draft, so nothing has been sent.";
  return lead ? `${lead}\n\n${last}` : last;
}

/** The run is over: the agent's last words, then one closing line with the time and the credits it used (PATTERNS 9.18).
 *  A run stopped by the daily limit ends here too, saying what is still queued, so it never ends on a spinner. */
export function finishRun(s: RunState, now: number, lead?: string): RunState {
  const ms = Math.max(0, now - s.startedAt);
  const head = s.deferred ? `${n(s.sent)} of ${n(recipients(s))} sent today · ${n(s.deferred)} queued for ${SEND_LIMIT.resets}` : `Done${s.gate !== "now" ? " · not sent" : ""}`;
  const text = `${head} · ${duration(ms)} · ${s.credits ? `${plural(s.credits, "credit")} used` : "No credits used"}`;
  return push({ ...s, done: true, endedAt: now }, { t: "say", text: closingSay(s, lead) }, { t: "closing", text }, nextSteps(s));
}

/**
 * What next, once the job is over (designer 2026-11-30, Gemini's follow-ups, as the dock's page answers): actions that
 * open the real screen where the next step happens, picked by how the send ended. Never something the app can't do.
 */
function nextSteps(s: RunState): NewEntry {
  const go = (key: string, text: string, say: string, label: string, href: string) => ({ key, text, reply: { say, link: { label, href } } });
  const more = go("more", "Find hotels in another area", "Find companies lists every hotel Saella has; set the area and industry there, or tell me where and I'll start a new task.", "Open Find companies", "/companies");
  const items =
    s.gate === "draft"
      ? [
          go("draft", "Open the draft campaign", "Your draft is in Campaigns: change the emails or the audience, then send it from there.", "Open Campaigns", "/campaigns"),
          more,
        ]
      : s.gate === "schedule"
        ? [
            go("scheduled", "Review the scheduled send", "The send waits in Campaigns until it goes out; you can change the time or the emails before then.", "Open Campaigns", "/campaigns"),
            more,
          ]
        : [
            go("overview", "Watch opens and replies on Overview", "Overview counts this send with the rest of the week: opens, replies and who wants to meet.", "Open Overview", "/overview?window=7"),
            go("campaign", "Open the campaign", "The campaign keeps its emails and every batch sent; the follow-ups go out from there.", "Open Campaigns", "/campaigns"),
            more,
          ];
  return { t: "pageFollow", form: "actions", lead: "What would you like to do next?", items };
}

/** Day 1 is out to everyone (after any retry): the agent proposes Day 4 for its own OK, or the run ends with one email. */
export function afterDay1(st: RunState, now: number, lead: string): RunState {
  if (seqCount(st) === 3) return push({ ...st, fu: { ...st.fu, 4: "ask" } }, { t: "say", text: `${lead}\n\n${followSay(st, 4)}` }, { t: "followup", day: 4 });
  return finishRun(st, now, lead);
}

const withResults = (st: RunState) => (st.feed.some((e) => e.t === "card" && e.card === "results") ? st : push(st, { t: "card", card: "results" }));

/** Why the agent proposes a follow-up, and the question (the card under it asks the same, with its buttons). */
export function followSay(s: RunState, day: FollowDay) {
  const k = `**${n(followAudience(s, day))}**`;
  return day === 4
    ? `${k} hotels haven't opened Day 1 yet. A short nudge with a new subject line often gets a second look. Should I send them the Day 4 follow-up?`
    : `${k} hotels opened Day 1 but didn't click. They've read it, so I'd offer one small next step: a free sample box. Should I send them the Day 8 follow-up?`;
}

/** One tick of the running work. Returns the next state; when the work is complete, reports it and moves on. */
export function tick(s: RunState, now: number): RunState {
  if (!running(s)) return s;
  const sc = scopeOf(s);
  if (s.work === "find") {
    if (!checking(s)) return { ...s, found: s.found + 1 };
    const next = { ...s, checked: s.checked + 1 };
    if (next.checked < ROWS) return next;
    // Found and checked: the line, the list, then the unlock question with its number in bold.
    const st = finishWork(next, `Searched the registry · Found ${n(sc.found)} hotels, ${n(sc.email)} with email`);
    return askNext(
      push(st, { t: "card", card: "list" }, {
        t: "say",
        text: `I found **${n(sc.found)}** hotels ${where(st)}, and **${n(sc.email)}** of them have an email. **${n(unlockCost(st))}** of those emails are locked: unlocking them lets me write to every hotel. Which emails should I use?`,
        src: ["registry"],
      }),
      "unlock"
    );
  }
  if (s.work === "unlock") {
    const next = { ...s, unlocking: s.unlocking + 1 };
    if (next.unlocking < UNLOCK_TICKS) return next;
    const st = finishWork(next, `Unlocked ${n(unlockCost(s))} emails · ${plural(unlockCost(s), "credit")}`);
    return askNext(push(st, { t: "say", text: `Done: all **${n(recipients(st))}** hotels can now get your email. ${SEQ_WHY}` }), "seq");
  }
  if (s.work === "retry") {
    const next = { ...s, retried: Math.min(BOUNCES.temporary, s.retried + RETRY_STEP) };
    if (next.retried < BOUNCES.temporary) return next;
    const st = finishWork(next, `Sent again to ${n(BOUNCES.temporary)} · all delivered`);
    return afterDay1(st, now, `All **${n(BOUNCES.temporary)}** went through this time. Day 1 has now reached **${n(stats(st).delivered)}** of **${n(recipients(st))}** hotels.`);
  }
  if (s.work === "write") {
    const next = { ...s, write: s.write + 1 };
    if (next.write < writeTicks(s)) return next;
    // Written: the line, the sequence, then the campaign setup straight on (no question in between).
    const said =
      seqCount(s) === 3
        ? "Here are your **3** emails. Day 1 goes to every hotel; Day 4 and Day 8 only go to hotels that don't open or click. I'm setting up the campaign now."
        : "Here's your email. I'm setting up the campaign now.";
    return startWork(push(finishWork(next, `Wrote ${emailsWord(s)}`), { t: "card", card: "emails" }, { t: "say", text: said, src: ["instructions"] }), "setup");
  }
  if (s.work === "setup") {
    const next = { ...s, setup: s.setup + 1 };
    if (next.setup < SETUP_FIELDS.length) return next;
    const st = finishWork({ ...next, campaign: true }, "Created the campaign · draft saved");
    const said = `The campaign is saved as a draft, and nothing goes out until you approve it. When should I send ${day1Word(st)} to the **${n(recipients(st))}** hotels?`;
    return push(st, { t: "card", card: "campaign" }, { t: "say", text: said }, { t: "gate" });
  }
  if (s.work === "send") {
    const total = recipients(s);
    const cap = sendCap(s);
    // The daily limit is a wall the send stops at (limit demo); the rows past it are queued, not failed.
    const wall = Math.min(cap, s.sent + sendsLeftToday(s));
    const drop = mailboxDropAt(s);
    const next = { ...s, sent: Math.min(wall, drop, s.sent + SEND_STEP) };
    // The mailbox disconnects (mailbox demo): the send pauses where it is, nothing is lost, and only reconnecting helps.
    if (next.sent >= drop)
      return push(
        { ...next, halt: "mailbox" },
        { t: "say", text: "I lost the connection to your mailbox, so I've paused the send." },
        { t: "halt" }
      );
    if (next.sent < wall) return next;
    // Today's limit reached before the end: stop with what went out, say when the rest goes, and end the run.
    if (wall < cap) {
      const left = total - next.sent;
      const st = withResults(finishWork({ ...next, deferred: left }, `Sent ${day1Word(s)} to ${n(next.sent)} of ${n(total)} · ${n(left)} queued for ${SEND_LIMIT.resets}`));
      return finishRun(
        st,
        now,
        `That's today's sending limit on ${SEND_LIMIT.domain}: **${n(next.sent)}** of **${n(total)}** went out. The other **${n(left)}** are queued and go out ${SEND_LIMIT.resets}. Nothing is lost.${seqCount(s) === 3 ? " I'll propose the follow-ups once Day 1 is out to everyone." : ""}`
      );
    }
    // Send to a few first: stop at 20 and ask for the rest.
    if (cap < total) {
      const st = finishWork(next, `Sent ${day1Word(s)} to the first ${FIRST} · ${FIRST} delivered, 0 bounced`);
      return push({ ...st, rest: "ask" }, { t: "rest" });
    }
    // Day 1 comes back with bounces (partial demo): lead with the counts, and ask before retrying the temporary ones.
    if (s.demo === "partial" && !s.bounce) {
      const st = withResults(finishWork({ ...next, bounce: "ask" }, `Sent ${day1Word(s)} to ${n(total - BOUNCES.total)} of ${n(total)} · ${n(BOUNCES.total)} bounced`));
      return push(st, { t: "say", text: `${upper(day1Word(s))} is out, but **${n(BOUNCES.total)}** emails bounced.` }, { t: "bounce" });
    }
    const rest = s.rest === "yes";
    const st = withResults(finishWork(next, rest ? `Sent ${day1Word(s)} to the other ${n(total - FIRST)}` : `Sent ${day1Word(s)} to ${n(total)}`));
    // Day 1's results are in: the agent proposes Day 4 for its own OK; Day 8 comes once Day 4 is decided.
    return afterDay1(st, now, `${upper(day1Word(s))} went out to all **${n(total)}** hotels, and **1** has already replied: ${FIRST_REPLY.company}. You can draft an answer from the results above.`);
  }
  return s;
}

/** First-hour results, from what has been sent so far. Rates are counted by rateKpi (PATTERNS 9.7). */
export function stats(s: RunState) {
  const sent = s.sent;
  // The partial demo's bounces: all 16 until the temporary ones are retried, then only the addresses that don't exist.
  const bounced = s.bounce ? (s.bounce === "retry" && s.retried >= BOUNCES.temporary ? BOUNCES.gone : BOUNCES.total) : Math.round(sent * 0.009);
  const delivered = sent - bounced;
  const r = (x: number) => Math.round(delivered * x);
  return { sent, bounced, delivered, opened: r(0.29), clicked: r(0.07), replied: resultsIn(s) ? 1 : 0 };
}

/** Who a follow-up goes to, from Day 1's opens and clicks: Day 4 didn't open, Day 8 opened but didn't click. */
export function followAudience(s: RunState, day: FollowDay) {
  const x = stats(s);
  return day === 4 ? x.delivered - x.opened : x.opened - x.clicked;
}

/** What the agent offers at each stop: before sending, after "not now" on the rest, and once the run is over. The
 *  follow-ups have their own cards, so nothing here asks about them. */
export function suggestions(s: RunState): { id: SuggestionId; text: string }[] {
  if (s.mode !== "run" || running(s) || !s.seq || s.stopped || s.rest === "ask" || s.ask || s.halt || s.bounce === "ask") return [];
  if (s.rest === "no") return [{ id: "rest", text: `Send to the other ${n(recipients(s) - FIRST)}` }];
  if (waitingOk(s) || s.gate === "draft" || s.gate === "schedule") {
    const o: { id: SuggestionId; text: string }[] = [];
    if (s.gate) o.push({ id: "sendnow", text: "Send it now instead" });
    if (!s.short) o.push({ id: "short", text: "Make the emails shorter" });
    if (!s.noPrice) o.push({ id: "price", text: "Remove the price line" });
    if (!s.tested) o.push({ id: "test", text: "Send a test to my inbox" });
    return o.slice(0, 3);
  }
  if (s.done && s.gate === "now") {
    const o: { id: SuggestionId; text: string }[] = [];
    // "Draft a reply" sits on the results card, next to the reply: not repeated here.
    // More hotels would only queue behind today's limit (limit demo): not offered then.
    if (!s.qn && !s.deferred) o.push({ id: "qn", text: "Add hotels in Quy Nhon" });
    if (!s.weekly) o.push({ id: "weekly", text: "Send me a report every Monday" });
    return o;
  }
  return [];
}

/** The campaign exists once its setup is done: from then on the chat sits under it in the task list. */
export const hasCampaign = (s: RunState) => s.campaign;

// ---------- requests the platform can't do ----------

/** Out-of-scope rule for the typed words, or undefined when Saella can do it (simple and deterministic for the mock). */
export const outOfScope = (text: string) => OUT_OF_SCOPE.find((r) => r.match.test(text));

/**
 * The agent's answer to an out-of-scope ask: one line, then 2–3 rows it can do (Unify's ↳ list): the closest real
 * page first, then what this run can do now (or the sample job before one starts), then plain pages to fill up.
 */
export function outOfScopeReply(s: RunState, rule: (typeof OUT_OF_SCOPE)[number]): { text: string; rows: AltRow[] } {
  const now: AltRow[] = !s.job
    ? [{ kind: "job", text: "Email hotels in Da Nang and Nha Trang about the new tiles" }]
    : suggestions(s).map((x) => ({ kind: "act", id: x.id, text: x.text }));
  const rows: AltRow[] = [...rule.alternatives.map((a) => ({ kind: "link" as const, ...a })), ...now];
  for (const a of FALLBACK_ALTERNATIVES) if (rows.length < 2 && !rows.some((r) => r.kind === "link" && r.href === a.href)) rows.push({ kind: "link", ...a });
  return { text: `Sorry, I can't ${rule.what} yet. Here's what I can do instead. Would one of these help?`, rows: rows.slice(0, 3) };
}

export { SCHEDULE_AT };
export type { ScopeKey, SeqKey };
