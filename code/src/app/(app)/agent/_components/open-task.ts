"use client";

import { useRouter } from "next/navigation";
import { requestLeave } from "@/lib/leave-guard";
import { closeAgentDock } from "@/lib/mock/agent-status";
import { useAgentRun } from "./agent-run-provider";

/**
 * Opens /agent on a new task with `fill` in its composer, not sent (designer 2026-12-04): Social › Posts' "New post with
 * agent" and the page's own task in the dock. Like New task, the job open before goes on in Recents.
 */
export function useOpenAgentTask() {
  const run = useAgentRun();
  const router = useRouter();
  return (fill: string) => {
    const href = `/agent?ask=${encodeURIComponent(fill)}`;
    if (!requestLeave(href)) return;
    closeAgentDock();
    run.newTask();
    router.push(href);
  };
}
