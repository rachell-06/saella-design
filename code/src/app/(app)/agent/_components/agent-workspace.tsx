"use client";

import { useRef, useState } from "react";
import { Maximize2Icon, PanelLeftOpenIcon, SquarePenIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { closeAgentDetail, useAgentDetail } from "@/lib/mock/agent-status";
import { cn } from "@/lib/utils";
import { useAgentRun } from "./agent-run-provider";
import { DetailPanel } from "./detail-panel";
import { running, waitingOk } from "./run-model";
import { ChatSwitcher } from "./chat-switcher";
import { PastThread } from "./history-menu";
import { pastChat } from "./past-chats";
import { StartView } from "./start-view";
import { TaskList } from "./task-list";
import { AGENT_MENUS } from "./prompt-menus";
import { COLUMN, DOCK_COLUMN, FLOAT_COMPOSER, ThreadView, useComposeInChat } from "./thread-view";
import { WorkPanel } from "./work-panel";

// /agent: the agent runs the whole outreach job from one prompt (agent-first, approach 1; decisions.md). The chat is
// the page (boss feedback 2026-11-26): the task list on the left, grouped by campaign, and one readable thread in the
// middle (Claude, Unify) with the one composer docked under it. What the agent makes comes in as part of its message;
// "Open … →" shows it in full in the detail panel on the right, and the chat moves to a narrow column on the left (the
// dock's width), still running; × brings it back to the centre (PATTERNS 9.19). A work line or a sources button opens
// that work's steps and sources in the same place (WorkPanel).
// The run lives in the app shell (AgentRunProvider), so leaving this page doesn't stop it. The composer floats over
// the thread's bottom (Gemini; ThreadView `footer`); a question's options are rows in the thread (Grok, 2026-12-02).
export function AgentWorkspace() {
  const run = useAgentRun();
  const { s } = run;
  // Closed when the user comes in (designer 2026-12-01; was open): the start page gets the room, "Show tasks" at its
  // top left opens the list.
  const [tasksOpen, setTasksOpen] = useState(false);
  // While a detail shows, the task list steps aside for room; its toggle still brings it back for that detail.
  const [tasksBeside, setTasksBeside] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  // "Edit" on a message of the user's puts its words back here to change and send again.
  useComposeInChat((text) => {
    setDraft(text);
    composerRef.current?.focus();
  });
  const picked = useAgentDetail();
  // A past chat picked in the task list: read-only in place of the live run, which goes on (PastChatBar leads back).
  const past = run.viewing ? pastChat(run.viewing) : undefined;
  const detail = s.mode === "run" && !past ? picked : null;
  const [prevDetail, setPrevDetail] = useState(detail);
  if (detail !== prevDetail) {
    setPrevDetail(detail);
    if (!detail || !prevDetail) setTasksBeside(false);
  }
  const showList = detail ? tasksBeside : tasksOpen;
  const setShowList = detail ? setTasksBeside : setTasksOpen;

  const showTasks = !showList && (
    <Hint label="Show tasks">
      <Button variant="ghost" size="icon-sm" aria-label="Show tasks" onClick={() => setShowList(true)}>
        <PanelLeftOpenIcon />
      </Button>
    </Hint>
  );

  return (
    // Full bleed inside the page frame: cancel the page padding, and
    // take the height under the 3rem top bar.
    <div className="-m-4 flex h-[calc(100svh-3rem)] min-h-[560px] md:-m-6 md:-mt-4">
      {/* The task list slides open and shut (Beautiful UI's SidebarNav collapse, MIT: width over 280ms on its ease-out,
          the content fading ahead of it); it stays mounted, so its open folders and filter survive a Hide. */}
      <div
        inert={!showList}
        className="h-full shrink-0 overflow-hidden transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: showList ? "16rem" : 0, transitionTimingFunction: "cubic-bezier(0.16,1,0.3,1)" }}
      >
        <TaskList
          s={s}
          viewing={run.viewing}
          onView={run.view}
          onCurrent={run.back}
          open={showList}
          onNew={() => {
            closeAgentDetail();
            run.newTask();
          }}
          onCollapse={() => setShowList(false)}
        />
      </div>
      {s.mode === "start" && !past ? (
        <div className="relative flex min-w-0 flex-1 flex-col">
          {showTasks && <div className="absolute top-2 left-2 z-10">{showTasks}</div>}
          <StartView onStart={run.start} />
        </div>
      ) : (
        <>
          {/* Chat on the left, the opened object on the right (designer 2026-11-28, like Claude's artifacts / ChatGPT's
              canvas; was detail left, chat right). */}
          <section
            aria-label="Conversation"
            // White ground, as Grok's (designer 2026-12-02; was a faint grey from 2026-11-27): the composer stands apart
            // by its border and shadow, tables by their frame.
            className={cn("flex min-w-0 flex-col bg-background", detail ? "w-[26rem] shrink-0 border-r" : "flex-1")}
          >
            {/* Same header as the dock (designer 2026-11-27): the agent's face, the task, then History (the task list) and
                New task. Expand and Close only exist in the dock; this is already the full view. */}
            <header className="flex h-12 shrink-0 items-center gap-1 border-b pr-2 pl-2">
              {showTasks}
              {/* The title opens every chat, as in the dock (ChatSwitcher). */}
              <h1 className="flex min-w-0 flex-1">
                <ChatSwitcher run={run} fallback="New task" onAllChats={() => setShowList(true)} />
              </h1>
              {/* No Working / Stopped badge here (designer 2026-12-02): the work line in the thread already says it. */}
              {/* Expand (designer 2026-11-27): in the chat's own header, like the dock's; it closes the detail and brings the
                  chat back to the centre. */}
              {detail && (
                <Hint label="Expand">
                  <Button variant="ghost" size="icon-sm" aria-label="Expand chat" onClick={closeAgentDetail}>
                    <Maximize2Icon />
                  </Button>
                </Hint>
              )}
              {(s.job || past) && (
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
              )}
            </header>
            {past ? (
              <PastThread key={run.viewing} run={run} column={COLUMN} />
            ) : (
              <ThreadView
                run={run}
                column={detail ? DOCK_COLUMN : COLUMN}
                footerClassName={detail ? "pb-2" : "pb-3"}
                footer={
                  <ChatComposer
                    busy={false}
                    text={draft}
                    onTextChange={setDraft}
                    onSend={(t) => run.handleText(t)}
                    // Stop lives on the composer, as in Grok (designer 2026-12-02); the unlock has none (one purchase).
                    stoppable={running(s) && s.work !== "unlock"}
                    onStop={run.stop}
                    // The / and @ hint only where it fits on one line: not beside the detail panel.
                    // While the agent asks or waits at a send, the composer takes any other answer (Grok, 2026-12-02).
                    placeholder={
                      s.ask || waitingOk(s)
                        ? "Or tell me what you want…"
                        : s.leads?.awaiting
                          ? "Type your answer"
                          : detail
                            ? "Ask or change anything"
                            : "Ask or change anything · / for commands, @ to mention"
                    }
                    textareaRef={composerRef}
                    inline
                    surfaceClassName={FLOAT_COMPOSER}
                    menus={AGENT_MENUS}
                  />
                }
              />
            )}
          </section>
          {detail === "work" ? <WorkPanel run={run} /> : detail && <DetailPanel card={detail} run={run} />}
        </>
      )}
    </div>
  );
}
