"use client";

import { useEffect, useState } from "react";
import { actionList, creditsFor } from "@/components/features/agent-chat/data";
import { readCreditBalance, spendCredits } from "@/lib/mock/credits";
import { restoreContacts } from "@/lib/mock/contacts";
import { companies } from "@/lib/mock/companies";
import { type CleanFix, applyCleanFixes, rememberUpload } from "@/lib/mock/lead-agent";
import { quoteUnlock, readUnlocked, unlockCompanies } from "@/lib/mock/unlocks";
import { AGENT_USER, BOUNCES, DEMOS, type Demo, FIRST_REPLY, QUESTIONS } from "@/lib/mock/agent-run";
import { closeAgentDetail, openAgentDock, setAgentDockAvailable, setAgentStatus, useDockPrefill } from "@/lib/mock/agent-status";
import { type LeadsContext, type LeadsTask, leadsDescribe, leadsText, runLeadsTask, startLeads as leadsStart } from "./leads-session";
import { type FollowItem, type PageRef, pageFollow, pageText, startPage } from "./page-answers";
import {
  type Ask,
  type Edit,
  type EmailEdit,
  type Entry,
  FIRST,
  type FollowDay,
  type Gate,
  type RunState,
  type ScopeKey,
  type SeqKey,
  type Split,
  type SuggestionId,
  afterDay1,
  askNext,
  finishRun,
  followPrice,
  followSay,
  freshRun,
  gateSay,
  needsYou,
  n,
  outOfScope,
  outOfScopeReply,
  type Price,
  push,
  quyNhonPrice,
  recipients,
  restPrice,
  restSay,
  resultsIn,
  running,
  sendPrice,
  SEQ_WHY,
  sendsFirst,
  seqCount,
  startWork,
  suggestions,
  threadTitle,
  tick,
  tickMs,
  unlockCost,
  unlockedNow,
  waitingFollow,
  waitingOk,
} from "./run-model";

/**
 * Credits spent here go through the one balance (lib/mock/credits.ts), so the sidebar and Billing move too. All or
 * nothing: unlocks and agent actions are two ledger rows (Billing › Usage), charged only when both fit. The run's own
 * unlocks are charged at the unlock question (chooseUnlock); only Quy Nhon brings unlocks here.
 */
const charge = (p: Price) => {
  if (p.total > readCreditBalance()) return false;
  if (p.unlock) spendCredits(p.unlock, { kind: "unlock", label: `Unlocked ${n(p.unlock)} companies` });
  if (p.actions.length) spendCredits(creditsFor(p.actions), { kind: "agent", label: `Agent actions · ${actionList(p.actions)}` });
  return true;
};

/** How the user answered a question: a pick on its rows (a check pill), or the composer (a bubble). */
type Via = "pill" | "bubble";

/** The agent's first reply: what it will do, the promise to ask, then why it needs the area and the question. */
const OPENING =
  "Happy to help. I'll find hotels that could use your new tiles, write the emails and set up the campaign. I'll check with you before anything is unlocked or sent.\n\nFirst, the area: a focused area gives you closer matches. Where should I look?";

/** The demo case for a new job, from `?demo=` on the page (lib/mock/agent-run DEMOS); none on the server. */
function demoFromUrl(): Demo | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("demo");
  return DEMOS.find((d) => d === v) ?? null;
}

/**
 * The one /agent run. Called once, by AgentRunProvider in the app shell, so the run (and its timers) lives across
 * pages: the /agent page and the dock beside other pages read and drive the same state (useAgentRun).
 */
export function useAgentRunState() {
  const [s, setS] = useState<RunState>(freshRun);
  // A past chat open read-only (past-chats.ts), shown in place of the live run on /agent and in the dock; the live run
  // and its timers go on untouched. A prompt handed to the dock (openAgent({ prompt })) brings the live run back:
  // `n` is the dock prefill's count when the past chat was opened.
  const [viewed, setViewed] = useState<{ id: string; n: number } | null>(null);
  const prefillN = useDockPrefill().n;
  const viewing = viewed && viewed.n === prefillN ? viewed.id : null;
  /** Opens a past chat read-only. */
  const view = (id: string) => {
    closeAgentDetail();
    setViewed({ id, n: prefillN });
  };
  /** Back to the live run (or the start, with none). */
  const back = () => setViewed(null);
  const update =(f: (s: RunState) => RunState) => setS(f);
  const say = (st: RunState, text: string, extra: Partial<Extract<Entry, { t: "say" }>> = {}) => push(st, { t: "say", text, ...extra });
  const answered = (st: RunState, text: string, via: Via) => push({ ...st, ask: null }, via === "pill" ? { t: "picked", text } : { t: "user", text });

  // One tick at a time: each counter moves on a timer, so the work runs at a readable pace.
  const isRunning = running(s);
  const delay = tickMs(s);
  const tickKey = `${s.work}:${s.found}:${s.checked}:${s.unlocking}:${s.write}:${s.setup}:${s.sent}:${s.retried}:${isRunning}`;
  useEffect(() => {
    if (!isRunning) return;
    const t = window.setTimeout(() => setS((cur) => tick(cur, Date.now())), delay);
    return () => window.clearTimeout(t);
    // tickKey stands for every counter that moves the timer on.
  }, [tickKey, isRunning, delay]);

  // The sidebar's Agent button and live row show the same state (spinner while it works, a dot when it needs you),
  // named after the job once it has one. The run outlives the page, so nothing resets this on leaving /agent.
  const waiting = needsYou(s);
  const title = threadTitle(s);
  useEffect(() => setAgentStatus({ running: isRunning, needsYou: waiting, title }), [isRunning, waiting, title]);
  // A conversation to dock beside other pages.
  const hasRun = s.mode === "run";
  useEffect(() => setAgentDockAvailable(hasRun), [hasRun]);

  /** The outreach job begins: the agent asks the first question (the area), its options under its words. The `?demo=` case is read
   *  here, so it can be switched between runs without a reload. */
  const beginJob = (st: RunState, cmd: string): RunState =>
    askNext(push({ ...st, mode: "run", job: true, demo: demoFromUrl() }, { t: "user", text: cmd }, { t: "say", text: OPENING }), "scope");

  /** Something Saella can't do: one line and 2–3 rows it can do instead, never a pretend run. */
  const declined = (st: RunState, text: string): RunState | null => {
    const rule = outOfScope(text);
    if (!rule) return null;
    return push({ ...st, mode: "run" }, { t: "user", text }, { t: "oos", ...outOfScopeReply(st, rule) });
  };

  const start = (text: string) => {
    const cmd = text.trim();
    if (!cmd) return;
    const fresh = freshRun();
    setViewed(null);
    setS(declined(fresh, cmd) ?? beginJob(fresh, cmd));
  };

  /** A row under an out-of-scope answer that starts the sample job. */
  const startJob = (text: string) => update((cur) => (cur.job ? cur : beginJob(cur, text)));

  /** The area: the search starts right away. */
  const pickScope = (st: RunState, value: ScopeKey, label: string, via: Via) =>
    startWork({ ...answered(st, label, via), scope: value, found: 0, checked: 0, startedAt: Date.now() }, "find");

  /** What to write: the writing starts right away, then the campaign setup. */
  const pickSeq = (st: RunState, value: SeqKey, label: string, via: Via) => startWork({ ...answered(st, label, via), seq: value, write: 0, setup: 0 }, "write");

  /**
   * The unlock: unlock every locked email, or keep to the ones already unlocked. Unlocking charges right away, all or
   * nothing (PATTERNS 9.18); short of credits the option is disabled on the card, which offers Top up. Returns null when
   * it couldn't be charged.
   */
  const pickUnlock = (st: RunState, all: boolean, label: string, via: Via): RunState | null => {
    if (st.ask !== "unlock") return null;
    if (!all) {
      const k = unlockedNow(st);
      const kept = push({ ...answered(st, label, via), unlock: "kept" as const }, { t: "work", key: "unlock", result: `Using the ${n(k)} already unlocked` });
      return askNext(say(kept, `I'll write to the **${n(k)}** hotels you've already unlocked. ${SEQ_WHY}`), "seq");
    }
    const cost = unlockCost(st);
    if (!spendCredits(cost, { kind: "unlock", label: `Unlocked ${n(cost)} companies` })) return null;
    return startWork({ ...answered(st, label, via), unlock: "all", credits: st.credits + cost, unlocking: 0 }, "unlock");
  };

  /** A pick on the question's rows (keys 1/2 or a click). */
  const answer = (q: Ask, value: string, label: string) => {
    if (s.ask !== q) return;
    if (q === "scope") return setS(pickScope(s, value as ScopeKey, label, "pill"));
    if (q === "seq") return setS(pickSeq(s, value as SeqKey, label, "pill"));
    if (q === "leads") return setS(runLeadsTask(answered(s, label, "pill"), value as LeadsTask));
    if (q === "leadsWho") return setS(leadsDescribe(answered(s, label, "pill"), value));
    const next = pickUnlock(s, value === "all", label, "pill");
    if (next) setS(next);
  };

  /**
   * Words instead of a pick, typed in the composer while a question is open ("Or tell me what you want…"): a bubble.
   * Mock: the area and what to write go on with the recommended option (the real agent reads the words); the unlock
   * spends credits, so it only goes ahead on clear words and asks again otherwise.
   */
  const answerText = (text: string) => {
    const via: Via = "bubble";
    const v = text.trim();
    if (!v || !s.ask) return;
    if (s.ask === "scope") return setS(pickScope(s, QUESTIONS.scope.options[0].value, v, via));
    if (s.ask === "seq") return setS(pickSeq(s, QUESTIONS.seq.options[0].value, v, via));
    if (s.ask === "leads" || s.ask === "leadsWho") return setS(leadsText(answered(s, v, via), v));
    const low = v.toLowerCase();
    const keep = /\b(only|already|kept?|free|no|not|don'?t|skip)\b|38/.test(low);
    const all = !keep && /\b(unlock|yes|all|ok|go)\b/.test(low);
    if (keep || all) {
      const next = pickUnlock(s, all, v, via);
      if (next) return setS(next);
    }
    // Unclear, or short of credits: the agent asks again, its options under the question.
    setS(
      askNext(
        say(push(s, { t: "user", text: v }), `I want to be sure before unlocking. Should I unlock the **${n(unlockCost(s))}** locked emails, or keep to the **${n(unlockedNow(s))}** already unlocked?`),
        "unlock"
      )
    );
  };

  const stop = () =>
    update((cur) => {
      // The unlock is one purchase, all or nothing: it has no Stop.
      if (!running(cur) || cur.work === "unlock") return cur;
      const text =
        cur.work === "send"
          ? `I've stopped sending: **${n(cur.sent)}** sent, **${n(recipients(cur) - cur.sent)}** not sent yet. Press Continue when you're ready and I'll send the rest.`
          : cur.credits
            ? "I've stopped, and nothing has been sent. Press Continue whenever you want me to pick up again."
            : "I've stopped. Nothing has been sent. Press Continue whenever you're ready.";
      return say({ ...cur, stopped: true }, text);
    });

  /** Continue after a Stop: the live line moves under the "Stopped" message, so it stays at the end of the thread. */
  const resume = () =>
    update((cur) => {
      if (!cur.stopped) return cur;
      const i = cur.feed.findLastIndex((e) => e.t === "work");
      const line = cur.feed[i];
      return { ...cur, stopped: false, feed: [...cur.feed.filter((_, j) => j !== i), line] };
    });

  /**
   * Reconnect mailbox (mailbox demo; mock: the real one is the sender's reconnect). The send picks up where it paused,
   * at no charge: the batch was paid at Send now. The live line moves to the end of the thread, under the error card,
   * as after Continue.
   */
  const reconnect = () =>
    update((cur) => {
      if (cur.halt !== "mailbox") return cur;
      const marked = cur.feed.map((e) => (e.t === "halt" ? { ...e, fixed: true } : e));
      const i = marked.findLastIndex((e) => e.t === "work");
      return { ...cur, halt: null, mailboxFixed: true, feed: [...marked.filter((_, j) => j !== i), marked[i]] };
    });

  /**
   * Day 1's bounces (partial demo). Retry sends a new batch to the temporary bounces only, never to the ones already
   * delivered (PRD-02 AC-EC-R-01..03): one send, 1 credit, all or nothing. Skip leaves them and goes on.
   */
  const decideBounce = (retry: boolean) => {
    if (s.bounce !== "ask") return;
    const p = restPrice();
    if (retry && !charge(p)) return; // the card already says it's short and offers Top up
    const i = s.feed.findLastIndex((e) => e.t === "bounce");
    const outcome = retry ? ("retry" as const) : ("skip" as const);
    const feed = s.feed.map((e, j) => (j === i && e.t === "bounce" ? { ...e, outcome, cost: retry ? p.total : 0 } : e));
    if (retry) return setS(startWork({ ...s, feed, bounce: "retry", retried: 0, credits: s.credits + p.total }, "retry"));
    const st: RunState = { ...s, feed, bounce: "skip" };
    setS(afterDay1(st, Date.now(), `OK, I've left them. Day 1 reached **${n(recipients(st) - BOUNCES.total)}** of **${n(recipients(st))}** hotels.`));
  };

  /**
   * The approval before sending Day 1 (PATTERNS 9.4): a send button charges the agent's actions, all or nothing, and
   * says how many go now (`split`: 20 first, or all). It covers Day 1 only; each follow-up gets its own OK once Day 1's
   * results are in. `said`: the user's words when the decision was typed ("schedule it for Monday").
   */
  const decide = (g: Exclude<Gate, null>, split?: Split, said?: string) => {
    if (s.gate) return;
    const base: RunState = { ...(said ? push(s, { t: "user", text: said }) : s), split: split ?? s.split };
    const markGate = (st: RunState, outcome: Exclude<Gate, null>, sentNow?: number, cost?: number): RunState => {
      const i = st.feed.findLastIndex((e) => e.t === "gate");
      const feed = st.feed.map((e, j) => (j === i && e.t === "gate" ? { ...e, outcome, sentNow, cost } : e));
      return { ...st, feed };
    };
    if (g === "now") {
      const p = sendPrice();
      const count = sendsFirst(base) ? FIRST : recipients(base);
      if (!charge(p)) return; // the line under the buttons already says it's short and offers Top up
      // The decided line is the record of the decision (PATTERNS 9.4 "Sau khi quyết"); the send line follows.
      setS(startWork({ ...markGate(base, "now", count, p.total), gate: "now", credits: s.credits + p.total, sent: 0 }, "send"));
      return;
    }
    setS(finishRun({ ...markGate(base, g), gate: g }, Date.now()));
  };

  /**
   * A follow-up the agent proposed after Day 1's results (designer 2026-11-26: each one needs its own OK). Approve
   * charges its send (1 credit, PATTERNS 9.18), all or nothing; short of credits the card offers Top up in place.
   * Deciding Day 4 brings up Day 8; deciding Day 8 ends the run. `edit` is the email as the user changed it.
   */
  const decideFollow = (day: FollowDay, yes: boolean, edit?: EmailEdit) => {
    if (s.fu[day] !== "ask") return;
    const p = followPrice();
    if (yes && !charge(p)) return; // the card already says it's short and offers Top up
    const cost = yes ? p.total : 0;
    const i = s.feed.findLastIndex((e) => e.t === "followup" && e.day === day);
    const feed = s.feed.map((e, j) => (j === i && e.t === "followup" ? { ...e, cost } : e));
    const next: RunState = {
      ...s,
      feed,
      fu: { ...s.fu, [day]: yes ? "yes" : "skip" },
      fuEdit: yes && edit ? { ...s.fuEdit, [day]: edit } : s.fuEdit,
      credits: s.credits + cost,
    };
    if (day === 4) setS(push({ ...next, fu: { ...next.fu, 8: "ask" } }, { t: "say", text: followSay(next, 8) }, { t: "followup", day: 8 }));
    else setS(finishRun(next, Date.now()));
  };

  /** After the first 20: the rest needs its own yes (PATTERNS 9.4 "Gửi thật"). "Not now" keeps the results so far and
   *  offers the rest again as a suggestion. */
  const sendRest = (yes: boolean) => {
    if (s.rest !== "ask") return;
    const markRest = (st: RunState, outcome: "yes" | "no"): RunState => {
      const i = st.feed.findLastIndex((e) => e.t === "rest");
      return { ...st, feed: st.feed.map((e, j) => (j === i && e.t === "rest" ? { ...e, outcome } : e)) };
    };
    if (!yes) {
      const st = { ...markRest(s, "no"), rest: "no" as const };
      setS(st.feed.some((e) => e.t === "card" && e.card === "results") ? st : push(st, { t: "card", card: "results" }));
      return;
    }
    const p = restPrice();
    if (!charge(p)) return;
    setS(startWork({ ...markRest(s, "yes"), rest: "yes", credits: s.credits + p.total }, "send"));
  };

  const act = (id: SuggestionId) => {
    if (id === "sendnow") {
      // Back to the approval: the agent says it again, and a send button is still the confirmation.
      const st: RunState = { ...s, gate: null, done: false };
      setS(push(st, { t: "user", text: "Send it now instead" }, { t: "say", text: gateSay(st) }, { t: "gate" }));
      return;
    }
    if (id === "rest") {
      setS(push({ ...s, rest: "ask" }, { t: "user", text: `Send to the other ${n(recipients(s) - FIRST)}` }, { t: "say", text: restSay(s) }, { t: "rest" }));
      return;
    }
    if (id === "short")
      return setS(say(push({ ...s, short: true }, { t: "user", text: "Make the emails shorter" }), `Done: all **${seqCount(s)}** emails are now under 70 words.`, { undo: "short", points: "emails" }));
    if (id === "price")
      return setS(say(push({ ...s, noPrice: true }, { t: "user", text: "Remove the price line" }), "Done: I took the price line out of Day 1.", { undo: "price", points: "emails" }));
    if (id === "test") return setS(say(push({ ...s, tested: true }, { t: "user", text: "Send a test to my inbox" }), `I sent a test of Day 1 to ${AGENT_USER.email}. Have a look and tell me if anything should change.`));
    // The draft is its own card under the ask, with Send reply on it.
    if (id === "reply") return setS(push({ ...s, replyDraft: true }, { t: "user", text: `Draft a reply to ${FIRST_REPLY.company}` }, { t: "reply" }));
    if (id === "qn") return setS(push({ ...s, qn: "ask" }, { t: "user", text: "Add hotels in Quy Nhon" }, { t: "qn" }));
    if (id === "weekly")
      return setS(say(push({ ...s, weekly: true }, { t: "user", text: "Send me a report every Monday" }), "Done: I'll email you a report every Monday.", { points: "weekly" }));
  };

  const undo = (entryId: number, edit: Edit) =>
    update((cur) => {
      const feed = cur.feed.map((e) => (e.id === entryId && e.t === "say" ? { ...e, undone: true } : e));
      const back = edit === "short" ? { short: false } : { noPrice: false };
      return say({ ...cur, ...back, feed }, edit === "short" ? "I've put the full-length emails back." : "I've put the price line back.", { points: "emails" });
    });

  const draftReply = () => act("reply");
  // The reply card collapses to its decision line; no extra bubble.
  const sendReply = () => update((cur) => ({ ...cur, replySent: true }));

  const quyNhon = (add: boolean) => {
    if (s.qn !== "ask") return;
    const p = quyNhonPrice();
    if (add && !charge(p)) return; // the card already says it's short and offers Top up
    setS({ ...s, qn: add ? "added" : "no", credits: s.credits + (add ? p.total : 0) });
  };

  const newTask = () => {
    setViewed(null);
    setS(freshRun());
  };

  // ---------- a Leads session (leads-session.ts) ----------

  /** "Run with agent" on a Leads tab: a new chat in the dock, in place of any run there (like New task). */
  const startLeads = (ctx: LeadsContext) => {
    closeAgentDetail();
    setViewed(null);
    setS(leadsStart(ctx));
    openAgentDock();
  };

  /** A follow-up at the end of a page answer: asked (or done) and answered in the same chat. */
  const followPage = (item: FollowItem) => setS(pageFollow(s, item));
  /** A page suggestion clicked in the dock (page-answers.ts): a new chat, sent and answered at once. */
  const askPage = (page: PageRef, key: string) => {
    closeAgentDetail();
    setViewed(null);
    setS(startPage(page, key));
  };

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
    rememberUpload(null);
    setS(markEntry(s, id, { outcome: "applied", applied: kept.length, originals }));
  };

  /** Undo on the applied clean-up: the contacts as they were, and the upload can be checked again. */
  const undoClean = (id: number) => {
    const e = s.feed.find((x) => x.id === id);
    if (e?.t !== "clean" || e.outcome !== "applied" || !e.originals) return;
    restoreContacts(e.originals);
    rememberUpload(e.upload);
    setS(markEntry(s, id, { outcome: "undone" }));
  };

  /** A row under an out-of-scope answer: only while that step is still on offer. */
  const actIfOffered = (id: SuggestionId) => {
    if (suggestions(s).some((x) => x.id === id)) act(id);
  };

  /** What the one composer does with free text at each stop. */
  const handleText = (text: string) => {
    const v = text.trim();
    if (!v) return;
    if (s.mode === "start") return start(v);
    // Out of scope at any stop: say so with what Saella can do instead (an open question stays open).
    const no = declined(s, v);
    if (no) return setS(no);
    // A Leads session reads the words as one of its tasks (or a description), never as the outreach job.
    if (s.leads && !s.job) return setS(leadsText(answered(s, v, "bubble"), v));
    // A page session answers about its page (or says what it can answer), never starts the outreach job unasked.
    if (s.page && !s.job) return setS(pageText(push(s, { t: "user", text: v }), v));
    if (!s.job) return setS(beginJob(s, v));
    if (s.ask) return answerText(v);
    const low = v.toLowerCase();
    // The emails can change until Day 1 goes out; a follow-up after that is changed at its own stop (Edit email).
    const idle = !running(s) && s.campaign && s.gate !== "now";
    if (idle && /short|ngắn/.test(low) && !s.short) return act("short");
    if (idle && /price|giá/.test(low) && !s.noPrice) return act("price");
    if (idle && /test|thử/.test(low)) return act("test");
    // At the send stop, scheduling and keeping it as a draft are typed, not buttons (Grok style, 2026-12-02).
    if (waitingOk(s) && /schedul|monday|later|tomorrow|lên lịch|hẹn/.test(low)) return decide("schedule", undefined, v);
    if (waitingOk(s) && /draft|nháp|don'?t send|hold/.test(low)) return decide("draft", undefined, v);
    if (/stop|dừng/.test(low) && running(s)) return stop();
    if (resultsIn(s)) {
      if (/repl|trả lời/.test(low) && !s.replyDraft) return act("reply");
      if (/quy nhon/.test(low) && !s.qn) return act("qn");
      if (/monday|report|báo cáo/.test(low) && !s.weekly) return act("weekly");
    }
    update((cur) =>
      say(
        push(cur, { t: "user", text: v }),
        running(cur)
          ? "Got it. I'll apply that once this step is done."
          : cur.halt
            ? "Let's reconnect your mailbox first. Then I'll pick up the send where it stopped."
            : cur.bounce === "ask"
              ? "Let's settle the bounced emails above first: retry or skip them, and I'll take this on next."
              : waitingFollow(cur)
                ? "Let's settle the follow-up above first: approve, edit or skip it, and I'll take this on next."
                : resultsIn(cur)
              ? "I can't do that here yet. I can draft a reply, add hotels in Quy Nhon or send you a weekly report. Which would help?"
              : "I can't do that here yet. I can shorten the emails, remove the price line or send you a test. Which would help?"
      )
    );
  };

  return {
    s,
    start,
    answer,
    reconnect,
    decideBounce,
    stop,
    resume,
    decide,
    decideFollow,
    sendRest,
    act,
    undo,
    draftReply,
    sendReply,
    quyNhon,
    startJob,
    actIfOffered,
    newTask,
    handleText,
    startLeads,
    askPage,
    followPage,
    decideLeadsUnlock,
    decideClean,
    undoClean,
    viewing,
    view,
    back,
  };
}

export type AgentRun = ReturnType<typeof useAgentRunState>;
