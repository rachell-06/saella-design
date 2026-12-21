"use client";

import { Fragment, createContext, useContext } from "react";
import { useGuideDriver } from "./guide";
import { SendNotice } from "./send-notice";
import { type AgentRun, RunClock, useAgentRunState } from "./use-agent-run";

// The /agent runs live in the app shell, not in the page (Apollo's AI Assistant): "Open in …" goes to the real page and
// the same conversation docks on the right, still running. The page and the dock are two views of the open run; the
// other chats' runs go on behind it, each on its own clock.
// Mock: the runs are client state and reset on reload. Backend: a run is the agent's task, streamed over SSE
// (PRD-03 AC-AG-S-01..05), so any view can attach to it.
const AgentRunContext = createContext<AgentRun | null>(null);

export function AgentRunProvider({ children }: { children: React.ReactNode }) {
  const run = useAgentRunState();
  // The Getting started chat moves on wherever the user is (guide.ts): a step done on its page brings the next.
  useGuideDriver();
  return (
    <AgentRunContext.Provider value={run}>
      {run.clocks.list.map((c) => (
        <Fragment key={c.id}>
          <RunClock {...c} setRun={run.clocks.setRun} />
          <SendNotice {...c} shown={c.id === run.open && !run.viewing} />
        </Fragment>
      ))}
      {children}
    </AgentRunContext.Provider>
  );
}

export function useAgentRun(): AgentRun {
  const run = useContext(AgentRunContext);
  if (!run) throw new Error("useAgentRun needs AgentRunProvider (app-shell.tsx)");
  return run;
}
