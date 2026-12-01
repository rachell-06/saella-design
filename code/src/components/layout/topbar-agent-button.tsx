"use client";

import { useSyncExternalStore } from "react";
import { useAgentRun } from "@/app/(app)/agent/_components/agent-run-provider";
import { type WorkKey, checking, liveLabel, needsYou, running } from "@/app/(app)/agent/_components/run-model";
import { SaellaMini } from "@/components/saella/saella-mini";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PAST_TASKS } from "@/lib/mock/agent-run";

// The top bar's "Ask the agent", carrying the agent's status in the same control (designer 2026-12-01, draft for
// review, decisions.md "Chưa chốt"; replaces the separate status pill). Three states:
// - idle: Saella mini + "Ask the agent".
// - working: Saella mini tilts her head (state "thinking") and the label is the step's short name ("Finding
//   companies…"); the thread's full line and live count are in the tooltip. Fixed label width, so the button (and the
//   centred search beside it) doesn't move from step to step.
// - needs you (wins over working: the user is what blocks it): "Ask the agent" + a count badge. Counts the run's own
//   question or OK and the earlier tasks flagged needsYou (PAST_TASKS). Information only: the click is the same.
// Reads the run (use-agent-run.ts) and the mock; changes neither. Only the top bar's button: the floating launcher and
// the per-screen agent buttons are left alone.
//
// Preview: `?waiting=0` on any page counts the earlier tasks as handled (kept for the tab, sessionStorage), so the
// button shows only the live run; `?waiting=1` brings them back.

/** One short label per step, so the label keeps its width through a step (the thread's own line is longer). */
const STEP: Record<WorkKey, string> = {
  find: "Finding companies",
  unlock: "Unlocking emails",
  write: "Writing emails",
  setup: "Building campaign",
  send: "Sending emails",
  retry: "Retrying bounces",
};

const PAST_WAITING = PAST_TASKS.flatMap((g) => g.tasks).filter((t) => t.needsYou).length;
const WAITING_KEY = "saella:preview-waiting";

function readPastWaiting() {
  try {
    const v = new URLSearchParams(window.location.search).get("waiting");
    if (v === "0" || v === "1") sessionStorage.setItem(WAITING_KEY, v);
    return sessionStorage.getItem(WAITING_KEY) === "0" ? 0 : PAST_WAITING;
  } catch {
    return PAST_WAITING;
  }
}
const noSubscribe = () => () => {};

export function TopbarAgentButton({
  ref,
  dockShown,
  onOpenDock,
  onCloseDock,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  dockShown: boolean;
  onOpenDock: () => void;
  onCloseDock: () => void;
}) {
  const { s } = useAgentRun();
  const pastWaiting = useSyncExternalStore(noSubscribe, readPastWaiting, () => PAST_WAITING);
  const runWaits = needsYou(s);
  const waiting = pastWaiting + (runWaits ? 1 : 0);
  const working = !waiting && running(s);

  const step = s.work ? (s.work === "find" && checking(s) ? "Checking emails" : STEP[s.work]) : "Working";
  const live = liveLabel(s);
  const tasks = `${waiting} ${waiting === 1 ? "task needs" : "tasks need"} you`;
  const tip = waiting ? tasks : working ? (live.count ? `${live.label} · ${live.count}` : live.label || step) : null;
  const name = waiting ? `Ask the agent, ${tasks}` : working ? `Ask the agent, ${step.toLowerCase()}` : undefined;

  // Its job stays "Ask the agent" in every state: it opens the dock (the live run, or the start view) and closes it
  // while it shows. The count is information only; the waiting chats are in the dock's chat menu and on /agent.
  const onClick = () => (dockShown ? onCloseDock() : onOpenDock());

  return (
    // Tooltip always mounted (content only when there is something to say), so a state change never remounts the
    // button under the user's focus.
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={ref}
          aria-pressed={dockShown}
          aria-label={name}
          onClick={onClick}
          // Solid ink, after Apollo's "AI Assistant" (designer 2026-11-30; the brand-tint AI button read too faint
          // here): stands apart from the outline controls without taking the page's one solid orange. Icon: Saella
          // mini; same height as the search beside it.
          // One width in every state (designer 2026-12-01), the widest one's, so the search beside it never moves.
          className="w-[11.625rem] border-transparent bg-foreground text-background hover:bg-foreground/85 hover:text-background aria-pressed:bg-foreground/80"
        >
          {/* Saella mini on her disc (designer 2026-11-30): the disc keeps her white face and ink lines readable on the
              ink button. On the white button (dark theme) no disc: her lines take the button's dark text and her face
              the light colour, as on a light page. --mini-ink is resolved on the span, before the svg redefines
              --background. */}
          <span className="flex dark:[--mini-ink:var(--background)]">
            <SaellaMini
              size={22}
              state={working ? "thinking" : "idle"}
              aria-hidden
              className="-mx-0.5 size-[22px] dark:text-(--mini-ink) dark:[--background:var(--foreground)] dark:[--primary-soft:transparent]"
            />
          </span>
          {working ? <span className="w-[8.75rem] truncate text-left">{step}…</span> : "Ask the agent"}
          {waiting > 0 && (
            // Solid primary with its own foreground (white on light, ink on dark): the pair that passes AA, unlike
            // white on brand (DESIGN.md §4.1). Same count badge as the bell's.
            <Badge aria-hidden className="ml-0.5 h-4 min-w-4 px-1 leading-none tabular-nums">
              {waiting > 9 ? "9+" : waiting}
            </Badge>
          )}
        </Button>
      </TooltipTrigger>
      {tip && <TooltipContent className="max-w-64">{tip}</TooltipContent>}
    </Tooltip>
  );
}
