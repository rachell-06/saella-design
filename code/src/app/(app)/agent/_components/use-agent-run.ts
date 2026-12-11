"use client";

import { useEffect, useState } from "react";
import { readCreditBalance, spendCredits } from "@/lib/mock/credits";
import { restoreContacts } from "@/lib/mock/contacts";
import { companies } from "@/lib/mock/companies";
import { type CleanFix, applyCleanFixes, rememberUpload } from "@/lib/mock/lead-agent";
import { quoteUnlock, readUnlocked, unlockCompanies } from "@/lib/mock/unlocks";
import { AGENT_USER, DEMOS, type Demo, FIRST_REPLY } from "@/lib/mock/agent-run";
import { closeAgentDetail, openAgentDetail, openAgentDock, setAgentDockAvailable, setAgentStatus, useDockPrefill } from "@/lib/mock/agent-status";
import { setupActions } from "@/lib/mock/setup-progress";
import { type Brief, briefGap, briefQuestion, fillFromOption, fillFromText, readBrief, scopeFor } from "./brief";
import { dataAnswer } from "./guide";
import { type LeadsContext, type LeadsTask, leadsDescribe, leadsText, runLeadsTask, startLeads as leadsStart } from "./leads-session";
import { type FollowItem, type PageRef, pageFollow, pageText, startPage } from "./page-answers";
import type { ChoiceOption } from "./choice-card";
import { routeTask } from "./tasks";
import { syncInboxReplies, type InboxDraft } from "./tasks/inbox-data";
import { syncSocialPost } from "./tasks/social";
import type { SocialDraft } from "./tasks/social-flow";
import {
  answerTask as taskAnswer,
  beginTask,
  changeTask,
  goTask,
  resumeTask,
  retryItem,
  runTaskNow,
  startTask,
  stopTask,
  taskBusy,
  taskKey,
  taskTick,
  taskTickMs,
  updateDraft,
} from "./tasks/engine";
import type { TaskDraft } from "./tasks/types";
import {
  type Ask,
  BEAT_MS,
  type Edit,
  type Entry,
  type RunState,
  batchCost,
  beat,
  freshRun,
  n,
  needsYou,
  outOfScope,
  outOfScopeReply,
  planChange,
  push,
  recipients,
  running,
  sentBefore,
  startWork,
  threadTitle,
  tick,
  tickMs,
} from "./run-model";

/** How the user answered a question: a pick on its rows (a check pill), or the composer (a bubble). */
type Via = "pill" | "bubble";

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
  const update = (f: (s: RunState) => RunState) => setS(f);
  const say = (st: RunState, text: string, extra: Partial<Extract<Entry, { t: "say" }>> = {}) => push(st, { t: "say", text, ...extra });
  const answered = (st: RunState, text: string, via: Via) => push({ ...st, ask: null }, via === "pill" ? { t: "picked", text } : { t: "user", text });

  // One tick at a time: each counter moves on a timer, so the work runs at a readable pace.
  const isRunning = running(s);
  const delay = tickMs(s);
  const tickKey = `${s.work}:${s.found}:${s.checked}:${s.write}:${s.sent}:${isRunning}`;
  useEffect(() => {
    if (!isRunning) return;
    const t = window.setTimeout(() => setS((cur) => tick(cur)), delay);
    return () => window.clearTimeout(t);
    // tickKey stands for every counter that moves the timer on.
  }, [tickKey, isRunning, delay]);

  // A task of another type (social, inbox, leads) moves on its own timer: the next step, or the next item.
  const taskOn = taskBusy(s.task);
  const tKey = taskKey(s);
  const tDelay = taskTickMs(s);
  useEffect(() => {
    if (!taskOn) return;
    const t = window.setTimeout(() => setS((cur) => taskTick(cur)), tDelay);
    return () => window.clearTimeout(t);
  }, [tKey, taskOn, tDelay]);

  // A social post the agent scheduled or published lands in Posts at once, and follows each page as it goes out.
  const exec = s.feed.findLast((e) => e.t === "texec");
  const socialExec = exec?.t === "texec" && exec.snap.kind === "social" ? exec : null;
  const execKey = socialExec ? `${socialExec.id}:${socialExec.items.map((x) => socialExec.states[x.id]).join()}` : "";
  useEffect(() => {
    if (socialExec) syncSocialPost(socialExec.snap as SocialDraft, socialExec.items, socialExec.states);
    // execKey stands for the entry and each page's state.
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

  // Step 4: the agent's updates come in one after another (the days between them played fast), until one needs the
  // user (a reply) or the batch is wrapped up.
  const reporting = s.mode === "run" && s.step === "report";
  const beatKey = `${s.batch}:${s.beat}:${reporting}`;
  useEffect(() => {
    if (!reporting) return;
    const t = window.setTimeout(() => setS((cur) => beat(cur)), BEAT_MS);
    return () => window.clearTimeout(t);
  }, [beatKey, reporting]);

  // The sidebar's Agent button and live row show the same state (spinner while it works, a dot when it needs you),
  // named after the job once it has one. The run outlives the page, so nothing resets this on leaving /agent.
  const waiting = needsYou(s);
  const title = threadTitle(s);
  useEffect(() => setAgentStatus({ running: isRunning, needsYou: waiting, title }), [isRunning, waiting, title]);
  // A conversation to dock beside other pages.
  const hasRun = s.mode === "run";
  useEffect(() => setAgentDockAvailable(hasRun), [hasRun]);
  // Companies shown in a chat prove the setup step "Saella shows your data" (AC-ORG-GS-08: a real search, not the chat
  // opening), on the Overview checklist and in Getting started alike.
  const showedCompanies = s.feed.some((e) => e.t === "companies");
  useEffect(() => {
    if (showedCompanies) setupActions.dataShown();
  }, [showedCompanies]);

  /** Step 1 is read: the search runs (step 2). */
  const find = (st: RunState, brief: Brief): RunState => startWork({ ...st, brief, scope: scopeFor(brief), found: 0, checked: 0 }, "find");

  /**
   * The outreach job begins from the user's one sentence (step 1): straight to the search when it says who and where,
   * else one short follow-up with ↳ options. The `?demo=` case is read here, so it can be switched without a reload.
   */
  const beginJob = (st: RunState, cmd: string): RunState => {
    const brief = readBrief(cmd);
    const base = push({ ...st, mode: "run", job: true, demo: demoFromUrl(), startedAt: Date.now() }, { t: "user", text: cmd });
    if (!briefGap(brief)) return find(base, brief);
    return { ...say({ ...base, brief }, briefQuestion(brief).say), ask: "brief" };
  };

  /** Something Saella can't do: one line and 2–3 rows it can do instead, never a pretend run. */
  const declined = (st: RunState, text: string): RunState | null => {
    const rule = outOfScope(text);
    if (!rule) return null;
    return push({ ...st, mode: "run" }, { t: "user", text }, { t: "oos", ...outOfScopeReply(st, rule) });
  };

  /** A new chat from the start page: the task type the sentence asks for (social, inbox, leads), else the outreach job. */
  const start = (text: string) => {
    const cmd = text.trim();
    if (!cmd) return;
    const fresh = freshRun();
    setViewed(null);
    const kind = routeTask(cmd);
    setS(declined(fresh, cmd) ?? dataAnswer(fresh, cmd) ?? (kind ? beginTask(fresh, kind, cmd) : beginJob(fresh, cmd)));
  };

  // ---------- a task of another type (tasks/engine.ts) ----------

  /** The clarifying question's pill, or typed words. */
  const answerTask = (o: ChoiceOption) => update((cur) => (cur.ask === "task" ? taskAnswer(cur, o) : cur));
  /** "Start" on the Plan. */
  const startTaskRun = () => update((cur) => startTask(cur));
  /** The Review's one button. */
  const goTaskRun = () => update((cur) => goTask(cur));
  const retryTask = (entry: number, item: string) => update((cur) => retryItem(cur, entry, item));
  /** A change made in the Preview modal or by a fix on a step (Add photo). */
  const updateTask = (f: (d: TaskDraft) => TaskDraft) => update((cur) => updateDraft(cur, f));

  /** Words typed while a task is open: an answer, a change to the card waiting, its OK, or a word while it works. */
  const taskText = (st: RunState, v: string): RunState => {
    const t = st.task!;
    const low = v.toLowerCase();
    if (st.ask === "task") return taskAnswer(st, v);
    if (/^(stop|dừng)\b/.test(low) && taskBusy(t)) return stopTask(push(st, { t: "user", text: v }));
    if (taskBusy(t)) return say(push(st, { t: "user", text: v }), "Give me a moment to finish. Press Stop to stop me.");
    if (t.phase === "plan") return /^(ok|okay|yes|go|start|looks good|sounds good|do it)\b/.test(low) ? startTask(st, v) : changeTask(st, v);
    if (t.phase === "review")
      return /^(publish|schedule|send|merge|go|yes|ok|okay|looks good)\b/.test(low) ? goTask(st, v) : changeTask(st, v);
    return say(push(st, { t: "user", text: v }), "This one is done. Start a new task with ✎ and tell me what's next.");
  };

  /** A row under an out-of-scope answer that starts the sample job. */
  const startJob = (text: string) => update((cur) => (cur.job ? cur : beginJob(cur, text)));

  /** A pick on the question's rows (keys 1/2 or a click). */
  const answer = (q: Ask, value: string, label: string) => {
    if (s.ask !== q) return;
    if (q === "brief") return setS(find(answered(s, label, "pill"), fillFromOption(s.brief!, value)));
    if (q === "leads") return setS(runLeadsTask(answered(s, label, "pill"), value as LeadsTask));
    if (q === "leadsWho") return setS(leadsDescribe(answered(s, label, "pill"), value));
  };

  // ---------- step 2: the plan ----------

  // Every decision is the user speaking (PATTERNS 9.19 "Sau khi quyết"): a click echoes as a user bubble with the
  // button's words, a typed answer is its own bubble (`said`), never both.

  /** "Write the emails": the plan is approved, the agent writes the 3 emails for the first batch (step 3). */
  const approvePlan = (said = "Write the emails") => {
    if (s.step !== "plan") return;
    const feed = s.feed.map((e) => (e.t === "plan" && !e.outcome ? { ...e, outcome: "ok" as const, edit: s.edit } : e));
    setS(startWork(push({ ...s, feed, batch: 1, write: 0 }, { t: "user", text: said }), "write"));
  };

  /** A change typed at the plan: the agent says what it changed and the Plan card comes back under it, updated; the old
   *  one collapses to its box. */
  const editPlan = (st: RunState, text: string): RunState => {
    const c = planChange(st, text);
    const said = push(st, { t: "user", text });
    if (!c)
      return say(said, `I can change who to reach, where to start or how many go first. Try "only 4–5 star" or "start with 20".`);
    const feed = said.feed.map((e) => (e.t === "plan" && !e.outcome ? { ...e, outcome: "changed" as const, edit: st.edit } : e));
    return push({ ...said, feed, edit: c.edit }, { t: "say", text: `Done: ${c.said}. Here's the plan now.` }, { t: "plan" });
  };

  // ---------- step 3: the review ----------

  /**
   * "Send to 50 hotels": the only gate. The batch's emails are unlocked and charged now, all or nothing (PATTERNS 9.18);
   * short of credits the card already says so and offers Top up. Emails 2 and 3 follow on the approved rhythm.
   */
  const sendBatch = (said = "Send") => {
    if (s.step !== "review") return;
    const cost = batchCost(s);
    if (!spendCredits(cost, { kind: "unlock", label: `Unlocked ${n(cost)} companies` })) return;
    const feed = s.feed.map((e) => (e.t === "review" && !e.outcome ? { ...e, outcome: "sent" as const } : e));
    setS(startWork(push({ ...s, feed, credits: s.credits + cost, sent: sentBefore(s) }, { t: "user", text: said }), "send"));
  };

  /** "Edit email": the emails open in the result modal, where any part can be changed. */
  const editEmail = () => openAgentDetail("emails");

  // ---------- step 4: the reply ----------

  /** "Review reply": the agent's draft comes in under the update, with Send reply on it. */
  const reviewReply = () => update((cur) => (cur.replyDraft ? cur : push({ ...cur, replyDraft: true }, { t: "reply" })));

  /** Send reply: the draft stays as sent, its buttons become a quiet "Sent", and the updates go on (step 5). */
  const sendReply = (said = "Send reply") =>
    update((cur) => (!cur.replyDraft || cur.replySent ? cur : push({ ...cur, replySent: true, step: "report" }, { t: "user", text: said })));

  // ---------- step 5: the next batch ----------

  /** "Start next batch": the agent writes the next batch's emails and repeats the review (step 3). "Not now" keeps the
   *  first batch running. */
  const nextBatch = (yes: boolean, said = yes ? "Start next batch" : "Not now") => {
    if (s.step !== "wrap") return;
    const feed = s.feed.map((e) => (e.t === "next" && !e.outcome ? { ...e, outcome: yes ? ("yes" as const) : ("no" as const) } : e));
    const s0 = push({ ...s, feed }, { t: "user", text: said });
    if (!yes) return setS(say({ ...s0, step: "done" }, "OK. I'll keep an eye on the first batch and tell you when someone else replies."));
    setS(startWork({ ...s0, batch: s.batch + 1, beat: 0, write: 0 }, "write"));
  };

  // ---------- stop, resume, errors ----------

  const stop = () =>
    update((cur) => {
      if (cur.task) return stopTask(cur);
      if (!running(cur)) return cur;
      const text =
        cur.work === "send"
          ? `I've stopped sending: **${n(cur.sent - sentBefore(cur))}** sent, **${n(recipients(cur) - (cur.sent - sentBefore(cur)))}** not sent yet. Press Continue when you're ready and I'll send the rest.`
          : "I've stopped. Nothing has been sent. Press Continue whenever you're ready.";
      return say({ ...cur, stopped: true }, text);
    });

  /** Continue after a Stop: the live line moves under the "Stopped" message, so it stays at the end of the thread. */
  const resume = () =>
    update((cur) => {
      if (cur.task) return resumeTask(cur);
      if (!cur.stopped) return cur;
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

  /** Changes typed at the review ("make it shorter", "remove the price"): the emails change, with Undo. */
  const act = (id: Edit | "test", said: string) => {
    if (id === "short") return setS(say(push({ ...s, short: true }, { t: "user", text: said }), "Done: all 3 emails are now under 70 words.", { undo: "short", points: "emails" }));
    if (id === "price") return setS(say(push({ ...s, noPrice: true }, { t: "user", text: said }), "Done: I took the price line out of email 1.", { undo: "price", points: "emails" }));
    setS(say(push({ ...s, tested: true }, { t: "user", text: said }), `I sent a test of email 1 to ${AGENT_USER.email}. Have a look and tell me if anything should change.`));
  };

  const undo = (entryId: number, edit: Edit) =>
    update((cur) => {
      const feed = cur.feed.map((e) => (e.id === entryId && e.t === "say" ? { ...e, undone: true } : e));
      const back = edit === "short" ? { short: false } : { noPrice: false };
      return say({ ...cur, ...back, feed }, edit === "short" ? "I've put the full-length emails back." : "I've put the price line back.", { points: "emails" });
    });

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

  /** "New post with agent" on Posts (designer 2026-12-09): a new chat in the dock where Saella asks what to post first;
   *  nothing runs until the user answers, and the answer starts the social task. */
  const askForPost = () => {
    closeAgentDetail();
    setViewed(null);
    setS({ ...say({ ...freshRun(), mode: "run" }, "What do you want to post? Tell me what it's about, plus any offer or date."), ask: "post" });
    openAgentDock();
  };

  /** A task handed over from its own screen (Social › Inbox's "Let Saella reply"): a new chat in the dock, in place of
   *  any run there (like New task), its steps running at once; the page underneath stays. The same task still under way
   *  (running, or its Review waiting) is not restarted: the click just brings the dock back to it (designer 2026-12-08). */
  const startTaskInDock = (said: string, draft: TaskDraft) => {
    closeAgentDetail();
    setViewed(null);
    if (!(s.task?.kind === draft.kind && s.task.phase !== "done")) setS(runTaskNow(freshRun(), said, draft));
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

  /** What the one composer does with free text at each stop. */
  const handleText = (text: string) => {
    const v = text.trim();
    if (!v) return;
    if (s.mode === "start") return start(v);
    if (s.ask === "post") return setS(beginTask({ ...s, ask: null }, "social", v));
    if (s.task) return setS(taskText(s, v));
    // The follow-up of step 1: the typed words fill who or where.
    if (s.ask === "brief") return setS(find(answered(s, v, "bubble"), fillFromText(s.brief!, v)));
    // Out of scope at any stop: say so with what Saella can do instead (an open question stays open).
    const no = declined(s, v);
    if (no) return setS(no);
    // A Leads session reads the words as one of its tasks (or a description), never as the outreach job.
    if (s.ask === "leads" || s.ask === "leadsWho" || (s.leads && !s.job)) return setS(leadsText(answered(s, v, "bubble"), v));
    // A page session answers about its page (or says what it can answer), never starts the outreach job unasked.
    if (s.page && !s.job) return setS(pageText(push(s, { t: "user", text: v }), v));
    if (!s.job) return setS(beginJob(s, v));
    const low = v.toLowerCase();
    if (/stop|dừng/.test(low) && running(s)) return stop();
    // The plan: a yes writes the emails; anything else is a change to the plan.
    if (s.step === "plan") return /^(ok|okay|yes|go|looks good|sounds good|write|do it)\b/.test(low) ? approvePlan(v) : setS(editPlan(s, v));
    if (s.step === "review") {
      if (/short|ngắn/.test(low) && !s.short) return act("short", v);
      if (/price|giá/.test(low) && !s.noPrice) return act("price", v);
      if (/test|thử/.test(low)) return act("test", v);
      if (/^(send|go|yes|ok)\b|gửi/.test(low)) return sendBatch(v);
    }
    if (s.step === "reply" && s.replyDraft && /send|yes|ok|gửi/.test(low)) return sendReply(v);
    if (s.step === "wrap" && /not now|later|\bno\b|wait/.test(low)) return nextBatch(false, v);
    if (s.step === "wrap" && /yes|start|next|go|ok/.test(low)) return nextBatch(true, v);
    update((cur) =>
      say(
        push(cur, { t: "user", text: v }),
        running(cur)
          ? "Got it. I'll apply that once this step is done."
          : cur.halt
            ? "Let's reconnect your mailbox first. Then I'll pick up the send where it stopped."
            : cur.step === "review"
              ? `I can make the emails shorter, take the price line out or send you a test. Or press Send when it looks right.`
              : cur.step === "reply"
                ? `Let's answer ${FIRST_REPLY.company} first. Review the reply I drafted above.`
                : "Got it. I'll keep that in mind for the next batch."
      )
    );
  };

  return {
    s,
    start,
    answer,
    approvePlan,
    sendBatch,
    editEmail,
    reviewReply,
    sendReply,
    nextBatch,
    reconnect,
    stop,
    resume,
    undo,
    startJob,
    newTask,
    handleText,
    startLeads,
    startTaskInDock,
    askForPost,
    answerTask,
    startTask: startTaskRun,
    goTask: goTaskRun,
    retryTask,
    updateTask,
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
