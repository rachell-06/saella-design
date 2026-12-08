"use client";

import { useRouter } from "next/navigation";
import { closeAgentDetail, closeAgentDock } from "@/lib/mock/agent-status";
import { useAgentRun } from "./agent-run-provider";

/**
 * Opens /agent on a new task with `fill` in its composer, not sent (designer 2026-12-04): Social › Posts' "New post with
 * agent" and the page's own task in the dock. Like New task, the chat open before is left where it is.
 */
export function useOpenAgentTask() {
  const run = useAgentRun();
  const router = useRouter();
  return (fill: string) => {
    closeAgentDetail();
    closeAgentDock();
    run.newTask();
    router.push(`/agent?ask=${encodeURIComponent(fill)}`);
  };
}
