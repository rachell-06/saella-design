"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GuideHint } from "@/components/saella/guide-hint";
import { usePathname, useRouter } from "next/navigation";
import { XIcon } from "lucide-react";
import { AgentDock } from "@/app/(app)/agent/_components/agent-dock";
import { AgentRunProvider } from "@/app/(app)/agent/_components/agent-run-provider";
import { AgentResultModal } from "@/app/(app)/agent/_components/result-modal";
import { FloatingLauncher } from "@/components/layout/floating-launcher";
import {
  AppSidebar,
  type AppSidebarUser,
} from "@/components/layout/app-sidebar";
import { HelpMenu } from "@/components/layout/help-menu";
import { NotificationsMenu } from "@/components/layout/notifications-menu";
import { TopbarAgentButton } from "@/components/layout/topbar-agent-button";
import { SearchCommand } from "@/components/layout/search-command";
import { TopbarCredits } from "@/components/layout/sidebar-credits";
import { Hint } from "@/components/saella/hint";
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
  // Sidebar open by default; its Close button (or Ctrl+B) folds it to the icon rail (designer 2026-12-02, back to the
  // old version; the hover-to-open rail of 2026-11-28 is gone). The user's last choice (shadcn's sidebar_state cookie)
  // wins once on the client; the server and the first client render use the default, so hydration matches.
  const [sidebarChoice, setSidebarChoice] = useState<boolean | null>(null);
  const savedOpen = useSyncExternalStore(noSubscribe, readSidebarCookie, () => true);
  const sidebarOpen = sidebarChoice ?? savedOpen;
  // The Agent page is the agent itself (PRD-03 AC-AG-C): no dock or "Ask the agent" over it.
  const pathname = usePathname();
  const onAgentPage = pathname === "/agent";
  const dock = useAgentDock();
  const dockShown = dock.open && !onAgentPage;
  // Expand on the dock (designer 2026-11-30): the agent widens over this page's area instead of moving to /agent; the
  // URL and the page stay. Tied to the page it was expanded on, so going to another page or closing the dock ends it.
  const [expandedOn, setExpandedOn] = useState<string | null>(null);
  const dockExpanded = dockShown && expandedOn === pathname;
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
      <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarChoice}>
        <AppSidebar variant="sidebar" collapsible="icon" user={user} />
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
                {/* Draft (decisions.md "Chưa chốt"): three columns, the search and "Ask the agent" in the true centre
                    (Mailchimp, HubSpot), account items on the right. The side columns are equal, so the group stays
                    centred whatever the agent button says. */}
                <div
                  className={cn(
                    "mx-auto flex w-full items-center gap-2 px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:px-6",
                    !onAgentPage && "max-w-screen-2xl",
                  )}
                >
                  <div aria-hidden className="hidden lg:block" />
                  <div className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none">
                  {/* Apollo's top bar: one search across the app (Ctrl K). Agent actions sit on each page ("Execute
                      with AI" in the page header) and the Agent page opens from the sidebar. ~480px at 1440, 520 at most. */}
                  <SearchCommand
                    onAskAgent={askAgent}
                    triggerClassName="max-w-md lg:w-[clamp(18rem,calc(40vw-6.25rem),32.5rem)] lg:max-w-none"
                  />
                  {/* "Ask the agent" right after the search (designer 2026-11-30): the two ways to start something sit
                      together. It opens and closes the dock (pressed while it shows) and carries the agent's status:
                      working, or a count of tasks waiting for the user (topbar-agent-button.tsx). Hidden on /agent,
                      which is the agent. */}
                  {!onAgentPage && (
                    <TopbarAgentButton
                      ref={launcherRef}
                      dockShown={dockShown}
                      onOpenDock={() => {
                        setExpandedOn(null);
                        openAgentDock();
                      }}
                      onCloseDock={() => {
                        setExpandedOn(null);
                        closeAgentDock();
                      }}
                    />
                  )}
                  </div>
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {/* Right side: credits, help, notifications. */}
                    <div className="ml-auto flex shrink-0 items-center gap-2">
                      <TopbarCredits />
                      <div className="flex items-center gap-1">
                        <HelpMenu />
                        <NotificationsMenu />
                      </div>
                    </div>
                  </div>
                </div>
              </header>
              <div className="flex min-h-0 flex-1">
              {/* Hidden, not unmounted, while the dock is expanded over it: the page keeps its scroll and state. */}
              <div className={cn("relative flex min-h-0 min-w-0 flex-1", dockExpanded && "hidden")}>
              <div id="page-content" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto outline-none">
                {/* Full width up to 1536px (DESIGN.md). Beside the dock the page keeps room on the right for its ×. */}
                {/* /agent is an app surface, not a document: it fills the width on wide screens (designer 2026-11-28), its task
                    list against the sidebar and the chat taking the rest; other pages keep the 1536px column. */}
                {/* Entrance (designer 2026-12-01: pages popped in all at once): keyed by the route so each page plays it once;
                    its blocks rise in one after another and table rows follow (globals.css, data-enter). Not on /agent,
                    which has its own motion (the intro flight measures where the character lands). */}
                <div
                  key={pathname}
                  // /agent fades only: the intro flight measures where the character sits, so nothing moves under it.
                  data-enter={onAgentPage ? "fade" : ""}
                  className={cn("mx-auto flex w-full flex-col gap-4 p-4 md:gap-6 md:p-6 md:pt-4", !onAgentPage && "max-w-screen-2xl", dockShown && "md:pr-14")}
                >
                  {/* The way back (← previous page, or the parents) sits at the top of the page, above its title (designer
                      2026-11-30), not in the top bar: there it pushed the search around. */}
                  <TopbarCrumbs className="-mb-2 md:-mb-4" />
                  {children}
                  {/* Where to click next, after Get started opened this page (`?guide=`). */}
                  <Suspense fallback={null}>
                    <GuideHint />
                  </Suspense>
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
              {/* The floating "Ask the agent" bubble, bottom right (designer 2026-11-30, back again): same agent and dock
                  as the top bar's button. Hidden while the dock shows (it sits there) and on /agent, which is the agent. */}
              {!onAgentPage && !dockShown && (
                <FloatingLauncher
                  onOpen={() => {
                    setExpandedOn(null);
                    openAgentDock();
                  }}
                />
              )}
              {dockShown && <AgentDock expanded={dockExpanded} onExpandedChange={(v) => setExpandedOn(v ? pathname : null)} />}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </SidebarInset>
      </SidebarProvider>
      {/* What the agent made, opened in full over the whole app (from /agent or the dock). */}
      <AgentResultModal />
      </TopbarCrumbsProvider>
    </AgentRunProvider>
  );
}

const noSubscribe = () => () => {};
/** shadcn's SidebarProvider writes "sidebar_state=true|false" on every toggle (components/ui/sidebar.tsx). Open unless
 *  the user closed it. */
function readSidebarCookie() {
  return !/(?:^|;\s*)sidebar_state=false(?:;|$)/.test(document.cookie);
}

/** The event openAgent() dispatches (components/features/agent-chat/agent-chat-provider.tsx). */
const OPEN_AGENT_EVENT = "saella:open-agent";
