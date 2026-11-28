"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { XIcon } from "lucide-react";
import { AgentDock } from "@/app/(app)/agent/_components/agent-dock";
import { AgentRunProvider } from "@/app/(app)/agent/_components/agent-run-provider";
import {
  AppSidebar,
  type AppSidebarUser,
} from "@/components/layout/app-sidebar";
import { NotificationsMenu } from "@/components/layout/notifications-menu";
import { SearchCommand } from "@/components/layout/search-command";
import { TopbarCredits } from "@/components/layout/sidebar-credits";
import { Hint } from "@/components/saella/hint";
import { SaellaMini } from "@/components/saella/saella-mini";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TopbarCrumbs, TopbarCrumbsProvider } from "@/components/layout/topbar-crumbs";
import { askAgentInDock, closeAgentDock, openAgentDock, useAgentDock } from "@/lib/mock/agent-status";

// Frame for every product screen (Studio Admin's dashboard layout, inset variant): the sidebar sits on the page
// background and the content is a bordered, rounded panel beside it; no shadow (DESIGN.md: no drop shadows on
// surfaces). Collapsible sidebar (icon rail), top bar, page content, and the agent.
// One agent chat: the /agent agent, minimised into a dock on the right of every other page (AgentDock; decisions.md).
// The top bar's "Ask the agent" toggles it, Ctrl K's "Ask the agent" opens it, and other screens open it through
// openAgent({ prompt }) (agent-chat-provider.tsx), which fills its composer without sending. The old floating chat
// (AgentFloat / AgentPanel) and the guided start that talked through it are no longer mounted.
export function AppShell({
  user,
  defaultAgentOpen = false,
  children,
}: {
  user: AppSidebarUser;
  defaultAgentOpen?: boolean;
  children: React.ReactNode;
}) {
  // The sidebar is always the icon rail; hovering it opens the full sidebar over the page (designer 2026-11-28, no
  // open/close button any more): a short delay so passing the pointer across doesn't flash it, a short grace on leave.
  // It floats (data-peek, globals.css) instead of pushing the page. Ctrl+B opens and closes it the same way.
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<number | undefined>(undefined);
  const hoverPeek = (on: boolean) => {
    window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => setPeek(on), on ? 150 : 250);
  };
  // The Agent page is the agent itself (PRD-03 AC-AG-C): no dock or "Ask the agent" over it.
  const onAgentPage = usePathname() === "/agent";
  const dock = useAgentDock();
  const dockShown = dock.open && !onAgentPage;
  const launcherRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  // × on the page beside the dock (designer 2026-11-28): the page was opened from the agent, so closing it goes back to
  // the agent, centred on /agent (the dock's Expand does the same).
  const backToAgent = () => {
    closeAgentDock();
    router.push("/agent");
  };

  useEffect(() => {
    if (defaultAgentOpen) openAgentDock();
  }, [defaultAgentOpen]);
  // openAgent() from any screen (the Overview checklist's "Show me", …) opens the dock, its prompt in the composer.
  // Same event the old chat engine listened for; that engine is no longer mounted.
  useEffect(() => {
    const onOpen = (e: Event) => askAgentInDock((e as CustomEvent<{ prompt?: string }>).detail?.prompt);
    window.addEventListener(OPEN_AGENT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_AGENT_EVENT, onOpen);
  }, []);
  // Closing the dock puts focus back on "Ask the agent" when it was inside the dock, so keyboard users don't land on
  // <body>.
  const wasShown = useRef(false);
  useEffect(() => {
    const closed = wasShown.current && !dockShown;
    wasShown.current = dockShown;
    if (closed && document.activeElement === document.body) launcherRef.current?.focus();
  }, [dockShown]);
  // Ctrl K "Ask the agent": the dock, or on /agent the page's own composer.
  const askAgent = () => {
    if (onAgentPage) document.querySelector<HTMLTextAreaElement>("#page-content textarea")?.focus();
    else openAgentDock();
  };

  return (
    // The /agent run lives here, so it keeps going across pages (the page and the dock both show it).
    <AgentRunProvider>
      <TopbarCrumbsProvider>
      {/* First thing Tab reaches: jumps past the sidebar and top bar to the page (WCAG 2.4.1). */}
      <a
        href="#page-content"
        className="sr-only rounded-md bg-background text-sm font-medium text-foreground shadow-float ring-2 ring-ring focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <SidebarProvider
        open={peek}
        onOpenChange={(v) => {
          window.clearTimeout(peekTimer.current);
          setPeek(v);
        }}
        data-peek={peek ? "" : undefined}
      >
        <AppSidebar
          variant="sidebar"
          collapsible="icon"
          user={user}
          onMouseEnter={() => hoverPeek(true)}
          onMouseLeave={() => hoverPeek(false)}
        />
        <SidebarInset className="h-svh min-w-0 overflow-hidden md:peer-data-[variant=inset]:h-[calc(100svh-1rem)] md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:shadow-none">
          <ResizablePanelGroup
            orientation="horizontal"
            className="min-h-0 flex-1"
          >
            <ResizablePanel
              id="content"
              minSize={480}
              className="flex min-w-0 flex-col"
            >
              {/* Centered content like Studio Admin: header contents and the page share a 1536px max width; the header bar and
                  its bottom line stay full width so the line meets the sidebar. */}
              <header className="flex h-12 shrink-0 border-b">
                <div className={cn("mx-auto flex w-full items-center gap-2 px-4 lg:px-6", !onAgentPage && "max-w-screen-2xl")}>
                  {/* Top bar: the way back on the left (back button + parent pages); the sidebar toggle lives in the sidebar;
                      Ctrl+K opens quick search. */}
                  <TopbarCrumbs />
                  {/* Apollo's top bar: one search across the app (Ctrl K). Agent actions sit on each page ("Execute
                      with AI" in the page header) and the Agent page opens from the sidebar. */}
                  <SearchCommand onAskAgent={askAgent} triggerClassName="max-w-md" />
                  {/* Apollo's right side: credits, the agent, notifications (designer 2026-11-27). "Ask the agent"
                      opens and closes the dock (pressed while it shows); it hides on /agent, which is the agent. */}
                  <div className="ml-auto flex items-center gap-2">
                    <TopbarCredits />
                    {!onAgentPage && (
                      <Button
                        ref={launcherRef}
                        variant="outline"
                        size="sm"
                        aria-pressed={dockShown}
                        onClick={() => (dockShown ? closeAgentDock() : openAgentDock())}
                        className="aria-pressed:bg-muted"
                      >
                        <SaellaMini size={20} badge={false} aria-hidden className="size-5" />
                        Ask the agent
                      </Button>
                    )}
                    <NotificationsMenu />
                  </div>
                </div>
              </header>
              <div className="flex min-h-0 flex-1">
              <div className="relative flex min-h-0 min-w-0 flex-1">
              <div id="page-content" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto outline-none">
                {/* Full width up to 1536px (DESIGN.md). Beside the dock the page keeps room on the right for its ×. */}
                {/* /agent is an app surface, not a document: it fills the width on wide screens (designer 2026-11-28), its task
                    list against the sidebar and the chat taking the rest; other pages keep the 1536px column. */}
                <div className={cn("mx-auto flex w-full flex-col gap-4 p-4 md:gap-6 md:p-6", !onAgentPage && "max-w-screen-2xl", dockShown && "md:pr-14")}>
                  {children}
                </div>
              </div>
              {/* While the agent is docked, the page in the middle is a temporary view: × in its corner closes it and
                  brings the agent back to the centre. Stays put while the page scrolls. */}
              {dockShown && (
                <Hint label="Close page · back to the agent">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    // Clear of the page's scrollbar (right-6) and level with the page title's top (top-6, the page padding).
                    className="absolute top-6 right-6 z-10 rounded-full bg-card text-muted-foreground hover:text-foreground"
                    aria-label="Close page and go back to the agent"
                    onClick={backToAgent}
                  >
                    <XIcon />
                  </Button>
                </Hint>
              )}
              </div>
              {dockShown && <AgentDock />}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </SidebarInset>
      </SidebarProvider>
      </TopbarCrumbsProvider>
    </AgentRunProvider>
  );
}

/** The event openAgent() dispatches (components/features/agent-chat/agent-chat-provider.tsx). */
const OPEN_AGENT_EVENT = "saella:open-agent";
