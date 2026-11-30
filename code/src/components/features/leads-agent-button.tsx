"use client";

import { useAgentRun } from "@/app/(app)/agent/_components/agent-run-provider";
import type { LeadsContext } from "@/app/(app)/agent/_components/leads-session";
import { AnimatedSparkles } from "@/components/saella/animated-sparkles";
import { Button } from "@/components/ui/button";

// Leads' one way into the agent (PATTERNS 9.20): "Run with agent" at the end of the tab row, the same place on all
// three tabs. It opens the agent dock on the right with a new chat that starts from what the tab shows (the tab, the
// rows ticked): the user's first message is written for them, the agent answers with the tasks it can do here, and
// the results come back as cards in that chat (leads-session.ts). The button is the touchpoint's one agent mark.

/** Hidden for now (designer 2026-11-30): the button and its Leads chat are kept, ready to switch back on with `true`
 *  if the team changes its mind. Off, the Leads tabs have no agent entry; the agent is reached from "Ask the agent". */
export const LEADS_AGENT_BUTTON = false;

export function LeadsAgentButton({ context }: { context: LeadsContext }) {
  const run = useAgentRun();
  if (!LEADS_AGENT_BUTTON) return null;
  return (
    <Button variant="ai" size="sm" onClick={() => run.startLeads(context)}>
      <AnimatedSparkles data-icon="inline-start" />
      Run with agent
    </Button>
  );
}
