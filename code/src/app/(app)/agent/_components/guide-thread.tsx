"use client";

import { useMemo } from "react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { useSetupDone, useSetupProgress } from "@/lib/mock/setup-progress";
import { guideAsks, guideFeed, guideText } from "./guide";
import { useStepRoute } from "./guide-card";
import { readOnlyRun } from "./past-chats";
import { AGENT_MENUS } from "./prompt-menus";
import { type RunState, freshRun } from "./run-model";
import { FLOAT_COMPOSER, ThreadView } from "./thread-view";
import type { AgentRun } from "./use-agent-run";

/**
 * The Getting started chat (guide.ts), open in place of the live run on /agent or in the dock, like a past chat: its
 * lines from the setup store, its cards live. Typed words answer the card waiting (yes, checklist, skip, a website; a
 * step's screen opens with this chat in the dock, guide-card useStepRoute) and stay here; only a task the agent does
 * starts a new chat.
 */
export function GuideThread({ run, column, footerClassName = "pb-3" }: { run: AgentRun; column: string; footerClassName?: string }) {
  const p = useSetupProgress();
  const { done } = useSetupDone();
  const route = useStepRoute();
  const s = useMemo<RunState>(() => ({ ...freshRun(), mode: "run", feed: guideFeed(p.log, p.guide, done, p.skipped, p.website) }), [p, done]);
  return (
    <ThreadView
      run={readOnlyRun(run, s)}
      column={column}
      readOnly
      footerClassName={footerClassName}
      footer={
        <ChatComposer
          busy={false}
          onSend={(t, files) => {
            if (files || !guideText(t, done, route.go)) run.start(t, files);
          }}
          onStop={() => {}}
          placeholder={guideAsks(done) ? "Or tell me what you want…" : "Ask anything"}
          inline
          surfaceClassName={FLOAT_COMPOSER}
          menus={AGENT_MENUS}
        />
      }
    />
  );
}
