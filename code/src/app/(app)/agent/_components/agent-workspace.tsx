"use client";

import { useRef, useState } from "react";
import { PanelLeftOpenIcon, SquarePenIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { closeAgentDetail } from "@/lib/mock/agent-status";
import { useAgentRun } from "./agent-run-provider";
import { PLAN_HINT, running, waitingOk } from "./run-model";
import { ChatSwitcher } from "./chat-switcher";
import { PastThread } from "./history-menu";
import { pastChat } from "./past-chats";
import { StartView } from "./start-view";
import { TaskList } from "./task-list";
import { AGENT_MENUS } from "./prompt-menus";
import { COLUMN, FLOAT_COMPOSER, ThreadView, useComposeInChat } from "./thread-view";

// /agent: the agent runs the whole outreach job from one prompt (agent-first, approach 1; decisions.md). The chat is
// the page (boss feedback 2026-11-26): the task list on the left, grouped by campaign, and one readable thread in the
// middle (Claude, Unify) with the one composer docked under it. What the agent makes comes in as part of its message;
// "Open … →" and the work line show it in full in the result modal over the whole app (result-modal.tsx, boss
// 2026-12-02; was a panel on the right that narrowed the chat); the chat stays as it is underneath (PATTERNS 9.19).
// The run lives in the app shell (AgentRunProvider), so leaving this page doesn't stop it. The composer floats over
// the thread's bottom (Gemini; ThreadView `footer`); a question's options are rows in the thread (Grok, 2026-12-02).
export function AgentWorkspace() {
  const run = useAgentRun();
  const { s } = run;
  // Closed when the user comes in (designer 2026-12-01; was open): the start page gets the room, "Show tasks" at its
  // top left opens the list.
  const [tasksOpen, setTasksOpen] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  // "Edit" on a message of the user's puts its words back here to change and send again.
  useComposeInChat((text) => {
    setDraft(text);
    composerRef.current?.focus();
  });
  // A past chat picked in the task list: read-only in place of the live run, which goes on (PastChatBar leads back).
  const past = run.viewing ? pastChat(run.viewing) : undefined;

  const showTasks = !tasksOpen && (
    <Hint label="Show tasks">
      <Button variant="ghost" size="icon-sm" aria-label="Show tasks" onClick={() => setTasksOpen(true)}>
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
        inert={!tasksOpen}
        className="h-full shrink-0 overflow-hidden transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: tasksOpen ? "16rem" : 0, transitionTimingFunction: "cubic-bezier(0.16,1,0.3,1)" }}
      >
        <TaskList
          s={s}
          viewing={run.viewing}
          onView={run.view}
          onCurrent={run.back}
          open={tasksOpen}
          onNew={() => {
            closeAgentDetail();
            run.newTask();
          }}
          onCollapse={() => setTasksOpen(false)}
        />
      </div>
      {s.mode === "start" && !past ? (
        <div className="relative flex min-w-0 flex-1 flex-col">
          {showTasks && <div className="absolute top-2 left-2 z-10">{showTasks}</div>}
          <StartView onStart={run.start} />
        </div>
      ) : (
        <>
          <section
            aria-label="Conversation"
            // White ground, as Grok's (designer 2026-12-02; was a faint grey from 2026-11-27): the composer stands apart
            // by its border and shadow, tables by their frame.
            className="flex min-w-0 flex-1 flex-col bg-background"
          >
            {/* Same header as the dock (designer 2026-11-27): the agent's face, the task, then History (the task list) and
                New task. Expand and Close only exist in the dock; this is already the full view. */}
            {/* Grok's header (designer 2026-12-02): no rule under it; the chat's title floats centred as a pill (it opens
                every chat, ChatSwitcher); the task list at the left, New task at the right. */}
            <header className="grid h-12 shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 px-2">
              <div className="flex items-center">{showTasks}</div>
              <h1 className="flex min-w-0 justify-center">
                <ChatSwitcher
                  run={run}
                  fallback="New task"
                  onAllChats={() => setTasksOpen(true)}
                  className="h-8 max-w-[min(28rem,60vw)] rounded-full border bg-background px-3 font-normal shadow-xs hover:bg-muted"
                />
              </h1>
              <div className="flex items-center justify-end">
              {/* No Working / Stopped badge here (designer 2026-12-02): the work line in the thread already says it. */}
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
              </div>
            </header>
            {past ? (
              <PastThread key={run.viewing} run={run} column={COLUMN} />
            ) : (
              <ThreadView
                run={run}
                column={COLUMN}
                footerClassName="pb-3"
                footer={
                  <ChatComposer
                    busy={false}
                    text={draft}
                    onTextChange={setDraft}
                    onSend={(t) => run.handleText(t)}
                    // Stop lives on the composer, as in Grok (designer 2026-12-02); the unlock has none (one purchase).
                    stoppable={running(s)}
                    onStop={run.stop}
                    // While the agent asks or waits at a send, the composer takes any other answer (Grok, 2026-12-02).
                    placeholder={
                      s.step === "plan" && !s.work
                        ? PLAN_HINT
                        : s.ask || waitingOk(s)
                        ? "Or tell me what you want…"
                        : s.leads?.awaiting
                          ? "Type your answer"
                          : "Ask anything"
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
        </>
      )}
    </div>
  );
}
