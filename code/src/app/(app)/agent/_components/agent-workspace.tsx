"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PanelLeftOpenIcon, SquarePenIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { closeAgentDetail } from "@/lib/mock/agent-status";
import { readSetupProgress, setupActions } from "@/lib/mock/setup-progress";
import { useAgentRun } from "./agent-run-provider";
import { composerHint, running } from "./run-model";
import { ChatSwitcher } from "./chat-switcher";
import { GUIDE_CHAT } from "./guide";
import { GuideThread } from "./guide-thread";
import { PastThread } from "./history-menu";
import { pastChat } from "./past-chats";
import { StartView } from "./start-view";
import { TaskList } from "./task-list";
import { AGENT_MENUS } from "./prompt-menus";
import { COLUMN, FLOAT_COMPOSER, ThreadView, useComposeInChat } from "./thread-view";

// /agent: the agent runs a whole task from one prompt, for any Saella feature (agent-first, approach 1; decisions.md). The chat is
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
  // A task handed in from another page (`?ask=`: Posts' "New post with agent", the dock's page task): its words wait in
  // the start composer, not sent. Kept here once read, then the URL is cleaned so a reload or New task starts empty.
  const router = useRouter();
  const params = useSearchParams();
  const ask = params.get("ask");
  const [handed, setHanded] = useState({ text: ask ?? "", n: 0 });
  const [seen, setSeen] = useState(ask);
  if (ask && ask !== seen) {
    setSeen(ask);
    setHanded((h) => ({ text: ask, n: h.n + 1 }));
  }
  useEffect(() => {
    if (ask) router.replace("/agent", { scroll: false });
  }, [ask, router]);
  // First landing after onboarding (`?start=1`, welcome screen's "Open my workspace"): Getting started is offered once
  // per workspace and opens here (AC-AG-HOME-06); the URL is cleaned so a reload doesn't ask again.
  const start = params.get("start");
  useEffect(() => {
    if (!start) return;
    // Preview helper: ?start=fresh wipes the mock setup (progress, guide chat, saved Company details) and reloads as a
    // brand-new workspace, so the designer can replay Getting started from step 1 without the console.
    if (start === "fresh") {
      try {
        sessionStorage.removeItem("saella.setupProgress");
        sessionStorage.removeItem("saella.companyProfile");
      } catch {
        // No storage: the reload below still starts the guide if it was never offered.
      }
      // Getting started starts in /setup now (company, market, campaign), which hands over to this chat.
      window.location.replace("/setup");
      return;
    }
    setupActions.offer();
    if (readSetupProgress().guide !== "unseen") run.view(GUIDE_CHAT);
    router.replace("/agent", { scroll: false });
    // Once per `start` in the URL; run.view is a new function each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);
  const startRun = (t: string) => {
    setHanded((h) => ({ text: "", n: h.n }));
    run.start(t);
  };
  // "Edit" on a message of the user's puts its words back here to change and send again.
  useComposeInChat((text) => {
    setDraft(text);
    composerRef.current?.focus();
  });
  // A past chat picked in the task list: read-only in place of the live run, which goes on (PastChatBar leads back).
  const past = run.viewing ? pastChat(run.viewing) : undefined;
  // The Getting started chat (guide.ts), open in place of the live run the same way.
  const guide = run.viewing === GUIDE_CHAT;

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
      {s.mode === "start" && !past && !guide ? (
        <div className="relative flex min-w-0 flex-1 flex-col">
          {showTasks && <div className="absolute top-2 left-2 z-10">{showTasks}</div>}
          <StartView key={handed.n} initialText={handed.text} onStart={startRun} />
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
              {(s.job || past || guide) && (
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
            ) : guide ? (
              <GuideThread run={run} column={COLUMN} />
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
                    placeholder={composerHint(s)}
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
