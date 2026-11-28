"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useCreatedCampaigns } from "@/lib/mock/created-campaigns";

// Get started: the ONE list of setup steps and where the workspace is in it (PRD Organization AC-ORG-GS-08: the
// Overview checklist and the agent's guided start read one list; live app components/email/guided-steps.ts +
// lib/email/guided-progress.ts). The Overview checklist (setup-guide.tsx) and the agent's guided start
// (features/agent-chat/guided-start.tsx) both read it, so a step ticked on one shows on the other.
//
// A step is done when the data proves it, or when the user ticked it by hand (live isStepDone). Proof in this mock:
// - "data": the agent actually ran a company search (agent-chat-provider marks it when a turn returns companies), not
//   when the chat opens (AC-ORG-GS-08; live readGuidedProgress reads agent_tool_calls list_companies).
// - "campaign": a campaign was created this session.
// - every step, when the workspace is not fresh (the mock workspace has done all six).
//
// Guided start (PRD AC-ORG-GS-01..08, AG-GUIDE-001, decisions.md "Dẫn bắt đầu"): one time per workspace (live
// guided_start_at). Mock: kept in sessionStorage like the mock sign-in session, so a reload does not offer it again.
// Backend: progress from /api/email/onboarding (readGuidedProgress), ticks in business_companies.guided_steps_done,
// the one-time stamp in guided_start_at.

export type SetupStepKey = "company" | "data" | "campaign" | "template" | "domain" | "send";

export type SetupStep = {
  key: SetupStepKey;
  label: string;
  desc: string;
  cta: string;
  /** What the agent says when it offers the step in the guided start: why it matters, one line. */
  why: string;
  /** Where the button goes; a step with `prompt` asks the agent instead. */
  href?: string;
  prompt?: string;
  /** Steps a hand tick on this one also ticks (live `implies`). */
  implies?: SetupStepKey[];
};

// "Show me" hands a turn to the agent in the live app (SEE_DATA_TURN_KEY): self-contained, so it can be answered with
// no conversation before it.
const SEE_DATA_TURN = "Show me the companies in my target country and the industries I focus on.";

export const STEPS: SetupStep[] = [
  {
    key: "company",
    label: "Add company details",
    desc: "Your company, target countries and industries.",
    cta: "Add details",
    why: "I use your countries and industries to find buyers.",
    href: "/settings/workspace",
  },
  {
    key: "data",
    label: "Saella shows your data",
    desc: "See the companies matching your countries and industries.",
    cta: "Show me",
    why: "See how many companies match before you write anything.",
    prompt: SEE_DATA_TURN,
  },
  {
    key: "campaign",
    label: "Create the campaign",
    desc: "One container for the audience, its templates and its sends.",
    cta: "Create campaign",
    why: "It holds your audience, its emails and their results.",
    href: "/campaigns",
    implies: ["template"],
  },
  {
    key: "template",
    label: "Design the email",
    desc: "Write it yourself or let Saella design it, then edit in place.",
    cta: "Design email",
    why: "Write it yourself or let me draft it for you to edit.",
    href: "/templates",
  },
  {
    key: "domain",
    label: "Verify domain & sender",
    desc: "Add the DNS records and confirm the address you send from.",
    cta: "Verify",
    why: "Mail from your own verified domain reaches inboxes, not spam.",
    href: "/settings/domain",
  },
  {
    key: "send",
    label: "Send your first 50",
    desc: "Start small: a first batch of about 50 recipients.",
    cta: "Prepare the send",
    why: "A small first batch shows how buyers respond. You review it before it goes.",
    href: "/batches/new",
  },
];

/**
 * unseen: not offered yet · offered: greeting with the two paths is up · guided: the agent offers steps one at a time ·
 * dismissed: the user took the checklist or closed the offer, the agent stays quiet (EC-ORG-10) · finished: all done.
 */
export type GuideStatus = "unseen" | "offered" | "guided" | "dismissed" | "finished";

type State = {
  /** The workspace has nothing set up yet (set by the first-run tour from onboarding). */
  fresh: boolean;
  dataShown: boolean;
  marked: readonly SetupStepKey[];
  guide: GuideStatus;
  /** Steps the user skipped in the guided start; they stay on the checklist. */
  skipped: readonly SetupStepKey[];
  /** What the agent last said in the guided start, so a step is offered once (not again after a reload). */
  said: string | null;
};

const INITIAL: State = { fresh: false, dataShown: false, marked: [], guide: "unseen", skipped: [], said: null };
const KEY = "saella.setupProgress";

function load(): State {
  if (typeof window === "undefined") return INITIAL;
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<State> | null;
    return v ? { ...INITIAL, ...v } : INITIAL;
  } catch {
    return INITIAL;
  }
}

let state: State = load();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Not remembered past this page load; the session still holds it.
  }
  listeners.forEach((l) => l());
}

export function useSetupProgress() {
  return useSyncExternalStore(subscribe, () => state, () => INITIAL);
}

export function readSetupProgress() {
  return state;
}

/**
 * Steps done, by proof or by tick. `base`: steps the workspace already has (Overview preview states pass their own;
 * by default all of them unless the workspace is fresh).
 */
export function useSetupDone(base?: ReadonlySet<SetupStepKey>) {
  const s = useSetupProgress();
  const createdCampaign = useCreatedCampaigns().length > 0;
  return useMemo(() => {
    const proven = new Set<SetupStepKey>(base ?? (s.fresh ? [] : STEPS.map((x) => x.key)));
    if (s.dataShown) proven.add("data");
    if (createdCampaign) proven.add("campaign");
    const marked = new Set(s.marked);
    const done = new Set<SetupStepKey>([...proven, ...marked]);
    return { proven, marked, done };
  }, [base, s.fresh, s.dataShown, s.marked, createdCampaign]);
}

export const setupActions = {
  /** Tick or untick by hand (the checklist confirms first). */
  mark(keys: SetupStepKey[], on: boolean) {
    const next = new Set(state.marked);
    for (const k of keys) {
      if (on) next.add(k);
      else next.delete(k);
    }
    set({ marked: [...next] });
  },
  /** The agent returned companies for this workspace: "Saella shows your data" is proven. */
  dataShown() {
    if (!state.dataShown) set({ dataShown: true });
  },
  /** First Overview load after onboarding (?tour=1): offer the guided start once (AC-ONB-W-02, AC-ORG-GS-01). */
  offer() {
    if (state.guide !== "unseen") return false;
    set({ fresh: true, guide: "offered" });
    return true;
  },
  /** The offer was closed without a choice: quiet from here on, the checklist stays (EC-ORG-10). */
  closeOffer() {
    if (state.guide === "offered") set({ guide: "dismissed", said: "closed" });
  },
  setGuide(guide: GuideStatus) {
    set({ guide });
  },
  skip(key: SetupStepKey) {
    if (!state.skipped.includes(key)) set({ skipped: [...state.skipped, key] });
  },
  said(said: string) {
    set({ said });
  },
};

/** Guided-start actions carried by buttons in the chat (links part `action`). */
export type GuideAction = "guide:start" | "guide:checklist" | `guide:skip:${SetupStepKey}`;

export function runGuideAction(action: string) {
  if (action === "guide:start") {
    if (state.guide !== "finished") set({ guide: "guided", skipped: [] });
  } else if (action === "guide:checklist") {
    set({ guide: "dismissed" });
  } else if (action.startsWith("guide:skip:")) {
    const key = action.slice("guide:skip:".length) as SetupStepKey;
    if (STEPS.some((s) => s.key === key)) setupActions.skip(key);
  }
}
