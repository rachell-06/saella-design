"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useCreatedCampaigns } from "@/lib/mock/created-campaigns";

// Get started: the ONE list of setup steps and where the workspace is in it (PRD Organization AC-ORG-GS-08: the
// Overview checklist and the agent's guided start read one list; live app components/email/guided-steps.ts +
// lib/email/guided-progress.ts). The Overview checklist (setup-guide.tsx) and the agent's Getting started chat
// (agent/_components/guide.ts) both read it, so a step ticked on one shows on the other.
//
// A step is done when the data proves it, or when the user ticked it by hand (live isStepDone). Proof in this mock:
// - "company": Company details saved (Settings › Company's Save, or Confirm on the agent's website draft).
// - "data": the agent actually showed companies (use-agent-run marks it when a chat gets a companies card), not when
//   the chat opens (AC-ORG-GS-08; live readGuidedProgress reads agent_tool_calls list_companies).
// - "campaign": a campaign was created this session.
// - every step, when the workspace is not fresh (the mock workspace has done all six).
//
// Getting started (PRD-03 AC-AG-HOME-06, AG-GUIDE-002; Organization AC-ORG-GS-09, EC-ORG-10): a chat of its own,
// offered once per workspace (live guided_start_at). Mock: the status and the chat's lines (`log`) are kept in
// sessionStorage like the mock sign-in session, so a reload neither offers it again nor loses the chat.
// Backend: progress from /api/email/onboarding (readGuidedProgress), ticks in business_companies.guided_steps_done,
// the one-time stamp in guided_start_at, the chat a thread of kind guide (POST /api/agent/guided-start).

export type SetupStepKey = "company" | "data" | "campaign" | "template" | "domain" | "send" | "social";

export type SetupStep = {
  key: SetupStepKey;
  label: string;
  desc: string;
  /** The step's button: the verb only (designer 2026-12-08); the step's title says what. */
  cta: string;
  /** Where the button goes; a step with `prompt` asks the agent instead. */
  href?: string;
  prompt?: string;
  /** Steps a hand tick on this one also ticks (live `implies`). */
  implies?: SetupStepKey[];
  /** Beyond the PRD's six (designer 2026-12-07): shown after them, never counted in "x / 6", the Overview gate or
   *  "Setup is done". Hidden with Social (app-sidebar SOCIAL_IN_MENU). */
  optional?: boolean;
};

// "Show me" hands a turn to the agent in the live app (SEE_DATA_TURN_KEY): self-contained, so it can be answered with
// no conversation before it.
const SEE_DATA_TURN = "Show me the companies in my target country and the industries I focus on.";

export const STEPS: SetupStep[] = [
  {
    key: "company",
    label: "Add company details",
    desc: "Your company, target countries and industries.",
    cta: "Add",
    href: "/settings/workspace",
  },
  {
    key: "data",
    label: "See matching companies",
    desc: "Companies in your countries and industries.",
    cta: "See",
    prompt: SEE_DATA_TURN,
  },
  {
    key: "campaign",
    label: "Create a campaign",
    desc: "It holds your audience, emails and results.",
    cta: "Create",
    href: "/campaigns",
    implies: ["template"],
  },
  {
    key: "template",
    label: "Design your email",
    desc: "Write it, or let Saella draft it for you.",
    cta: "Design",
    href: "/templates",
  },
  {
    key: "domain",
    label: "Verify domain & sender",
    desc: "Confirm the domain and address you send from.",
    cta: "Verify",
    href: "/settings/domain",
  },
  {
    key: "send",
    label: "Send your first 50",
    desc: "Start small, with about 50 companies.",
    cta: "Send",
    href: "/batches/new",
  },
  {
    // No proof in this mock (the social store seeds connected accounts for every workspace): done is a hand tick.
    key: "social",
    label: "Connect your social pages",
    desc: "One post to all your pages, in one click.",
    cta: "Connect",
    href: "/social/accounts",
    optional: true,
  },
];

/** The steps setup needs: what "x / 6", the progress bar, the Overview gate and "Setup is done" count. */
export const REQUIRED_STEPS = STEPS.filter((s) => !s.optional);
/** The steps on show: the optional Social step only while Social is in the app (`social`: SOCIAL_IN_MENU). */
export const shownSteps = (social: boolean) => STEPS.filter((s) => s.key !== "social" || social);

/**
 * unseen: not offered yet · offered: greeting with the two paths is up · guided: the agent offers steps one at a time ·
 * dismissed: the user took the checklist, the agent stays quiet (EC-ORG-10) · finished: all done.
 */
export type GuideStatus = "unseen" | "offered" | "guided" | "dismissed" | "finished";

/**
 * One line of the Getting started chat, as stored (guide-card.tsx draws them): the agent's words, the user's answer,
 * the greeting's two paths (`ask`), a step offered as a card (`step`), the companies the data step found (`data`).
 */
export type GuideLine = { id: number; at: number } & (
  | { t: "say"; text: string }
  | { t: "user"; text: string }
  | { t: "ask" }
  | { t: "step"; key: SetupStepKey }
  | { t: "data" }
  /** "Use my website" (step 1): the agent asks which site, then shows the draft it read from it. */
  | { t: "site" }
  | { t: "draft"; site: string }
  /** Step 4 done here: the first email the agent wrote, to use or open (designer 2026-12-07: no jump to Templates). */
  | { t: "email" }
  /** Step 5 here, by one of two paths: `self` (default), the agent walks the user through the records one at a time
   *  (where they are in it: `dnsAt`); `it`, the records went to `to` by email and the card waits to check them. */
  | { t: "dns"; via?: "self" | "it"; to?: string }
  /** Step 6 here: who the first send goes to, from which address, and Send. */
  | { t: "batch" }
);
/** A line before it gets its id and time (distributes over the union). */
export type NewGuideLine = GuideLine extends infer L ? (L extends GuideLine ? Omit<L, "id" | "at"> : never) : never;

/** Step 1 by the agent from the website: asking which site, reading it, the draft shown, then saved / edited in
 *  Settings, or the site couldn't be read. */
export type WebsiteDraft = { site: string; status: "asking" | "reading" | "draft" | "saved" | "edit" | "failed" };

type State = {
  /** The workspace has nothing set up yet (set by the first-run tour from onboarding). */
  fresh: boolean;
  dataShown: boolean;
  /** Company details saved since: proves step 1. */
  companySaved: boolean;
  website: WebsiteDraft | null;
  marked: readonly SetupStepKey[];
  guide: GuideStatus;
  /** Steps the user skipped in the guided start; they stay on the checklist. */
  skipped: readonly SetupStepKey[];
  /** What the agent last said in the guided start, so a step is offered once (not again after a reload). */
  said: string | null;
  /** The Getting started chat, oldest line first; empty until it is offered. */
  log: readonly GuideLine[];
  /** Step 5 done by the user, walked through by the agent: -1 finding where the domain is managed, 0…n-1 the record
   *  on show, n all added (ready to check). Kept, so a reload or a detour through Send to my IT resumes it. */
  dnsAt: number;
  /** false: the user has no website or domain of their own (a free email, "I don't have a website" in /setup). Step 5
   *  then means sending from Saella's shared address, with no DNS (designer 2026-12-07: onboarding fits every user).
   *  null: not known, the usual path with DNS. */
  ownDomain: boolean | null;
};

const INITIAL: State = {
  fresh: false,
  dataShown: false,
  companySaved: false,
  website: null,
  marked: [],
  guide: "unseen",
  skipped: [],
  said: null,
  log: [],
  dnsAt: -1,
  ownDomain: null,
};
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
    if (s.companySaved) proven.add("company");
    if (createdCampaign) proven.add("campaign");
    const marked = new Set(s.marked);
    const done = new Set<SetupStepKey>([...proven, ...marked]);
    return { proven, marked, done };
  }, [base, s.fresh, s.dataShown, s.companySaved, s.marked, createdCampaign]);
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
  /** Company details saved (Settings › Company, or the agent's website draft confirmed): step 1 is proven. */
  companySaved() {
    if (!state.companySaved) set({ companySaved: true });
  },
  setWebsite(website: WebsiteDraft | null) {
    set({ website });
  },
  /** First /agent load after onboarding (`?start=1`): offer Getting started once (AC-AG-HOME-06). */
  offer() {
    if (state.guide !== "unseen") return false;
    set({ fresh: true, guide: "offered" });
    return true;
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
  /** Where the user is in step 5's walk-through (State `dnsAt`). */
  setDnsAt(dnsAt: number) {
    set({ dnsAt });
  },
  /** /setup finished: Getting started starts over in a clean chat (no earlier greeting or step cards left above), the
   *  workspace counted as new and the guide on its way (designer 2026-12-07: the chat mixed an old greeting with the
   *  hand-off). Keeps what the user did (marked steps, company, website, ownDomain). */
  restartGuide() {
    set({ fresh: true, guide: "guided", log: [], said: null, skipped: [], dnsAt: -1 });
  },
  /** Whether the user has a domain of their own (State `ownDomain`). */
  setOwnDomain(ownDomain: boolean | null) {
    set({ ownDomain });
  },
  /** Adds lines to the Getting started chat; `said` remembers what the agent offered (once per step). */
  post(lines: NewGuideLine[], said?: string) {
    const at = Date.now();
    let id = state.log.at(-1)?.id ?? 0;
    const log = [...state.log, ...lines.map((l) => ({ ...l, id: ++id, at }) as GuideLine)];
    set(said === undefined ? { log } : { log, said });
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
