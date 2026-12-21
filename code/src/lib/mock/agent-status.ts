"use client";

import { useSyncExternalStore } from "react";

// What the agent is doing right now, for the sidebar: the Agent button and, under it, one small row per agent that is
// live (working or waiting for you). One writer: the chats in the app shell (setAgentStatuses, one status per chat, the
// ones behind the open one included), shown by /agent and the dock. Anything can read. Module state, so it survives moving between screens and resets
// on reload, like the run itself.
// Backend: the agent's task list (status per task, across agents such as an email agent) would feed this.

export type AgentStatus = {
  /** The chat it belongs to. */
  id: number;
  running: boolean;
  needsYou: boolean;
  /** The task's name for the sidebar row ("Email hotels about the new tiles"). Optional: without it the row reads
   *  "Outreach task". */
  title?: string;
};

/** One agent that is live now, as the sidebar lists it. */
export type LiveAgent = { id: string; title: string; href: string; state: "working" | "needs-you" };

/** The row's name when the chat has no title. */
export const AGENT_TASK_FALLBACK = "Outreach task";

const NONE: LiveAgent[] = [];
let live: LiveAgent[] = NONE;
const listeners = new Set<() => void>();

/** Every chat's state, as the chats in the app shell stand now. */
export function setAgentStatuses(all: AgentStatus[]) {
  const next = all
    .filter((s) => s.running || s.needsYou)
    .map((s): LiveAgent => ({ id: `chat-${s.id}`, title: s.title?.trim() || AGENT_TASK_FALLBACK, href: "/agent", state: s.running ? "working" : "needs-you" }));
  live = next.length ? next : NONE;
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Every agent live right now, one per chat (backend: the agent's task list). Empty when nothing is live. */
export function useLiveAgents() {
  return useSyncExternalStore(subscribe, () => live, () => NONE);
}

// ---------- the agent dock ----------
// The /agent agent, minimised: docked on the right of every other page (Apollo's AI Assistant). The one agent chat in
// the app (the old floating chat is gone). `available` is set by the run (a conversation exists); `open` by the user
// (the floating "Ask the agent" bubble, Ctrl K, openAgent() from other screens, "Open in …", the sidebar's Agent button or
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

/** Opens the dock; with `prompt`, its composer is filled with it (the user still presses Send). A trailing space is
 *  kept, so an opening like "How do I " leaves the caret ready for the next word. */
export function askAgentInDock(prompt?: string) {
  const text = prompt?.trim() ? prompt.trimStart() : "";
  if (text) {
    prefill = { text, n: prefill.n + 1 };
    for (const l of listeners) l();
  }
  openAgentDock();
}

export function useDockPrefill() {
  return useSyncExternalStore(subscribe, () => prefill, () => PREFILL_NONE);
}

// ---------- the result modal ----------
// What a result's Open shows in full, in a full-screen modal over the whole app (result-modal.tsx, PATTERNS 9.19; boss
// 2026-12-02, was a panel on the right of /agent).
// One at a time: another Open replaces it, × or Esc closes it. Works the same from /agent and from the dock on any
// page. Module state like the dock.

/** An object of the run, or `answer:<entry id>`: a page answer too long for the chat, as a document (page-cards.tsx);
 *  `task:<view>:<entry id>`: a view of a social, inbox or leads task (thread-parts openTaskView). */
export type AgentDetail = "list" | "emails" | "campaign" | "results" | `answer:${number}` | `task:${string}`;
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

