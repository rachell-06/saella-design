"use client";

import { useSyncExternalStore } from "react";

// What the agents are doing right now, for the sidebar: the Agent button and, under it, one small row per agent that
// is live (working or waiting for you). Two writers: the /agent page (setAgentStatus, its one run) and the in-tab runs
// on CRM (setLiveRun, lib/use-agent-run.ts). Anything can read. Module state, so it survives moving between screens
// and resets on reload, like the runs themselves.
// Backend: the agent's task list (status per task, across agents such as an email agent) would feed this.

export type AgentStatus = {
  running: boolean;
  needsYou: boolean;
  /** The task's name for the sidebar row ("Email hotels about the new tiles"). Optional: without it the row reads
   *  "Outreach task". */
  title?: string;
};

/** One agent that is live now, as the sidebar lists it. */
export type LiveAgent = { id: string; title: string; href: string; state: "working" | "needs-you" };

/** The row's name when the /agent page gives no title. */
export const AGENT_TASK_FALLBACK = "Outreach task";

const IDLE: AgentStatus = { running: false, needsYou: false };
let status: AgentStatus = IDLE;
const tabRuns = new Map<string, Omit<LiveAgent, "id">>();
const NONE: LiveAgent[] = [];
let live: LiveAgent[] = NONE;
const listeners = new Set<() => void>();

function emit() {
  const page: LiveAgent[] =
    status.running || status.needsYou
      ? [
          {
            id: "agent-page",
            title: status.title?.trim() || AGENT_TASK_FALLBACK,
            href: "/agent",
            state: status.running ? "working" : "needs-you",
          },
        ]
      : [];
  const next = [...page, ...[...tabRuns].map(([id, r]) => ({ id, ...r }))];
  live = next.length ? next : NONE;
  for (const l of listeners) l();
}

/** The /agent page's run. Unchanged signature: `{ running, needsYou }`, `title` optional. */
export function setAgentStatus(next: AgentStatus) {
  if (next.running === status.running && next.needsYou === status.needsYou && next.title === status.title) return;
  status = next;
  emit();
}

/** An in-tab run (CRM): publish it while it works or waits for an OK; `null` when it ends. */
export function setLiveRun(id: string, run: Omit<LiveAgent, "id"> | null) {
  const had = tabRuns.get(id);
  if (!run) {
    if (!had) return;
    tabRuns.delete(id);
  } else {
    if (had && had.title === run.title && had.href === run.href && had.state === run.state) return;
    tabRuns.set(id, run);
  }
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useAgentStatus() {
  return useSyncExternalStore(subscribe, () => status, () => IDLE);
}

/** Every agent live right now: the /agent run first, then in-tab runs. Empty when nothing is live. */
export function useLiveAgents() {
  return useSyncExternalStore(subscribe, () => live, () => NONE);
}

// ---------- the agent dock ----------
// The /agent agent, minimised: docked on the right of every other page (Apollo's AI Assistant). The one agent chat in
// the app (the old floating chat is gone). `available` is set by the run (a conversation exists); `open` by the user
// (the top bar's "Ask the agent", Ctrl K, openAgent() from other screens, "Open in …", the sidebar's Agent button or
// live row; Close hides it, the run keeps going). With no run yet the dock shows the compact start view.

export type AgentDock = { available: boolean; open: boolean };
const DOCK_NONE: AgentDock = { available: false, open: false };
let dock: AgentDock = DOCK_NONE;

function setDock(next: AgentDock) {
  if (next.available === dock.available && next.open === dock.open) return;
  dock = next;
  for (const l of listeners) l();
}

/** The run says whether there is a conversation to show; without one the dock shows the start view. */
export function setAgentDockAvailable(available: boolean) {
  setDock({ ...dock, available });
}

export function openAgentDock() {
  setDock({ ...dock, open: true });
}

export function closeAgentDock() {
  setDock({ ...dock, open: false });
}

export function useAgentDock() {
  return useSyncExternalStore(subscribe, () => dock, () => DOCK_NONE);
}

/** Text another screen handed the agent (openAgent({ prompt })): it fills the dock's composer, never sends. `n` moves
 *  on each request, so the same text asked twice fills it again. */
export type DockPrefill = { text: string; n: number };
const PREFILL_NONE: DockPrefill = { text: "", n: 0 };
let prefill: DockPrefill = PREFILL_NONE;

/** Opens the dock; with `prompt`, its composer is filled with it (the user still presses Send). */
export function askAgentInDock(prompt?: string) {
  const text = prompt?.trim();
  if (text) {
    prefill = { text, n: prefill.n + 1 };
    for (const l of listeners) l();
  }
  openAgentDock();
}

export function useDockPrefill() {
  return useSyncExternalStore(subscribe, () => prefill, () => PREFILL_NONE);
}

// ---------- the detail panel on /agent ----------
// What a result card's Open shows in full, on the left of /agent with the chat narrowed to the right (PATTERNS 9.19).
// One at a time: another card's Open replaces it, × closes it. From the dock on another page, Open takes the user to
// /agent with that detail open. Module state like the dock, so it survives the move.

export type AgentDetail = "list" | "emails" | "campaign" | "results";
let detail: AgentDetail | null = null;

function setDetail(next: AgentDetail | null) {
  if (next === detail) return;
  detail = next;
  for (const l of listeners) l();
}

export const openAgentDetail = (d: AgentDetail) => setDetail(d);
export const closeAgentDetail = () => setDetail(null);

export function useAgentDetail() {
  return useSyncExternalStore(subscribe, () => detail, () => null);
}
