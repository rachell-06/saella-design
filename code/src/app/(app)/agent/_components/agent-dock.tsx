"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeftIcon, ChevronRightIcon, SquarePenIcon, XIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import type { SentFile } from "@/components/features/agent-chat/data";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { closeAgentDock, useDockPrefill } from "@/lib/mock/agent-status";
import { requestLeave } from "@/lib/leave-guard";
import { cn } from "@/lib/utils";
import { useAgentRun } from "./agent-run-provider";
import { ChatSwitcher } from "./chat-switcher";
import { GUIDE_CHAT } from "./guide";
import { GuideThread } from "./guide-thread";
import { HistoryMenu, PastThread } from "./history-menu";
import { pastChat } from "./past-chats";
import { StartView } from "./start-view";
import { AGENT_MENUS } from "./prompt-menus";
import { composerHint, running } from "./run-model";
import { COLUMN, DOCK_COLUMN, FLOAT_COMPOSER, ThreadView, useComposeInChat } from "./thread-view";

// The /agent agent minimised, docked on the right of every other page (Apollo's AI Assistant). It is the app's one
// agent chat: the floating "Ask the agent" bubble, Ctrl K and openAgent() from other screens open it. With no run yet it shows
// the compact start (the question, the composer, the suggestion lines) and Send starts the run right here. With a run
// it shows the same thread as /agent, still running, so the user keeps talking while looking at the real page.
// Header, after Gemini's side panel (designer 2026-12-01): the chat's title, a dropdown of every chat (ChatSwitcher; a
// past one opens here), then Expand/Show the page, ⋮ (HistoryMenu: Open in Agent page, Agent instructions), New task (a new
// chat on the start here; the job before goes on in Recents) and × (hides the dock, the run goes on). Expand (designer 2026-11-30) widens the dock over the page's area, right here: no move to
// /agent, the URL and the page underneath stay; the thread and the start take the /agent page's column. Same parts as the page, narrower: the cards drop columns below 28rem
// (container queries in result-cards.tsx); a question's options are rows in the thread, the composer sits at the bottom.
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
    if (!requestLeave("/agent")) return;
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
      // Same ground as the /agent chat, white as Grok's (designer 2026-12-02), whether docked or expanded.
      className={cn("group/dock relative flex flex-col bg-background", expanded ? "min-w-0 flex-1" : "w-[26rem] shrink-0 border-l")}
    >
      {/* Expand: a small tab on the dock's left edge, halfway down, as Futern's (designer 2026-12-18; was in the header
          by ⋮ ✎ ×). ‹ widens the agent over the page, › gives the page back; the URL and the page stay. It shows only
          while the pointer is over the dock (or it has keyboard focus), with no tooltip. */}
      <Button
        variant="outline"
        size="icon-sm"
        aria-label={expanded ? "Show the page" : "Expand chat"}
        onClick={() => onExpandedChange?.(!expanded)}
        // It hangs inside the dock off its left border, never over the page: half of it over the page sat on the page's
        // scrollbar, which grew grey under the pointer. No hover change of its own.
        // Centred with top, not a translate: the button's press nudge (a translate) would replace it and jump it away mid-click.
        className="absolute top-[calc(50%-1rem)] left-0 z-20 h-8 w-5 rounded-l-none border-l-0 bg-card text-subtle-foreground opacity-0 transition-opacity group-hover/dock:opacity-100 hover:bg-card hover:text-subtle-foreground focus-visible:opacity-100 dark:hover:bg-card [&_svg]:size-3.5"
      >
        {expanded ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      </Button>
      <header className="flex h-12 shrink-0 items-center gap-1 border-b pr-2 pl-2">
        {/* The title opens every chat (ChatSwitcher, designer 2026-12-01). */}
        <h2 className="flex min-w-0 flex-1">
          <ChatSwitcher run={run} fallback="Agent" onAllChats={toAgentPage} />
        </h2>
        {/* Gemini's ⋮: the way to /agent, Agent instructions. */}
        <HistoryMenu run={run} onAgentPage={toAgentPage} />
        {/* Always there, as Gemini's ✎ (designer 2026-12-01). */}
        <Hint label="New task">
          <Button variant="ghost" size="icon-sm" aria-label="New task" onClick={run.newTask}>
            <SquarePenIcon />
          </Button>
        </Hint>
        {closeButton}
      </header>
      {past ? (
        <PastThread key={run.viewing} run={run} column={expanded ? COLUMN : DOCK_COLUMN} />
      ) : run.viewing === GUIDE_CHAT ? (
        <GuideThread run={run} column={expanded ? COLUMN : DOCK_COLUMN} footerClassName="pb-2" />
      ) : hasRun ? (
        // The composer floats over the thread's bottom, as on /agent (ThreadView `footer`).
        <ThreadView
          key={run.open}
          run={run}
          column={expanded ? COLUMN : DOCK_COLUMN}
          footerClassName="pb-2"
          footer={
            <DockComposer
              key={prefill.n}
              initialText={prefill.text}
              onSend={run.handleText}
              stoppable={running(run.s)}
              onStop={run.stop}
              // The dock is narrow: the hint without its example, so it fits one line.
              placeholder={composerHint(run.s).split(", e.g.")[0]}
            />
          }
        />
      ) : (
        <StartView key={prefill.n} compact={!expanded} initialText={prefill.text} onStart={run.start} onAsk={run.askPage} />
      )}
    </aside>
  );
}

/** The thread's composer; holds its own text so openAgent({ prompt }) can fill it while a run is open. */
function DockComposer({
  initialText,
  onSend,
  stoppable,
  onStop,
  placeholder,
}: {
  initialText: string;
  onSend: (t: string, files?: SentFile[]) => void;
  /** The run is working: the empty composer's Send is Stop (Grok, designer 2026-12-02). */
  stoppable: boolean;
  onStop: () => void;
  placeholder: string;
}) {
  const [text, setText] = useState(initialText);
  const ref = useRef<HTMLTextAreaElement>(null);
  // "Edit" on a message, or "Change something" on the Plan: the words (or none) here, the cursor in the composer.
  useComposeInChat((t) => {
    setText(t);
    ref.current?.focus();
  });
  return (
    <ChatComposer
      busy={false}
      text={text}
      onTextChange={setText}
      onSend={onSend}
      stoppable={stoppable}
      onStop={onStop}
      placeholder={placeholder}
      textareaRef={ref}
      inline
      surfaceClassName={FLOAT_COMPOSER}
      menus={AGENT_MENUS}
    />
  );
}
