import type { Metadata } from "next";
import { AgentWorkspace } from "./_components/agent-workspace";

export const metadata: Metadata = { title: "Agent · Saella" };

// The agent's own page (decisions.md "Agent: trang riêng /agent"): one prompt runs the whole outreach job, with a stop
// for the user's OK before credits are spent or anything is sent (PATTERNS 9.4). The side panel stays on every other
// screen for help in place.
export default function AgentPage() {
  return <AgentWorkspace />;
}
