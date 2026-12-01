"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SquarePenIcon, XIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { closeAgentDetail, closeAgentDock, useDockPrefill } from "@/lib/mock/agent-status";
import { cn } from "@/lib/utils";
import { useAgentRun } from "./agent-run-provider";
import { StepTracker } from "./step-tracker";
import { ChatSwitcher } from "./chat-switcher";
import { HistoryMenu, PastThread } from "./history-menu";
import { pastChat } from "./past-chats";
import { StartView } from "./start-view";
import { AGENT_MENUS } from "./prompt-menus";
import { AskCard, COLUMN, ComposerNote, DOCK_COLUMN, FLOAT_COMPOSER, ThreadView, useComposeInChat } from "./thread-view";

// The /agent agent minimised, docked on the right of every other page (Apollo's AI Assistant). It is the app's one
// agent chat: the top bar's "Ask the agent", Ctrl K and openAgent() from other screens open it. With no run yet it shows
// the compact start (the question, the composer, the suggestion lines) and Send starts the run right here. With a run
// it shows the same thread as /agent, still running, so the user keeps talking while looking at the real page.
// Header, after Gemini's side panel (designer 2026-12-01): the chat's title, a dropdown of every chat (ChatSwitcher; a
// past one opens here), then ⋮ (HistoryMenu: Expand chat, Open in Agent page, Agent instructions), New task (back to
// the start here) and × (hides the dock, the run goes on). Expand (designer 2026-11-30) widens the dock over the page's area, right here: no move to
// /agent, the URL and the page underneath stay; the thread and the start take the /agent page's column. Same parts as the page, narrower: the cards drop columns below 28rem
// (container queries in result-cards.tsx); the question card and the composer sit at the bottom.
export function AgentDock({
  expanded = false,
  onExpandedChange,
}: {
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const run = useAgentRun();
  const router = useRouter();
  const prefill = useDockPrefill();
  const toAgentPage = () => {
    onExpandedChange?.(false);
    closeAgentDock();
    router.push("/agent");
  };
  const hasRun = run.s.mode === "run";
  const closeButton = (
    <Hint label="Close">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close agent"
        onClick={() => {
          onExpandedChange?.(false);
          closeAgentDock();
        }}
      >
        <XIcon />
      </Button>
    </Hint>
  );
  // A past chat picked in the history menu, read-only in place of the live run (which goes on).
  const past = run.viewing ? pastChat(run.viewing) : undefined;
  return (
    <aside
      aria-label="Agent"
      // Same ground as the /agent chat (bg-muted/60) whether docked or expanded (designer 2026-11-30).
      className={cn("flex flex-col bg-muted/60", expanded ? "min-w-0 flex-1" : "w-[26rem] shrink-0 border-l")}
    >
      <header className="flex h-12 shrink-0 items-center gap-1 border-b pr-2 pl-2">
        {/* The title opens every chat (ChatSwitcher, designer 2026-12-01). */}
        <h2 className="flex min-w-0 flex-1">
          <ChatSwitcher run={run} fallback="Agent" onAllChats={toAgentPage} />
        </h2>
        {/* Gemini's ⋮: Expand, the way to /agent, Agent instructions. */}
        <HistoryMenu run={run} expanded={expanded} onExpandedChange={onExpandedChange} onAgentPage={toAgentPage} />
        {/* Always there, as Gemini's ✎ (designer 2026-12-01). */}
        <Hint label="New task">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="New task"
            onClick={() => {
              closeAgentDetail();
              run.newTask();
            }}
          >
            <SquarePenIcon />
          </Button>
        </Hint>
        {closeButton}
      </header>
      {past ? (
        <PastThread key={run.viewing} run={run} column={expanded ? COLUMN : DOCK_COLUMN} />
      ) : hasRun ? (
        // The question card and the composer float over the thread's bottom, as on /agent (ThreadView `footer`).
        <ThreadView
          run={run}
          column={expanded ? COLUMN : DOCK_COLUMN}
          footerClassName="pb-2"
          footer={
            <>
              <StepTracker run={run} />
              <AskCard run={run} />
              <DockComposer key={prefill.n} initialText={prefill.text} onSend={(t) => run.handleText(t)} ask={!!run.s.ask || !!run.s.leads?.awaiting} />
              <ComposerNote />
            </>
          }
        />
      ) : (
        <StartView key={prefill.n} compact={!expanded} initialText={prefill.text} onStart={run.start} onAsk={run.askPage} />
      )}
    </aside>
  );
}

/** The thread's composer; holds its own text so openAgent({ prompt }) can fill it while a run is open. */
function DockComposer({ initialText, onSend, ask }: { initialText: string; onSend: (t: string) => void; ask: boolean }) {
  const [text, setText] = useState(initialText);
  useComposeInChat(setText);
  return (
    <ChatComposer
      busy={false}
      text={text}
      onTextChange={setText}
      onSend={onSend}
      onStop={() => {}}
      placeholder={ask ? "Type your answer" : "Ask or change anything"}
      inline
      surfaceClassName={FLOAT_COMPOSER}
      menus={AGENT_MENUS}
    />
  );
}
