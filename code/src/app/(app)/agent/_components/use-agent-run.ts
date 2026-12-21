"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SentFile } from "@/components/features/agent-chat/data";
import type { SocialMedia } from "@/lib/mock/social";
import { addCredits, readCreditBalance, spendCredits } from "@/lib/mock/credits";
import { getContacts, restoreContacts } from "@/lib/mock/contacts";
import { companies } from "@/lib/mock/companies";
import { type CleanFix, applyCleanFixes, rememberUpload } from "@/lib/mock/lead-agent";
import { quoteUnlock, readUnlocked, unlockCompanies } from "@/lib/mock/unlocks";
import { AGENT_USER, DEMOS, type Demo, hasPrice } from "@/lib/mock/agent-run";
import { closeAgentDetail, openAgentDetail, openAgentDock, setAgentDockAvailable, setAgentStatuses, useDockPrefill } from "@/lib/mock/agent-status";
import { setupActions } from "@/lib/mock/setup-progress";
import { type Brief, briefGap, briefQuestion, farPlace, fillFromOption, fillFromText, firstBrief, hasSite, isFreeQuestion, isOutreach, noDataSay, oneCompany, scopeFor } from "./brief";
import { asksForJob, isThanks, jobAnswer } from "./finished";
import { dataAnswer } from "./guide";
import { isAsking, isContinue, isJustNo, isPlainNo, isPlainYes, isRefusal } from "./plain-yes";
import { type LeadsContext, type LeadsTask, leadsDescribe, leadsText, runLeadsTask, startLeads as leadsStart } from "./leads-session";
import { type FollowItem, type PageRef, askInto, pageFollow, pageOf, pageQuestions, pageText, startPage } from "./page-answers";
import type { ChoiceOption } from "./choice-card";
import { TASK_SUGGESTIONS, routeTask, taskDef } from "./tasks";
import { claim, claimedElsewhere, companyIdOf, release } from "./list-edits";
import { landUnlocked, outreachKey, syncOutreach } from "./run-records";
import { syncInboxReplies, type InboxDraft } from "./tasks/inbox-data";
import { syncMerges, type LeadsDraft } from "./tasks/leads-data";
import { syncSocialPost } from "./tasks/social";
import type { SocialDraft } from "./tasks/social-flow";
import {
  addPhotos,
  answerTask as taskAnswer,
  beginTask,
  goTask,
  resumeTask,
  retryItem,
  runTaskNow,
  startTask,
  stopTask,
  taskBusy,
  taskKey,
  taskText,
  taskTick,
  taskTickMs,
  updateDraft,
} from "./tasks/engine";
import type { TaskDraft } from "./tasks/types";
import {
  type AltRow,
  type Ask,
  BEAT_MS,
  type Edit,
  UNDO_MS,
  type Entry,
  type RunState,
  batchCost,
  batchRows,
  batchSize,
  beat,
  busy,
  chatName,
  emailChange,
  firstEdits,
  freshRun,
  missedSay,
  firstReply,
  lockedRows,
  n,
  needsYou,
  nextWho,
  PAUSED_SAY,
  outOfScope,
  outOfScopeReply,
  planChange,
  push,
  recipients,
  replyWords,
  running,
  sendAt,
  sentBefore,
  wrapSay,
  startWork,
  spoken,
  target,
  tick,
  tickMs,
} from "./run-model";

/** Another day or time than the card's, typed at the review. */
const OTHER_DAY = /\b(?:mon|tues?|wednes|thurs?|fri|satur|sun)day\b|\b(?:tomorrow|tonight|next week|next month|weekend)\b|\bat \d{1,2}\b|thứ (?:hai|ba|tư|năm|sáu|bảy)|chủ nhật|ngày mai|tuần sau/i;

/** An address typed for what they sell. */
const NO_SITE = "I can't tell what you sell from the address alone. What is it, who should I reach, and where?";

/** How the user answered a question: a pick on its rows (a check pill), or the composer (a bubble). */
type Via = "pill" | "bubble";

/** The demo case for a new job, from `?demo=` on the page (lib/mock/agent-run DEMOS); none on the server. */
function demoFromUrl(): Demo | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("demo");
  return DEMOS.find((d) => d === v) ?? null;
}

/** One chat of this session and the run in it. */
export type LiveChat = { id: number; s: RunState };
let chatId = 0;

/**
 * One chat's timers (RunClocks mounts one per chat), so a job goes on whatever chat is open: its Undo window ends, its
 * send, its updates and its items move, and what it did lands in Posts and the Inbox. Each waits at its own gate.
 */
export function RunClock({ id, s, setRun }: LiveChat & { setRun: (id: number, f: (s: RunState) => RunState) => void }) {
  const setS = useCallback((f: (s: RunState) => RunState) => setRun(id, f), [id, setRun]);

  // One tick at a time: each counter moves on a timer, so the work runs at a readable pace.
  const isRunning = running(s);
  const delay = tickMs(s);
  const tickKey = `${s.work}:${s.found}:${s.checked}:${s.write}:${s.sent}:${isRunning}`;
  useEffect(() => {
    if (!isRunning) return;
    const t = window.setTimeout(() => setS((cur) => tick(cur)), delay);
    return () => window.clearTimeout(t);
    // tickKey stands for every counter that moves the timer on.
  }, [tickKey, isRunning, delay, setS]);

  // Send's Undo window (designer 2026-12-15): when it ends with no Undo, the send runs exactly as it would have.
  const pendingUntil = s.pending ? s.pending.at + UNDO_MS : 0;
  useEffect(() => {
    if (!pendingUntil) return;
    const t = window.setTimeout(() => setS((cur) => (cur.pending ? { ...cur, pending: null } : cur)), Math.max(0, pendingUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [pendingUntil, setS]);

  // A task of another type (social, inbox, leads) moves on its own timer: the next step, or the next item.
  const taskOn = taskBusy(s.task);
  const tKey = taskKey(s);
  const tDelay = taskTickMs(s);
  useEffect(() => {
    if (!taskOn) return;
    const t = window.setTimeout(() => setS((cur) => taskTick(cur)), tDelay);
    return () => window.clearTimeout(t);
  }, [tKey, taskOn, tDelay, setS]);

  // A social post the agent scheduled or published lands in Posts at once, and follows each page as it goes out.
  const exec = s.feed.findLast((e) => e.t === "texec");
  const socialExec = exec?.t === "texec" && exec.snap.kind === "social" ? exec : null;
  const execKey = socialExec ? `${socialExec.id}:${socialExec.items.map((x) => socialExec.states[x.id]).join()}:${s.task?.stopped}` : "";
  useEffect(() => {
    if (socialExec) syncSocialPost(socialExec.snap as SocialDraft, socialExec.items, socialExec.states, s.task?.stopped);
    // execKey stands for the entry, each page's state and Stop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [execKey]);

  // Inbox replies the agent sent land in Social › Inbox as each goes out, so its unanswered counts drop.
  const inboxExec = exec?.t === "texec" && exec.snap.kind === "inbox" ? exec : null;
  const inboxKey = inboxExec ? `${inboxExec.id}:${inboxExec.items.map((x) => inboxExec.states[x.id]).join()}` : "";
  useEffect(() => {
    if (inboxExec) syncInboxReplies(inboxExec.id, inboxExec.snap as InboxDraft, inboxExec.items, inboxExec.states);
    // inboxKey stands for the entry and each reply's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inboxKey]);

  // A merge lands in Self-upload pair by pair, its flags at the end.
  const leadsExec = exec?.t === "texec" && exec.snap.kind === "leads" ? exec : null;
  const leadsKey = leadsExec ? `${leadsExec.id}:${leadsExec.items.map((x) => leadsExec.states[x.id]).join()}` : "";
  useEffect(() => {
    if (leadsExec) syncMerges(leadsExec.snap as LeadsDraft, leadsExec.items, leadsExec.states);
    // leadsKey stands for the entry and each pair's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadsKey]);

  // An outreach send lands where the chat says it is: Leads › Unlocked, Campaigns, Templates and the reports.
  const runKey = outreachKey(s);
  useEffect(() => {
    if (runKey) syncOutreach(s);
    // runKey stands for what went out so far.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  // Step 4: the agent's updates come in one after another (the days between them played fast), until one needs the
  // user (a reply) or the batch is wrapped up.
  const reporting = s.mode === "run" && s.step === "report";
  const beatKey = `${s.batch}:${s.beat}:${reporting}`;
  useEffect(() => {
    if (!reporting) return;
    const t = window.setTimeout(() => setS((cur) => beat(cur)), BEAT_MS);
    return () => window.clearTimeout(t);
  }, [beatKey, reporting, setS]);

  // Companies shown in a chat prove the setup step "Saella shows your data" (AC-ORG-GS-08: a real search, not the chat
  // opening), on the Overview checklist and in Getting started alike.
  const showedCompanies = s.feed.some((e) => e.t === "companies");
  useEffect(() => {
    if (showedCompanies) setupActions.dataShown();
  }, [showedCompanies]);
  return null;
}

/**
 * The agent's chats of this session, and the one open. Called once, by AgentRunProvider in the app shell, so every run
 * lives across pages: the /agent page and the dock beside other pages read and drive the open one (useAgentRun).
 * Starting something else never ends a job (designer 2026-12-16): the chat open before stays in Recents, its run going on
 * behind (RunClock), and opens again as it stands then. `s` and every action below are the open chat's.
 */
export function useAgentRunState() {
  const [{ list, open }, setChats] = useState<{ list: LiveChat[]; open: number }>(() => ({ list: [{ id: 0, s: freshRun() }], open: 0 }));
  const s = list.find((c) => c.id === open)!.s;
  const setRun = useCallback(
    (id: number, f: (s: RunState) => RunState) =>
      setChats((cur) => {
        const c = cur.list.find((x) => x.id === id);
        const next = c && f(c.s);
        return !c || next === c.s ? cur : { ...cur, list: cur.list.map((x) => (x.id === id ? { id, s: next! } : x)) };
      }),
    []
  );
  const setS = (next: RunState | ((s: RunState) => RunState)) => setRun(open, typeof next === "function" ? next : () => next);
  /** A new chat with this run in it, opened. The others stay, but one the user never wrote in. */
  const openNew = (run: RunState) => {
    const id = ++chatId;
    closeAgentDetail();
    setViewed(null);
    setChats((cur) => ({ list: [...cur.list.filter((c) => spoken(c.s)), { id, s: run }], open: id }));
  };
  /** Opens a chat of this session, as it stands now. */
  const show = (id: number) => {
    closeAgentDetail();
    setViewed(null);
    setChats((cur) => (cur.list.some((c) => c.id === id) ? { list: cur.list.filter((c) => c.id === id || spoken(c.s)), open: id } : cur));
  };
  // A past chat open read-only (past-chats.ts), shown in place of the open run on /agent and in the dock; every run
  // and its timers go on untouched. A prompt handed to the dock (openAgent({ prompt })) brings the open run back:
  // `n` is the dock prefill's count when the past chat was opened.
  const [viewed, setViewed] = useState<{ id: string; n: number } | null>(null);
  const prefillN = useDockPrefill().n;
  const viewing = viewed && viewed.n === prefillN ? viewed.id : null;
  /** Opens a past chat read-only. */
  const view = (id: string) => {
    closeAgentDetail();
    setViewed({ id, n: prefillN });
  };
  const update = (f: (s: RunState) => RunState) => setS(f);
  const say = (st: RunState, text: string, extra: Partial<Extract<Entry, { t: "say" }>> = {}) => push(st, { t: "say", text, ...extra });
  const answered = (st: RunState, text: string, via: Via) => push({ ...st, ask: null }, via === "pill" ? { t: "picked", text } : { t: "user", text });

  // The sidebar's Agent button and the bubble show the state of every chat (a spinner while one works, a count or a dot
  // when one needs you). The runs outlive the page, so nothing resets this on leaving /agent.
  const statuses = list.map((c) => ({ id: c.id, running: busy(c.s), needsYou: needsYou(c.s), title: chatName(c.s) }));
  const statusKey = JSON.stringify(statuses);
  useEffect(() => {
    setAgentStatuses(statuses);
    // statusKey stands for every chat's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusKey]);
  // A conversation to dock beside other pages.
  const hasRun = s.mode === "run";
  useEffect(() => setAgentDockAvailable(hasRun), [hasRun]);

  /** Step 1 is read: the search runs (step 2). */
  const find = (st: RunState, brief: Brief): RunState => startWork({ ...st, brief, scope: scopeFor(brief), found: 0, checked: 0 }, "find");

  /**
   * The outreach job begins from the user's one sentence (step 1): straight to the search when it says who and where,
   * else one short follow-up with ↳ options. The `?demo=` case is read here, so it can be switched without a reload.
   */
  const beginJob = (st: RunState, cmd: string): RunState => {
    const brief = firstBrief(cmd);
    const at = { ...st, mode: "run" as const, job: true, demo: demoFromUrl(), startedAt: Date.now() };
    const base = push({ ...at, ...firstEdits({ ...at, brief, scope: scopeFor(brief) }, cmd) }, { t: "user", text: cmd });
    // "Hue and Bangkok": the part it has is searched, the other is said.
    if (!briefGap(brief)) return find(brief.noData ? say(base, `${noDataSay(brief.noData)} I'll look in ${brief.area}.`) : base, brief);
    return { ...say({ ...base, brief }, briefQuestion(brief).say), ask: "brief" };
  };

  /** Something Saella can't do: one line and 2–3 rows it can do instead, never a pretend run. */
  const declined = (st: RunState, text: string): RunState | null => {
    const rule = outOfScope(text);
    if (!rule) return null;
    return push({ ...st, mode: "run" }, { t: "user", text }, { t: "oos", ...outOfScopeReply(st, rule) });
  };

  /**
   * A question it has no answer for ("How are my emails doing?", designer 2026-12-15): says so, then what it can do.
   * Beside a page with its own questions (the dock) only those, answered at once (designer 2026-12-15: 7 pills were
   * too many); elsewhere one job per feature, put in the composer, not sent (as the start page). No credits, no plan.
   */
  const freeQuestion = (st: RunState, text: string): RunState | null => {
    if (!isFreeQuestion(text)) return null;
    const page = typeof window === "undefined" ? null : pageOf(window.location.pathname, window.location.search);
    const asks: AltRow[] = page ? pageQuestions(page).map((q) => ({ kind: "ask" as const, text: q.text, page, key: q.key })) : [];
    const jobs: AltRow[] = TASK_SUGGESTIONS.map((t) => ({ kind: "fill" as const, text: t.label, fill: t.fill }));
    const say = asks.length
      ? `**I can't answer that here yet.**\n\nI can answer these about ${page!.name}. Or tell me the job in one line.`
      : "**I can't answer that here yet.**\n\nI can do one of these for you. Or tell me the job in one line.";
    return push({ ...st, mode: "run" }, { t: "user", text }, { t: "oos", text: say, rows: asks.length ? asks : jobs });
  };

  /** Asks with a place of their own in the app, so they never start a sales job: the week's report (Overview's own
   *  answer), unlocking by hand, an email to one company. */
  const pointed = (st: RunState, text: string): RunState | null => {
    const overview = pageOf("/overview");
    if (overview && /\breport\b/i.test(text) && /\bweek/i.test(text)) return askInto({ ...st, mode: "run" }, overview, "week", text);
    const to = (say: string, rows: AltRow[]) => push({ ...st, mode: "run" }, { t: "user", text }, { t: "oos", text: say, rows });
    if (/^(?:please\s+)?unlock\b/i.test(text))
      return to("**You can unlock emails in Find companies.**\n\nOr tell me who to reach: I unlock their emails when you send.", [{ kind: "link", text: "Find companies", href: "/companies" }]);
    const one = oneCompany(text);
    if (one)
      return to(`**I can't write to one company on its own yet.**\n\nWrite it as a template and send it to ${one}, or tell me a group to reach.`, [
        { kind: "link", text: "Write an email template", href: "/templates" },
        { kind: "fill", text: TASK_SUGGESTIONS[0].label, fill: TASK_SUGGESTIONS[0].fill },
      ]);
    return null;
  };

  /** Nothing the agent does ("Book a flight", "hi"): one line and the jobs it has. An address alone: it asks what they
   *  sell, the brief's own question. */
  const notAJob = (st: RunState, text: string): RunState | null => {
    if (isOutreach(text)) return null;
    if (hasSite(text)) {
      const brief: Brief = { product: "your product", target: null, area: null };
      const base = push({ ...st, mode: "run", job: true, demo: demoFromUrl(), startedAt: Date.now() }, { t: "user", text });
      return { ...say({ ...base, brief }, NO_SITE), ask: "brief" };
    }
    const hi = /^(?:hi|hello|hey|good (?:morning|afternoon|evening)|xin chào|chào)(?:[\s,!.]|$)/i.test(text);
    const jobs: AltRow[] = TASK_SUGGESTIONS.map((t) => ({ kind: "fill" as const, text: t.label, fill: t.fill }));
    return push({ ...st, mode: "run" }, { t: "user", text }, { t: "oos", text: `**${hi ? "Hi! What can I do for you?" : "I can't do that yet."}**\n\nI can do one of these for you. Or tell me the job in one line.`, rows: jobs });
  };

  /** Where words with no job open go: an answer, a task of its own type, else outreach when they name what to sell or to
   *  whom. The same for the first message and any later one. */
  const route = (st: RunState, text: string): RunState => {
    const kind = routeTask(text);
    return (
      pointed(st, text) ?? dataAnswer(st, text) ?? freeQuestion(st, text) ?? (kind ? beginTask(st, kind, text) : (notAJob(st, text) ?? beginJob(st, text)))
    );
  };

  /** A new chat from the start page: the task type the sentence asks for (social, inbox, leads), else the outreach job. */
  const start = (text: string, files: SentFile[] = []) => {
    const cmd = text.trim();
    if (files.length) return sendFiles(freshRun(), openNew, cmd, files);
    if (!cmd) return;
    const fresh = freshRun();
    openNew(declined(fresh, cmd) ?? route(fresh, cmd));
  };

  // ---------- a task of another type (tasks/engine.ts) ----------

  /** The clarifying question's pill, or typed words. */
  const answerTask = (o: ChoiceOption) => update((cur) => (cur.ask === "task" ? taskAnswer(cur, o) : cur));
  /** "Start" on the Plan. */
  const startTaskRun = (said?: string) => {
    const t = s.task;
    if (!t || t.phase !== "plan" || paidFrom.current === s) return;
    const def = taskDef(t.kind);
    const cost = def.canStart(t.draft) ? (def.cost?.(t.draft) ?? 0) : 0;
    // Charged here, once, and only if the balance covers it: the card says so and offers Top up.
    if (cost && !spendCredits(cost, { kind: "agent", label: `${def.sentTitle} by the agent` }))
      return setS(push(s, ...(said ? [{ t: "user" as const, text: said }] : []), { t: "say", text: `You need ${n(cost - readCreditBalance())} more credits to start this. Nothing has started.` }));
    paidFrom.current = s;
    setS(startTask({ ...s, credits: s.credits + cost }, said));
  };
  /** The Review's one button. */
  const goTaskRun = () => update((cur) => goTask(cur));
  const retryTask = (entry: number, item: string) => update((cur) => retryItem(cur, entry, item));
  /** A change made in the Preview modal or by a fix on a step (Add photo). */
  const updateTask = (f: (d: TaskDraft) => TaskDraft) => update((cur) => updateDraft(cur, f));

  /** A row under an out-of-scope answer that starts the sample job. */
  const startJob = (text: string) => {
    if (s.job) return;
    // A chat that holds a task (done or not) keeps it: Stop, "yes" and "undo" there are about that task.
    if (s.task) return openNew(beginJob(freshRun(), text));
    update((cur) => (cur.job ? cur : beginJob(cur, text)));
  };

  /** A pick on the question's rows (keys 1/2 or a click). */
  const answer = (q: Ask, value: string, label: string) => {
    if (s.ask !== q) return;
    if (q === "brief") {
      const brief = fillFromOption(s.brief!, value);
      const st = answered(s, label, "pill");
      // A country picked while who buys it is still open: that is asked next.
      return setS(briefGap(brief) ? { ...say({ ...st, brief }, briefQuestion(brief).say), ask: "brief" } : find(st, brief));
    }
    if (q === "leads") return setS(runLeadsTask(answered(s, label, "pill"), value as LeadsTask));
    if (q === "leadsWho") return setS(leadsDescribe(answered(s, label, "pill"), value));
  };

  // ---------- step 2: the plan ----------

  // Every decision is the user speaking (PATTERNS 9.19 "Sau khi quyết"): a click echoes as a user bubble with the
  // button's words, a typed answer is its own bubble (`said`), never both.

  /** "Write the emails": the plan is approved, the agent writes the 3 emails for the first batch (step 3). */
  const approvePlan = (said = "Write the emails") => {
    if (s.step !== "plan") return;
    const feed = s.feed.map((e) => (e.t === "plan" && !e.outcome ? { ...e, outcome: "ok" as const, edit: s.edit, cost: batchCost(s, 1) } : e));
    setS(startWork(push({ ...s, feed, batch: 1, write: 0 }, { t: "user", text: said }), "write"));
  };

  /** A change typed at the plan: the agent says what it changed and the Plan card comes back under it, updated; the old
   *  one collapses to its box. */
  const editPlan = (st: RunState, text: string): RunState => {
    const c = planChange(st, text);
    const said = push(st, { t: "user", text });
    if (!c && isJustNo(text)) return say(said, "OK. Nothing is written yet. Tell me what to change, or press Write the emails when you're ready.");
    const far = !c && farPlace(text.replace(/^.*\b(?:in|to|around|near|ở|tại|sang)\s+/i, ""));
    if (far) return say(said, `${noDataSay(far)} The plan stays as it is.`);
    if (!c)
      return say(said, `Nothing is written yet. I can change who to reach, where to start or how many go first. Try "only 4–5 star" or "start with 20".`);
    const feed = said.feed.map((e) => (e.t === "plan" && !e.outcome ? { ...e, outcome: "changed" as const, edit: st.edit, cost: batchCost(st, 1) } : e));
    return push({ ...said, feed, edit: c.edit }, { t: "say", text: `Done: ${c.said}.${missedSay(c.missed)} Here's the plan now.` }, { t: "plan" });
  };

  // ---------- step 3: the review ----------

  // The state a charge or its refund was made from: a second click before the screen redraws acts on that same state, and
  // must not charge or refund again.
  const paidFrom = useRef<RunState | null>(null);

  /**
   * "Send to 50 hotels": the only gate. The batch's locked emails are unlocked and charged now, all or nothing (PATTERNS
   * 9.18); short of credits the card already says so and offers Top up (a typed "send" gets the shortfall and the card
   * again under it). Then Undo stays open for UNDO_MS on the work
   * line ("Sending to 50 hotels in 30s"), nothing out yet; after it the send runs. Emails 2 and 3 follow on the approved
   * rhythm.
   */
  const sendBatch = (said = "Send") => {
    if (s.step !== "review" || paidFrom.current === s) return;
    paidFrom.current = s;
    const paid = lockedRows(s).map(companyIdOf);
    const cost = paid.length;
    if (cost && !spendCredits(cost, { kind: "unlock", label: `Unlocked ${n(cost)} companies` })) {
      const feed = s.feed.filter((e) => !(e.t === "review" && !e.outcome));
      const short = `You need ${n(cost - readCreditBalance())} more credits to send this. Nothing has gone out.`;
      return setS(push({ ...s, feed }, { t: "user", text: said }, { t: "say", text: short }, { t: "review", batch: s.batch }));
    }
    const feed = s.feed.map((e) => (e.t === "review" && !e.outcome ? { ...e, outcome: "sent" as const } : e));
    const st = startWork(push({ ...s, feed, credits: s.credits + cost, charged: cost, sent: sentBefore(s) }, { t: "user", text: said }), "send");
    claim(s.startedAt, batchRows(s).filter((r) => r.email !== "free").map(companyIdOf));
    setS({ ...st, pending: { at: Date.now(), cost, paid } });
  };

  /**
   * Undo in Send's window: nothing went out, the credits come back (a refund in Billing › Usage), and the review is
   * back under the agent's answer. The thread keeps what happened: the Send bubble, then the user's "Undo"; the
   * review sent collapses to a muted "not sent" box. The pending work line goes: nothing ran.
   */
  const undoSend = (said = "Undo") => {
    if (!s.pending || paidFrom.current === s) return;
    paidFrom.current = s;
    const rows = batchRows(s);
    release(s.startedAt, rows.map(companyIdOf));
    // Another chat sent to some of these meanwhile, for free because this one had paid: those stay paid and unlocked.
    const kept = s.pending.paid.filter((id) => claimedElsewhere(s.startedAt, id) || readUnlocked().has(id));
    if (kept.length) landUnlocked(s, rows.filter((r) => kept.includes(companyIdOf(r))));
    const cost = s.pending.cost - kept.length;
    if (cost) addCredits(cost, { kind: "refund", label: "Send undone", of: "unlock" });
    const work = s.feed.findLastIndex((e) => e.t === "work");
    const review = s.feed.findLastIndex((e) => e.t === "review" && e.outcome === "sent");
    const feed = s.feed
      .map((e, j) => (j === review && e.t === "review" ? { ...e, outcome: "undone" as const } : e))
      .filter((_, j) => j !== work);
    const back = { ...s, feed, work: null, pending: null, step: "review" as const, credits: s.credits - cost };
    setS(push(back, { t: "user", text: said }, { t: "say", text: kept.length ? `Nothing went out. ${n(kept.length)} ${kept.length === 1 ? "email stays" : "emails stay"} unlocked: another chat is sending to ${kept.length === 1 ? "it" : "them"}. Send when it looks right.` : `Nothing went out${cost ? ", and your credits are back" : ""}. Send when it looks right.` }, { t: "review", batch: s.batch }));
  };

  /** "Edit email": the emails open in the result modal, where any part can be changed. */
  const editEmail = () => openAgentDetail("emails");

  // ---------- step 4: the reply ----------

  /** "Review reply": the agent's draft comes in under the update, with Send reply on it. */
  const reviewReply = () => update((cur) => (cur.replyDraft ? cur : push({ ...cur, replyDraft: true }, { t: "reply" })));
  /** The draft edited in place: the run keeps the words, and those are the ones sent. */
  const editReply = (text: string) => update((cur) => (cur.replySent ? cur : { ...cur, replyText: text }));

  /** Send reply: the draft stays as sent, its buttons become a quiet "Sent", and the updates go on (step 5). */
  const sendReply = (said = "Send reply") =>
    update((cur) => (!cur.replyDraft || cur.replySent || !replyWords(cur).trim() ? cur : push({ ...cur, replySent: true, step: "report" }, { t: "user", text: said })));

  // ---------- step 5: the next batch ----------

  /** "Start next batch": the agent writes the next batch's emails and repeats the review (step 3). "Not now" keeps the
   *  first batch running. */
  const nextBatch = (yes: boolean, said = yes ? "Start next batch" : "Not now") => {
    if (s.step !== "wrap") return;
    const feed = s.feed.map((e) => (e.t === "next" && !e.outcome ? { ...e, outcome: yes ? ("yes" as const) : ("no" as const), cost: batchCost(s, 2) } : e));
    const s0 = push({ ...s, feed }, { t: "user", text: said });
    if (!yes) return setS(say({ ...s0, step: "done" }, "OK. I'll keep an eye on the first batch and tell you when someone else replies."));
    setS(startWork({ ...s0, batch: s.batch + 1, beat: 0, write: 0 }, "write"));
  };

  // ---------- stop, resume, errors ----------

  const stop = (said?: string) =>
    update((prev) => {
      if (prev.task) return stopTask(prev);
      if (!running(prev)) return prev;
      const cur = said ? push(prev, { t: "user", text: said }) : prev;
      const text =
        cur.work === "send"
          ? `I've stopped sending: **${n(cur.sent - sentBefore(cur))}** sent, **${n(recipients(cur) - (cur.sent - sentBefore(cur)))}** not sent yet. Press Continue when you're ready and I'll send the rest.`
          : "I've stopped. Nothing has been sent. Press Continue whenever you're ready.";
      return say({ ...cur, stopped: true }, text);
    });

  /** Continue after a Stop: the live line moves under the "Stopped" message, so it stays at the end of the thread. */
  const resume = (said?: string) =>
    update((prev) => {
      if (prev.task) return resumeTask(prev);
      if (!prev.stopped) return prev;
      const cur = said ? push(prev, { t: "user", text: said }) : prev;
      const i = cur.feed.findLastIndex((e) => e.t === "work");
      const line = cur.feed[i];
      return { ...cur, stopped: false, feed: [...cur.feed.filter((_, j) => j !== i), line] };
    });

  /**
   * Reconnect mailbox (mailbox demo; mock: the real one is the sender's reconnect). The send picks up where it paused,
   * at no charge: the batch was paid at Send. The live line moves to the end of the thread, under the error card.
   */
  const reconnect = () =>
    update((cur) => {
      if (cur.halt !== "mailbox") return cur;
      const marked = cur.feed.map((e) => (e.t === "halt" ? { ...e, fixed: true } : e));
      const i = marked.findLastIndex((e) => e.t === "work");
      return { ...cur, halt: null, mailboxFixed: true, feed: [...marked.filter((_, j) => j !== i), marked[i]] };
    });

  /** Changes typed at the review ("make it shorter", "remove the price"): the emails change, each with Undo. */
  const editEmails = (st: RunState, edits: Edit[], missed: string[], text: string): RunState => {
    const next = edits.reduce(
      (x, id) =>
        id === "short"
          ? say({ ...x, short: true }, "Done: all 3 emails are now under 70 words.", { undo: "short", points: "emails" })
          : say({ ...x, noPrice: true }, "Done: I took the price line out of email 1.", { undo: "price", points: "emails" }),
      st
    );
    // "Remove the price and send it": the change is made, the send still waits for a plain yes.
    return missed.length || /\bsend\b|gửi/i.test(text) ? say(next, `${missedSay(missed)} Nothing is sent yet.`.trim()) : next;
  };

  const undo = (entryId: number, edit: Edit) =>
    update((cur) => {
      const feed = cur.feed.map((e) => (e.id === entryId && e.t === "say" ? { ...e, undone: true } : e));
      const back = edit === "short" ? { short: false } : { noPrice: false };
      return say({ ...cur, ...back, feed }, edit === "short" ? "I've put the full-length emails back." : "I've put the price line back.", { points: "emails" });
    });

  /** The start page in a new chat; the job open before goes on in Recents. */
  const newTask = () => openNew(freshRun());

  // ---------- a Leads session (leads-session.ts) ----------

  /** "Run with agent" on a Leads tab: a new chat in the dock (like New task). */
  const startLeads = (ctx: LeadsContext) => {
    openNew(leadsStart(ctx));
    openAgentDock();
  };

  /** "New post with agent" on Posts (designer 2026-12-09): a new chat in the dock where Saella asks what to post first;
   *  nothing runs until the user answers, and the answer starts the social task. */
  const askForPost = () => {
    openNew({ ...say({ ...freshRun(), mode: "run" }, "What do you want to post? Tell me what it's about, plus any offer or date."), ask: "post" });
    openAgentDock();
  };

  /** A task handed over from its own screen (Social › Inbox's "Let Saella reply"): a new chat in the dock (like New
   *  task), its steps running at once; the page underneath stays. The same task still under way in any chat (running, or
   *  its Review waiting) is not started twice: the click brings the dock back to it (designer 2026-12-08). */
  const startTaskInDock = (said: string, draft: TaskDraft) => {
    const underWay = [...list].reverse().find((c) => c.s.task?.kind === draft.kind && c.s.task.phase !== "done");
    if (underWay) show(underWay.id);
    else openNew(runTaskNow(freshRun(), said, draft));
    openAgentDock();
  };

  /** A follow-up at the end of a page answer: asked (or done) and answered in the same chat. */
  const followPage = (item: FollowItem) => setS(pageFollow(s, item));
  /** A page suggestion clicked in the dock (page-answers.ts): a new chat, sent and answered at once. */
  const askPage = (page: PageRef, key: string) => openNew(startPage(page, key));
  /** A page question picked under a reply: answered in this chat, the turns before it kept. */
  const askPageHere = (page: PageRef, key: string) => setS(askInto(s, page, key));

  const markEntry = (st: RunState, id: number, patch: Partial<Entry>): RunState => ({
    ...st,
    feed: st.feed.map((e) => (e.id === id ? ({ ...e, ...patch } as Entry) : e)),
  });

  /**
   * Unlock before emailing (PATTERNS 9.18): charged now, all or nothing, through the same unlock as the Leads screens,
   * so the tables and the balance move too. Then the companies go to New batch, picked. Short of credits the card
   * already says so and offers Top up. No: nothing unlocked, nothing charged.
   */
  const decideLeadsUnlock = (id: number, yes: boolean) => {
    const e = s.feed.find((x) => x.id === id);
    if (e?.t !== "leadsUnlock" || e.outcome) return;
    if (!yes) return setS(markEntry(s, id, { outcome: "no" }));
    const targets = companies.filter((c) => e.ids.includes(c.id));
    const { fresh, cost } = quoteUnlock(targets, readUnlocked());
    if (!unlockCompanies(targets, readCreditBalance())) return;
    setS(push(markEntry({ ...s, credits: s.credits + cost }, id, { outcome: "yes", unlocked: fresh.length, cost }), { t: "batch", ids: e.ids }));
  };

  /** The clean-up card: apply the fixes kept (`null`: Not now). Applied, the upload is done: it isn't offered again. */
  const decideClean = (id: number, kept: CleanFix[] | null) => {
    const e = s.feed.find((x) => x.id === id);
    if (e?.t !== "clean" || e.outcome) return;
    if (!kept) return setS(markEntry(s, id, { outcome: "skipped" }));
    const originals = applyCleanFixes(kept);
    const ids = new Set(originals.map((c) => c.id));
    rememberUpload(null);
    setS(markEntry(s, id, { outcome: "applied", applied: kept.length, originals, after: getContacts().filter((c) => ids.has(c.id)) }));
  };

  /** Undo on the applied clean-up: the contacts as they were, and the upload can be checked again. */
  const undoClean = (id: number) => {
    const e = s.feed.find((x) => x.id === id);
    if (e?.t !== "clean" || e.outcome !== "applied" || !e.originals) return;
    restoreContacts(e.originals, e.after ?? []);
    rememberUpload(e.upload);
    setS(markEntry(s, id, { outcome: "undone" }));
  };

  // ---------- attached files (designer 2026-12-16) ----------

  /** The job in this chat is over: nothing waits or runs in it but the updates still coming in. */
  const over = (st: RunState) => (st.task ? st.task.phase === "done" : st.job && !st.work && !st.ask && (st.step === "report" || st.step === "done"));

  /** Puts the files on the message just sent with `v`, and what the agent says about them right under it. */
  const withFiles = (st: RunState, v: string, files: SentFile[], note: string): RunState => {
    const i = st.feed.findLastIndex((e) => e.t === "user" && e.text === v);
    if (i < 0) return st;
    const noted = say(st, note);
    const feed = noted.feed.slice(0, -1).map((e, j) => (j === i && e.t === "user" ? { ...e, files } : e));
    return { ...noted, feed: [...feed.slice(0, i + 1), noted.feed.at(-1)!, ...feed.slice(i + 1)] };
  };

  /**
   * A message with files. Pictures go in a post: the one being made, or a new one. A contact list is the Upload contacts
   * dialog's job, a PDF or Word file can't be read here: both said at once. A message with a file never approves a card.
   * `at`: the chat it was sent in; `open`: how its answer is shown (a new chat from the start page, else this one).
   */
  const sendFiles = (at: RunState, put: (next: RunState) => void, v: string, files: SentFile[]) => {
    const st: RunState = { ...at, mode: "run" };
    const user = { t: "user" as const, text: v, files };
    if (files.some((f) => f.kind === "excel" || f.kind === "csv")) {
      const raw = files.find((f) => f.kind === "excel" || f.kind === "csv")?.raw;
      return put(push(st, user, { t: "oos", text: "I can't read a list in the chat. Upload it to your contacts, then tell me what to do with them.", rows: [{ kind: "upload", text: "Upload contacts", file: raw }] }));
    }
    const media = files.flatMap((f): SocialMedia[] => (f.kind === "image" && f.url ? [{ kind: "image", url: f.url }] : []));
    const doc = files.some((f) => f.kind === "pdf" || f.kind === "word");
    const unread = doc ? "I can't read PDF or Word files here. Paste the part that matters and I'll use it." : "";
    const post = st.task?.kind === "social" && !over(st);
    const idle = !st.job && !st.task && !st.leads && !st.page;
    if (media.length) {
      const also = (x: RunState) => (unread ? say(x, unread) : x);
      // The post being planned or written takes it.
      if (post && st.ask !== "task" && st.task!.phase !== "exec") return put(also(addPhotos(st, v, files, media)));
      const photos = [...st.photos, ...media];
      if (post && st.ask === "task")
        return put(v ? withFiles(taskText({ ...st, photos }, v), v, files, `I'll use your picture.${unread && ` ${unread}`}`) : say(push({ ...st, photos }, user), "Got it, I'll use your picture. What should the post push?"));
      // Nothing open: a new post, unless the words ask for another job or a question.
      const other = !!v && (outOfScope(v) || isFreeQuestion(v) || (asksForJob(v) && routeTask(v) !== "social"));
      if (!other && (st.ask === "post" || idle || over(st))) {
        const fresh = over(st);
        const base: RunState = { ...(fresh ? { ...freshRun(), mode: "run" as const } : st), ask: null, photos };
        const next = v ? withFiles(beginTask(base, "social", v), v, files, `I'll use your picture in the post.${unread && ` ${unread}`}`) : { ...say(push(base, user), `I can use this in a post. What should it say?${unread && ` ${unread}`}`), ask: "post" as const };
        return fresh ? openNew(next) : put(next);
      }
    }
    const note = [media.length && "I can only use pictures in posts, so I left it out.", unread].filter(Boolean).join(" ");
    // No words, or a yes to the card waiting: nothing is approved by a message about a file the agent can't use.
    const card = st.task
      ? taskDef(st.task.kind).goLabel(st.task.draft)
      : st.step === "plan" ? "Write the emails" : st.step === "review" ? `Send to ${n(batchSize(st))} ${target(st)}` : st.step === "reply" ? (st.replyDraft ? "Send reply" : "Review reply") : st.step === "wrap" ? "Start next batch" : "";
    const yes = needsYou(st) && (["write", "start", "send", "next", "schedule", "publish", "merge"] as const).some((a) => isPlainYes(v, a, card));
    if (!v || yes || st.pending) return put(say(push(st, user), `${note}${needsYou(st) ? " The card above still waits for you." : ""}`));
    // The words go on as if sent alone.
    if (at.mode === "start") return put(withFiles(declined(freshRun(), v) ?? route(freshRun(), v), v, files, note));
    const before = chatId;
    takeText(v);
    setRun(chatId === before ? open : chatId, (cur) => withFiles(cur, v, files, note));
  };

  // ---------- a chat whose job is over ----------

  /**
   * Words typed once the job is over (designer 2026-12-16): a new job opens its own chat, routed as a first message (this
   * one stays in Recents); a question about this job is answered from its numbers; the rest as in a chat with no job.
   */
  const afterDone = (v: string) => {
    const st = push(s, { t: "user", text: v });
    const NEXT = "Tell me what's next and I'll start it in a new chat.";
    // Paused at 10% bounces: nothing the user types sends more. Only Saella lifts it, so there is no Continue.
    if (s.paused && ((/\bnext (?:batch|group|ones|\d+)\b|\b(?:the rest|the others|follow.?ups?)\b|\bemail [23]\b|lô tiếp/i.test(v) && !outOfScope(v)) || ((isContinue(v) || /\b(?:paus\w*|resum\w*|unpause|continue|restart|carry on|go on|email [23]|follow.?ups?|next (?:batch|group|ones)|send (?:the )?(?:rest|it|them|more|again|now|anyway|email)|when|why)\b|gửi tiếp|tiếp tục/i.test(v)) && !asksForJob(v))))
      return setS(say(st, `Sending is paused: bounces reached 10%. ${PAUSED_SAY}`));
    // "Not now" at the next batch, then asked for after all: the card comes back.
    if (!s.task && !s.paused && s.step === "done" && s.batch === 1 && batchSize(s, 2) > 0 && /\bnext (?:batch|group|ones|\d+)\b|lô tiếp/i.test(v) && !isAsking(v) && !isRefusal(v))
      return setS(push({ ...st, step: "wrap" }, { t: "say", text: wrapSay(s) }, { t: "next" }));
    const about = jobAnswer(s, v);
    if (about) return setS(say(st, about));
    if (asksForJob(v)) return start(v);
    const no = declined(s, v);
    if (no) return setS(no);
    const out = s.task
      ? taskDef(s.task.kind).change(v, s.task.draft) && "This is already done, so I can't change it here."
      : emailChange(v) || planChange(s, v)
        ? "These emails are already out, so I can't change them."
        : null;
    if (out) return setS(say(st, `${out} ${NEXT}`));
    if (isThanks(v) || isJustNo(v) || isPlainYes(v, "start")) return setS(say(st, s.step === "report" ? "I'm still on it. I'll tell you when someone replies." : NEXT));
    setS(pointed(s, v) ?? dataAnswer(s, v) ?? freeQuestion(s, v) ?? notAJob(s, v) ?? say(st, NEXT));
  };

  /** What the one composer does with free text (and files) at each stop. */
  const handleText = (text: string, files: SentFile[] = []) => {
    const v = text.trim();
    if (s.mode === "start") return start(v, files);
    if (files.length) return sendFiles(s, setS, v, files);
    if (v) takeText(v);
  };

  const takeText = (v: string) => {
    if (s.ask === "post") return setS(beginTask({ ...s, ask: null }, "social", v));
    if (over(s)) return afterDone(v);
    if (s.task?.phase === "plan" && !s.ask && isPlainYes(v, "start", "Start") && taskDef(s.task.kind).canStart(s.task.draft)) return startTaskRun(v);
    if (s.task) return setS(taskText(s, v));
    // The follow-up of step 1: the typed words fill who or where.
    if (s.ask === "brief") {
      const brief = fillFromText(s.brief!, v);
      const told = answered(s, v, "bubble");
      const st = { ...told, ...firstEdits({ ...told, brief, scope: scopeFor(brief) }, v) };
      // Nothing read from the words: it says so and asks the same thing again, with an example.
      if (hasSite(v)) return setS({ ...say(st, NO_SITE), ask: "brief" });
      if (!brief.noData && briefGap(brief) === briefGap(s.brief!) && brief.product === s.brief!.product)
        return setS({ ...say(st, `${isJustNo(v) ? "No rush." : "I didn't catch that."} ${briefQuestion(brief).label} For example, ${brief.target ? "Hue" : brief.area ? "spas" : "spas in Hue"}.`), ask: "brief" });
      // Still no place (or no buyers): the next short question, never a guess.
      return setS(briefGap(brief) ? { ...say({ ...st, brief }, briefQuestion(brief).say), ask: "brief" } : find(st, brief));
    }
    // Out of scope at any stop: say so with what Saella can do instead (an open question stays open).
    const no = declined(s, v);
    if (no) return setS(no);
    // A Leads session reads the words as one of its tasks (or a description), never as the outreach job.
    // A job of another kind ("Promote our new mugs") opens its own chat, as after a finished job.
    if (((s.leads && !s.leads.awaiting && routeTask(v) && routeTask(v) !== "leads") || (s.page && !s.job)) && asksForJob(v)) return start(v);
    if (s.ask === "leads" || s.ask === "leadsWho" || (s.leads && !s.job)) return setS(leadsText(answered(s, v, "bubble"), v));
    // A page session answers about its page (or says what it can answer), never starts the outreach job unasked.
    if (s.page && !s.job) return setS(pageText(push(s, { t: "user", text: v }), v));
    // No job yet: the same routing as the first message (a question it can't answer, a task of another type, else the
    // outreach job), so a second question or a picked row's words ("Promote our new Ember mugs…") go the right way.
    if (!s.job) return setS(route(s, v));
    const st = push(s, { t: "user", text: v });
    // In Send's Undo window, "undo", "stop", "wait", "đừng gửi"… take the send back.
    if (s.pending) {
      if (!emailChange(v) && (isRefusal(v) || /\bundo\b/i.test(v))) return undoSend(v);
      return setS(say(st, "It goes out in a few seconds. Press Undo to take it back."));
    }
    if (s.halt) return setS(say(st, "Let's reconnect your mailbox first. Then I'll pick up the send where it stopped."));
    if (s.work) return workText(st, v);
    if (s.step === "plan") return isPlainYes(v, "write", "Write the emails") ? approvePlan(v) : setS(editPlan(s, v));
    if (s.step === "review") return reviewText(st, v);
    if (s.step === "reply") return replyTyped(st, v);
    if (s.step === "wrap") return wrapText(st, v);
  };

  // Every card that sends, writes or charges asks isPlainYes first (plain-yes.ts): any other words are a change, a no or
  // a question. The card stays open and the agent says nothing went out.

  /** Typed while the agent searches, writes or sends: a change it can make is made now, so it's in before the next card;
   *  "stop", "wait" stop it; "continue" picks it up. It never promises a change for later. */
  const workText = (st: RunState, v: string) => {
    if (s.stopped && isContinue(v)) return resume(v);
    const mail = s.work === "write" ? emailChange(v) : null;
    const plan = s.work === "find" || (s.work === "write" && s.batch <= 1) ? planChange(s, v) : null;
    if (mail || plan) {
      const next = { ...st, edit: plan?.edit ?? s.edit, short: s.short || !!mail?.edits.includes("short"), noPrice: s.noPrice || !!mail?.edits.includes("price") };
      const said = [plan?.said, mail?.edits.includes("short") && "shorter emails", mail?.edits.includes("price") && "no price in the emails"].filter(Boolean).join(", ");
      // Both read every part: only what neither could do is missed.
      const missed = mail && plan ? mail.missed.filter((x) => plan.missed.includes(x)) : (mail ?? plan)!.missed;
      return setS(say(next, `Got it: ${said}.${missedSay(missed)} You'll see it ${s.work === "find" ? "in the plan" : "at the review, before anything goes out"}.`));
    }
    if (isRefusal(v) && !s.stopped) return stop(v);
    if (s.stopped) return setS(say(st, "I'm paused. Press Continue and I'll carry on."));
    if (s.work === "send") return setS(say(st, "These emails are going out now, so I can't change them. Press Stop to hold the rest."));
    setS(say(st, `I can't do that while I work. Tell me again ${s.work === "find" ? "when you see the plan" : "at the review, before anything goes out"}.`));
  };

  /** Typed at the review of email 1. */
  const reviewText = (st: RunState, v: string) => {
    if (isPlainYes(v, "send", `Send to ${n(batchSize(s))} ${target(s)}`)) return sendBatch(v);
    const c = emailChange(v);
    const asked = c?.edits.filter((x) => (x === "short" ? !s.short : !s.noPrice)) ?? [];
    const edits = asked.filter((x) => x === "short" || hasPrice(s.brief?.product));
    if (c && asked.length && !edits.length) return setS(say(st, `There's no price in these emails. ${c.missed.length ? `${missedSay(c.missed).trim()} ` : ""}Nothing is sent yet.`));
    if (c && edits.length) return setS(editEmails(st, edits, c.missed, v));
    if (c) return setS(say(st, `That's already done. ${c.missed.length ? `${missedSay(c.missed).trim()} ` : ""}Nothing is sent yet.`));
    if (/\btest\b|thử/i.test(v) && !isRefusal(v))
      return setS(say({ ...st, tested: true }, `I sent a test of email 1 to ${AGENT_USER.email}, to nobody else. Have a look and tell me if anything should change.`));
    if (/\bpreview\b|xem trước/i.test(v)) return setS(say(st, "Nothing is sent yet. Here are the emails as each one gets them.", { points: "emails" }));
    if (isJustNo(v)) return setS(say(st, "OK. Nothing is sent yet. Tell me what to change, or press Send when you're ready."));
    if (OTHER_DAY.test(v)) return setS(say(st, `Nothing is sent yet. I can't change the day here: it goes out ${sendAt(s.batch)}.`));
    setS(say(st, "Nothing is sent yet. I can make the emails shorter, take the price line out or send you a test. For anything else, open Preview and edit it there."));
  };

  /** Typed at the reply to the customer. */
  const replyTyped = (st: RunState, v: string) => {
    if (!s.replyDraft)
      return setS(
        isPlainYes(v, "send", "Review reply") ? push({ ...st, replyDraft: true }, { t: "reply" }) : say(st, `Let's answer ${firstReply(s).company} first. Review the reply I drafted above.`)
      );
    if (isPlainYes(v, "send", "Send reply")) return replyWords(s).trim() ? sendReply(v) : setS(say(st, "The reply is empty, so I haven't sent it. Write it above first."));
    const asked = isAsking(v) ? " Their message is above my draft." : "";
    setS(say(st, `I haven't sent it.${asked} To change the words, press Edit on the draft. Send it when it looks right.`));
  };

  /** Typed at the next batch. */
  const wrapText = (st: RunState, v: string) => {
    if (isPlainYes(v, "next", "Start next batch")) return nextBatch(true, v);
    if (isPlainNo(v)) return nextBatch(false, v);
    if (isRefusal(v)) return setS(say(st, "OK, I haven't started it. Press Start next batch when you're ready."));
    if (isAsking(v)) return setS(say(st, `The next ${n(batchSize(s, 2))} are ${nextWho(s)}. They get the same emails with a new subject line. I haven't started it.`));
    setS(say(st, "I haven't started it. Start it, then tell me again at the review, before anything goes out."));
  };

  return {
    s,
    start,
    answer,
    approvePlan,
    sendBatch,
    undoSend,
    editEmail,
    reviewReply,
    editReply,
    sendReply,
    nextBatch,
    reconnect,
    stop: () => stop(),
    resume: () => resume(),
    undo,
    startJob,
    newTask,
    handleText,
    startLeads,
    startTaskInDock,
    askForPost,
    answerTask,
    startTask: () => startTaskRun(),
    goTask: goTaskRun,
    retryTask,
    updateTask,
    askPage,
    askPageHere,
    followPage,
    decideLeadsUnlock,
    decideClean,
    undoClean,
    viewing,
    view,
    /** Every chat of this session the user wrote in, newest first (Recents, the chat switcher). */
    chats: list.filter((c) => spoken(c.s)).reverse(),
    /** The chat open now, under a past one too. */
    open,
    show,
    clocks: { list, setRun },
  };
}

export type AgentRun = ReturnType<typeof useAgentRunState>;
