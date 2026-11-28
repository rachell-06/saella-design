"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { AgentStep } from "@/components/saella/agent-steps";
import { addCredits, readCreditBalance, spendCredits } from "@/lib/mock/credits";
import { runGuideAction, setupActions } from "@/lib/mock/setup-progress";
import {
  type BillableAction,
  FLOW_STEPS,
  type FlowStep,
  type Message,
  NOW,
  type Part,
  REPO_GATES,
  type Script,
  type SendSplit,
  type SentFile,
  type Thread,
  actionList,
  creditWord,
  creditsFor,
  planReply,
  seedThreads,
  splitOf,
  testSendRun,
  threadTitle,
  uid,
} from "./data";
import type { PartHandlers } from "./message-view";

// One agent engine for the whole app (PRD-03 AC-AG-C-01..05), shown in the docked side panel on every screen
// (decisions.md: no full /agent page). Provided by AppShell. Other screens open the panel, optionally with a first
// message, through openAgent({ prompt }) below. Mock: replies are scripted (data.ts planReply): steps play live, Stop
// cancels the turn, gated writes stop at an ApprovalCard (AC-AG-G-02/03) and continue once approved (AC-AG-G-04).
// One turn runs at a time.
// Credits (PATTERNS 9.18; PRD-05; PRD-03 AC-AG-W-01..03): 1 credit per billable action (data.ts
// BillableAction), charged through the shared store before the turn or the approval runs, so the sidebar and Billing ›
// Usage ("Agent actions") follow. Short of credits: nothing runs and a "Not enough credits" line opens Top up in place.
// A failed or stopped turn is refunded with its own ledger row.

/**
 * A guided-start offer that was answered or replaced loses its buttons (links with an `action`), so only the latest
 * offer can be acted on; what was said stays.
 */
export function retireChoices(t: Thread): Thread {
  const live = (p: Part) => !(p.kind === "links" && p.items.some((i) => i.action));
  return { ...t, messages: t.messages.map((m) => (m.parts.every(live) ? m : { ...m, parts: m.parts.filter(live) })) };
}

/** The ledger row for an agent charge (Billing › Usage, kind "agent"). */
const agentEntry = (actions: readonly BillableAction[]) => ({ kind: "agent", label: `Agent actions · ${actionList(actions)}` });
/** The charges of approvals in `parts` that ran without asking (resolve() flattens what follows them into the list). */
const autoCharges = (parts: Part[]) => parts.flatMap((p) => (p.kind === "approval" && p.auto ? (p.charges ?? []) : []));

type Busy = { threadId: string; msgId: string };

export type AgentChat = {
  threads: Thread[];
  busy: Busy | null;
  gates: FlowStep[];
  alwaysAllowed: FlowStep[];
  setAlwaysAllowed: (steps: FlowStep[]) => void;
  patchThread: (id: string, fn: (t: Thread) => Thread) => void;
  /**
   * Adds a message without running a turn (the guided start speaks first, AC-AG-GS-02). Creates the thread, named
   * `title`, when it is not there yet.
   */
  post: (threadId: string, role: Message["role"], parts: Part[], title?: string) => void;
  /** Sends into a thread; a new one when `threadId` is undefined or not there yet. Returns the thread's id. */
  send: (threadId: string | undefined, text: string, attachments?: SentFile[]) => string | undefined;
  stop: () => void;
  approve: (approvalId: string) => boolean;
  alwaysAllow: (approvalId: string) => void;
  decline: (approvalId: string) => void;
  setSplit: (approvalId: string, split: SendSplit) => void;
  retry: (threadId: string) => void;
  /** Handlers for the message view of one thread. */
  handlersFor: (threadId: string | undefined) => PartHandlers;
  /** The conversation open in the side panel; kept here so closing and reopening the panel keeps it. */
  panelThreadId: string | undefined;
  setPanelThreadId: (id: string | undefined) => void;
};

/** What another screen hands the agent: open the panel and, with a prompt, start a new conversation with it. */
export type OpenAgentRequest = { prompt?: string };
const OPEN_AGENT_EVENT = "saella:open-agent";

/**
 * Opens the docked agent panel from any screen, e.g. the Overview checklist's "Show me". With `prompt`, a new
 * conversation starts with it as the first message.
 */
export function openAgent(request: OpenAgentRequest = {}) {
  window.dispatchEvent(new CustomEvent<OpenAgentRequest>(OPEN_AGENT_EVENT, { detail: request }));
}

const AgentChatContext = createContext<AgentChat | null>(null);

export function useAgentChat() {
  const chat = useContext(AgentChatContext);
  if (!chat) throw new Error("useAgentChat needs <AgentChatProvider> (AppShell provides it)");
  return chat;
}

export function AgentChatProvider({ children, onOpenRequest }: { children: React.ReactNode; onOpenRequest?: () => void }) {
  // Seeds have fixed ids: they render on the server too, so they must match on hydration.
  const [threads, setThreads] = useState<Thread[]>(seedThreads);
  const [busy, setBusy] = useState<Busy | null>(null);
  // Which steps stop for approval: the live app's two (data.ts REPO_GATES).
  const gates = REPO_GATES;
  const [alwaysAllowed, setAllowed] = useState<FlowStep[]>([]);
  // The panel opens on the most recent conversation (threads are newest first); "New chat" clears it.
  const [panelThreadId, setPanelThreadId] = useState<string | undefined>(() => seedThreads()[0]?.id);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const allowedRef = useRef(alwaysAllowed);
  /** What the running turn was charged, so Stop can give it back. */
  const turnCharge = useRef<BillableAction[]>([]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // ---- state helpers ------------------------------------------------------------------------------------
  const patchThread = (id: string, fn: (t: Thread) => Thread) => setThreads((all) => all.map((t) => (t.id === id ? fn(t) : t)));
  const patchMessage = (threadId: string, msgId: string, fn: (m: Message) => Message) =>
    patchThread(threadId, (t) => ({ ...t, messages: t.messages.map((m) => (m.id === msgId ? fn(m) : m)) }));
  const append = (threadId: string, m: Message) =>
    setThreads((all) => {
      const t = all.find((x) => x.id === threadId);
      if (!t) return all;
      // Newest activity first (AC-AG-T-01).
      return [{ ...t, updatedAt: NOW, messages: [...t.messages, m] }, ...all.filter((x) => x.id !== threadId)];
    });
  const post = (threadId: string, role: Message["role"], parts: Part[], title = "") =>
    setThreads((all) => {
      const t = all.find((x) => x.id === threadId) ?? { id: threadId, title, visibility: "private" as const, updatedAt: NOW, messages: [] };
      return [{ ...t, updatedAt: NOW, messages: [...t.messages, { id: uid("m"), role, at: NOW, parts }] }, ...all.filter((x) => x.id !== threadId)];
    });
  const setStep = (threadId: string, msgId: string, i: number, patch: Partial<AgentStep>) =>
    patchMessage(threadId, msgId, (m) => ({
      ...m,
      parts: m.parts.map((p, pi) =>
        pi === 0 && p.kind === "steps" ? { ...p, steps: p.steps.map((s, si) => (si === i ? { ...s, ...patch } : s)) } : p
      ),
    }));

  const setAlwaysAllowed = (next: FlowStep[]) => {
    allowedRef.current = next;
    setAllowed(next);
  };

  /**
   * Approvals for steps that don't need asking (not gated, or always allowed) run straight away. The rest of a
   * send that went to the first few always waits: the user asked to look before it goes (R18).
   */
  function resolve(parts: Part[]): Part[] {
    return parts.flatMap((p) =>
      p.kind === "approval" &&
      p.state === "pending" &&
      !p.remainderOf &&
      (!gates.includes(p.step) || allowedRef.current.includes(p.step))
        ? [{ ...p, state: "approved" as const, auto: true }, ...resolve(p.after)]
        : [p]
    );
  }

  /** Stops the running turn at the step that is running now. Its credits come back: what it was paid for didn't run. */
  function stop() {
    if (!busy) return;
    const m = threads.find((t) => t.id === busy.threadId)?.messages.find((x) => x.id === busy.msgId);
    const steps = m?.parts[0]?.kind === "steps" ? m.parts[0].steps : [];
    const i = Math.max(0, steps.findIndex((s) => s.status === "running"));
    clearTimeout(timer.current);
    setStep(busy.threadId, busy.msgId, i, { status: "error", title: "Stopped by you", duration: undefined });
    const actions = turnCharge.current;
    const cost = creditsFor(actions);
    if (cost) addCredits(cost, { kind: "refund", label: "Agent prompt stopped" });
    turnCharge.current = [];
    patchMessage(busy.threadId, busy.msgId, (msg) => ({
      ...msg,
      parts: [
        ...msg.parts.map((p, pi) => (pi === 0 && p.kind === "steps" && cost ? { ...p, charge: { actions, refunded: true } } : p)),
        { kind: "notice", text: "You stopped this turn. Nothing after this step ran." },
      ],
    }));
    setBusy(null);
  }

  // ---- running a turn -----------------------------------------------------------------------------------
  /** `title`: the conversation's name, given once the first answer is in (an untitled thread only). */
  function run(threadId: string, script: Script, title?: string) {
    const msgId = uid("m");
    // Approvals that run without asking are part of this turn, so they are paid with it (before anything runs).
    const parts = resolve(script.parts);
    const actions = [...script.charges, ...autoCharges(parts)];
    const cost = creditsFor(actions);
    // Short of credits: refused before it runs, nothing half done (AC-AG-W-01/02).
    if (cost > readCreditBalance()) {
      append(threadId, { id: msgId, role: "agent", at: NOW, parts: [{ kind: "credits", cost, on: "turn" }] });
      return;
    }
    if (cost) spendCredits(cost, agentEntry(actions));
    turnCharge.current = actions;
    append(threadId, {
      id: msgId,
      role: "agent",
      at: NOW,
      parts: [{ kind: "steps", steps: script.steps.map((s) => ({ title: s.title, status: "pending", detail: s.detail })) }],
    });
    setBusy({ threadId, msgId });
    let i = 0;
    const tick = () => {
      if (i >= script.steps.length) {
        turnCharge.current = [];
        if (title) patchThread(threadId, (t) => (t.title ? t : { ...t, title }));
        if (script.fails) {
          // A turn that failed gives its credits back (AC-AG-W-03), with its own ledger row. The step it broke on turns
          // red (PATTERNS 9.4) and the error alert says what came back, so the closing line has no credits.
          if (cost) addCredits(cost, { kind: "refund", label: "Agent prompt failed" });
          const last = script.steps.length - 1;
          patchMessage(threadId, msgId, (m) => ({
            ...m,
            parts: [
              ...m.parts.map((p, pi) =>
                pi === 0 && p.kind === "steps"
                  ? { ...p, finished: true, steps: p.steps.map((s, si) => (si === last ? { ...s, status: "error" as const } : s)) }
                  : p
              ),
              ...parts.map((p) => (p.kind === "error" && cost ? { ...p, refunded: cost } : p)),
            ],
          }));
          setBusy(null);
          return;
        }
        const charge = { actions };
        // The agent really searched companies for this workspace: Get started "Saella shows your data" is proven
        // (AC-ORG-GS-08; live readGuidedProgress counts list_companies / aggregate_companies tool calls).
        if (parts.some((p) => p.kind === "companies")) setupActions.dataShown();
        patchMessage(threadId, msgId, (m) => ({
          ...m,
          parts: [...m.parts.map((p, pi) => (pi === 0 && p.kind === "steps" ? { ...p, finished: true, charge } : p)), ...parts],
        }));
        setBusy(null);
        return;
      }
      const step = script.steps[i];
      setStep(threadId, msgId, i, { status: "running" });
      timer.current = setTimeout(() => {
        setStep(threadId, msgId, i, { status: "done", duration: `${(step.ms / 1000).toFixed(1)}s` });
        i += 1;
        tick();
      }, step.ms);
    };
    tick();
  }

  function send(threadId: string | undefined, text: string, attachments?: SentFile[]) {
    if (busy) return undefined;
    const id = threadId ?? uid("th");
    if (!threads.some((t) => t.id === id)) setThreads((all) => [{ id, title: "", visibility: "private", updatedAt: NOW, messages: [] }, ...all]);
    append(id, { id: uid("m"), role: "user", at: NOW, attachments, parts: [{ kind: "text", text }] });
    // Let the user message land before the agent turn starts. The agent names the thread when it answers.
    timer.current = setTimeout(() => run(id, planReply(text, gates), threadTitle(text)), 250);
    return id;
  }

  function retry(threadId: string) {
    const lastUser = [...(threads.find((t) => t.id === threadId)?.messages ?? [])].reverse().find((m) => m.role === "user");
    const text = lastUser?.parts.find((p) => p.kind === "text");
    if (text && text.kind === "text") run(threadId, planReply(text.text.replace(/error|offline/gi, ""), gates));
  }

  // ---- approvals ----------------------------------------------------------------------------------------
  function findApproval(approvalId: string) {
    for (const t of threads)
      for (const m of t.messages) for (const p of m.parts) if (p.kind === "approval" && p.id === approvalId) return { t, m, p };
    return undefined;
  }
  const setApproval = (threadId: string, msgId: string, approvalId: string, patch: Partial<Extract<Part, { kind: "approval" }>>) =>
    patchMessage(threadId, msgId, (m) => ({
      ...m,
      parts: m.parts.map((p) => (p.kind === "approval" && p.id === approvalId ? { ...p, ...patch } : p)),
    }));

  /** Runs an approved step after paying for it. False (and nothing runs) when the balance is short. */
  function approve(approvalId: string) {
    const hit = findApproval(approvalId);
    if (!hit) return false;
    const first = splitOf(hit.p) === "first";
    // What runs after it, with any approval in there that runs without asking: paid together with this one.
    const next = first ? [] : resolve(hit.p.after);
    const actions = [...(hit.p.charges ?? []), ...autoCharges(next)];
    const cost = creditsFor(actions);
    if (cost && !spendCredits(cost, agentEntry(actions))) {
      append(hit.t.id, { id: uid("m"), role: "agent", at: NOW, parts: [{ kind: "credits", cost, on: "approval" }] });
      return false;
    }
    // The decided card's one line says what it cost.
    const paid = cost ? ` · ${creditWord(cost)} used` : "";
    setApproval(hit.t.id, hit.m.id, approvalId, { state: "running", error: undefined });
    timer.current = setTimeout(() => {
      // Only the first few went out: report on them and ask again for the rest (R18).
      if (first) {
        const test = testSendRun(hit.p, uid("ap"));
        setApproval(hit.t.id, hit.m.id, approvalId, { state: "approved", result: `${test.result}${paid}` });
        append(hit.t.id, { id: uid("m"), role: "agent", at: NOW, parts: test.parts });
        return;
      }
      setApproval(hit.t.id, hit.m.id, approvalId, { state: "approved", result: `${hit.p.result}${paid}` });
      if (next.length) append(hit.t.id, { id: uid("m"), role: "agent", at: NOW, parts: next });
    }, 1200);
    return true;
  }

  function alwaysAllow(approvalId: string) {
    const hit = findApproval(approvalId);
    if (!hit || !approve(approvalId)) return;
    setAlwaysAllowed([...new Set([...allowedRef.current, hit.p.step])]);
    toast.success(`Always allowed: ${FLOW_STEPS.find((s) => s.step === hit.p.step)?.label}`, {
      description: "The agent won't ask again for this step. Undo it with “Ask me again” under the step in the chat.",
    });
  }

  function decline(approvalId: string) {
    const hit = findApproval(approvalId);
    if (!hit) return;
    setApproval(hit.t.id, hit.m.id, approvalId, { state: "declined" });
    append(hit.t.id, {
      id: uid("m"),
      role: "agent",
      at: NOW,
      parts: [{ kind: "text", text: "OK, I didn't do it. Tell me what to change, or ask for something else." }],
    });
  }

  /** "20 first" or "all N" on a large send. The card remounts, so the confirm tick is given again for the new number. */
  function setSplit(approvalId: string, split: SendSplit) {
    const hit = findApproval(approvalId);
    if (!hit) return;
    setApproval(hit.t.id, hit.m.id, approvalId, { split });
  }

  const chat: AgentChat = {
    threads,
    busy,
    gates,
    alwaysAllowed,
    setAlwaysAllowed,
    patchThread,
    post,
    send,
    stop,
    approve,
    alwaysAllow,
    decline,
    setSplit,
    retry,
    handlersFor: (threadId) => ({
      onApprove: (id) => void approve(id),
      onAlwaysAllow: alwaysAllow,
      onDecline: decline,
      onPrompt: (t) => void send(threadId, t),
      // A guided-start choice reads as the user's reply, then the guide answers (guided-start.tsx).
      onAction: (action, label) => {
        if (busy) return;
        if (threadId) {
          patchThread(threadId, retireChoices);
          post(threadId, "user", [{ kind: "text", text: label }]);
        }
        runGuideAction(action);
      },
      onRetry: () => threadId && retry(threadId),
      onSplit: setSplit,
      alwaysAllowed,
      onAskAgain: (step) => {
        setAlwaysAllowed(allowedRef.current.filter((s) => s !== step));
        toast.success(`The agent will ask again before: ${FLOW_STEPS.find((s) => s.step === step)?.label}`);
      },
    }),
    panelThreadId,
    setPanelThreadId,
  };

  // openAgent(): open the panel; with a prompt, start a new conversation with it and show it there. The listener
  // reads the latest send through a ref, so a request made while a turn runs is not lost silently.
  const sendRef = useRef(send);
  const openRef = useRef(onOpenRequest);
  useEffect(() => {
    sendRef.current = send;
    openRef.current = onOpenRequest;
  });
  useEffect(() => {
    const onOpen = (e: Event) => {
      const prompt = (e as CustomEvent<OpenAgentRequest>).detail?.prompt?.trim();
      if (prompt) {
        const id = sendRef.current(undefined, prompt);
        if (id) setPanelThreadId(id);
        else toast.info("The agent is still answering", { description: "Ask again once this turn finishes, or press Stop." });
      }
      openRef.current?.();
    };
    window.addEventListener(OPEN_AGENT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_AGENT_EVENT, onOpen);
  }, []);

  return <AgentChatContext.Provider value={chat}>{children}</AgentChatContext.Provider>;
}
