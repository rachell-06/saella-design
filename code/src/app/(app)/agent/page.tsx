import { Suspense } from "react";
import type { Metadata } from "next";
import { AgentWorkspace } from "./_components/agent-workspace";

export const metadata: Metadata = { title: "Agent · Saella" };

// The agent's own page (decisions.md "Agent: trang riêng /agent"): one prompt runs a whole task of any Saella feature
// (email outreach, a social post, inbox replies, a leads clean-up), with one review before anything external happens
// (PATTERNS 9.4). The dock stays on every other screen for help in place. It reads `?ask=` (a task handed in from
// another page), so it renders in a Suspense boundary.
export default function AgentPage() {
  return (
    <Suspense>
      <AgentWorkspace />
    </Suspense>
  );
}
