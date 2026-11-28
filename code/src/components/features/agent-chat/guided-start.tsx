"use client";

import { useEffect } from "react";
import { openAgent, retireChoices, useAgentChat } from "@/components/features/agent-chat/agent-chat-provider";
import type { Part } from "@/components/features/agent-chat/data";
import { STEPS, type SetupStep, setupActions, useSetupDone, useSetupProgress } from "@/lib/mock/setup-progress";

// Guided start (PRD Organization AC-ORG-GS-01..08, ORG-GUIDE-001, EC-ORG-10, BR-RULE-ORG-13; PRD-03 US-AG-GS,
// AC-AG-GS-01/02, AG-GUIDE-001; Onboarding AC-ONB-W-02). Turns the Get started progress (lib/mock/setup-progress.ts)
// into messages in one "Getting started" conversation. Renders nothing; mounted once in AppShell.
// - First Overview load after onboarding (?tour=1): the agent window opens with a greeting and two paths, guided or
//   the checklist (decisions.md "Dẫn bắt đầu": the existing window, not a centered modal).
// - Guided: the agent offers the first step not done and not skipped, one at a time, each with its action (go to the
//   step, or for "data" ask the agent) and "Skip for now". Nothing is created or sent from here: buttons only open
//   the screen or ask a question, and sending stays behind the batch Review / approval card (BR-RULE-ORG-13).
// - When the offered step is done (proven or ticked on the checklist) it offers the next, after a short pause
//   (AG-GUIDE-001 pacing). A step ticked by hand is never offered.
// - Closing the window before choosing, or choosing the checklist: quiet from then on, no reminders (EC-ORG-10).
// - Once per workspace: what was offered is remembered, so a reload neither reopens it nor repeats a step.

export const GUIDE_THREAD = "th-guide";
const TITLE = "Getting started";
/** Pause before the next suggestion (AG-GUIDE-001 "idle-pause pacing"). */
const PAUSE_MS = 700;

const GREETING: Part[] = [
  { kind: "text", text: "Welcome to Saella. Want me to walk you through setup, one step at a time?" },
  {
    kind: "links",
    items: [
      { label: "Yes, guide me", action: "guide:start" },
      { label: "I'll use the checklist", action: "guide:checklist" },
    ],
  },
];

function offerParts(step: SetupStep): Part[] {
  const n = STEPS.indexOf(step) + 1;
  return [
    { kind: "text", text: `Step ${n} of ${STEPS.length}: ${step.label}. ${step.why}` },
    {
      kind: "links",
      items: [
        step.href ? { label: step.cta, href: step.href } : { label: step.cta, prompt: step.prompt },
        { label: "Skip for now", action: `guide:skip:${step.key}` },
      ],
    },
  ];
}

export function GuidedStartDriver() {
  const chat = useAgentChat();
  const progress = useSetupProgress();
  const { done } = useSetupDone();
  // Never talk over a turn that is running in this conversation (the data step's search, for one).
  const busyHere = chat.busy?.threadId === GUIDE_THREAD;
  const { patchThread, post, setPanelThreadId } = chat;

  useEffect(() => {
    if (busyHere) return;
    const { guide, said, skipped } = progress;
    let next: { key: string; parts: Part[]; open?: boolean; finish?: boolean } | null = null;

    if (guide === "offered" && said !== "greeting") {
      next = { key: "greeting", parts: GREETING, open: true };
    } else if (guide === "dismissed" && said !== "checklist" && said !== "closed") {
      // Chose the checklist: one line, then quiet.
      next = { key: "checklist", parts: [{ kind: "text", text: "OK. The checklist is on Overview. Ask me anytime." }] };
    } else if (guide === "guided") {
      const step = STEPS.find((s) => !done.has(s.key) && !skipped.includes(s.key));
      if (step) {
        if (said !== step.key) next = { key: step.key, parts: offerParts(step) };
      } else if (STEPS.every((s) => done.has(s.key))) {
        next = { key: "finished", parts: [{ kind: "text", text: "Setup is done. Your results will show on Overview." }], finish: true };
      } else if (said !== "rest") {
        next = { key: "rest", parts: [{ kind: "text", text: "That's all for now. Skipped steps stay on the Overview checklist." }] };
      }
    }
    if (!next) return;
    const say = next;
    const timer = window.setTimeout(
      () => {
        patchThread(GUIDE_THREAD, retireChoices);
        post(GUIDE_THREAD, "agent", say.parts, TITLE);
        setupActions.said(say.key);
        if (say.finish) setupActions.setGuide("finished");
        if (say.open) {
          setPanelThreadId(GUIDE_THREAD);
          openAgent();
        }
      },
      say.open ? 0 : PAUSE_MS
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- patchThread / post / setPanelThreadId are recreated each render
  }, [progress, done, busyHere]);

  return null;
}
