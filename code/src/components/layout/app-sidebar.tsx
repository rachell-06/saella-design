"use client";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BellIcon,
  Building2Icon,
  ChartLineIcon,
  ChevronsUpDownIcon,
  ClapperboardIcon,
  CreditCardIcon,
  GlobeIcon,
  InboxIcon,
  LanguagesIcon,
  LockOpenIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  SendIcon,
  UploadIcon,
  UserIcon,
  UsersIcon,
  LayoutTemplateIcon,
  LineChartIcon,
  LogOutIcon,
  MailIcon,
  MonitorIcon,
  MoonIcon,
  SettingsIcon,
  Share2Icon,
  AtSignIcon,
  SunIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { SaellaAvatar } from "@/components/saella/saella-avatar";
import { Spinner } from "@/components/ui/spinner";
import { waitingCounts } from "@/lib/mock/social";
import { useSocial } from "@/lib/mock/social-store";
import { openAgentDock, useAgentDock, useLiveAgents } from "@/lib/mock/agent-status";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";

// Same entries as the live app's DashboardSidebar (Repo), grouped under labels like Studio Admin's nav. Overview has
// no label: it is the home of the app.
/** `match`: other route prefixes that also highlight this entry (CRM covers /companies and /contacts). */
/** `matchRe`: a route shape that also highlights it (a batch report sits under its template). */
/** `keywords`: other words people search for in the command palette (Ctrl K): old names, tab names, sub-pages. */
type NavItem = {
  href: string;
  label: string;
  icon: typeof MailIcon | typeof AgentIcon;
  match?: string[];
  matchRe?: RegExp;
  exact?: boolean;
  keywords?: string[];
};
/** Social isn't live yet (boss, 2026-11-26): set false to hide the Social group from the menu and search (Ctrl K). The
 *  screens stay reachable by URL. Not merged into Campaigns. */
export const SOCIAL_IN_MENU = true;

/** The product area for companies and contacts (was "Leads"; boss, 2026-11-26). Routes stay /companies, /contacts. */
export const CRM_LABEL = "Leads";

const groups: { label?: string; items: NavItem[] }[] = [
  // Grouped by product area: email outreach (campaigns, templates and the CRM they go to) and social posting. The
  // agent has its own page above Overview; the launcher opens it in place elsewhere.
  {
    label: "Email outreach",
    items: [
      // Overview sits with email (designer 2026-12-09): its numbers are the email outreach's.
      { href: "/overview", label: "Overview", icon: LineChartIcon, keywords: ["Home", "Dashboard"] },
      // Campaigns always first (boss, 2026-11-26), then Templates, then CRM. Companies and Contacts are one "CRM"
      // entry with tabs (leads-tabs.tsx); "Leads" stays a search word for the old name.
      { href: "/campaigns", label: "Campaigns", icon: MailIcon, keywords: ["Email campaigns"] },
      {
        href: "/templates",
        label: "Templates",
        icon: LayoutTemplateIcon,
        matchRe: /^\/batches\/(?!new(?:\/|$))[^/]+\/report/,
        keywords: ["Emails", "Batches", "Reports", "Automation", "Follow-up"],
      },
      {
        href: "/companies",
        label: CRM_LABEL,
        icon: Building2Icon,
        match: ["/contacts"],
        keywords: ["Leads", "Companies", "Contacts"],
      },
    ],
  },
  {
    label: "Social Media",
    items: [
      // Insights first (designer 2026-12-09). Insights: per-page numbers (PRD-12 AC-SOC-M-03/04/05); where they live is still open with the PO (decisions.md).
      { href: "/social/insights", label: "Insights", icon: ChartLineIcon, keywords: ["Analytics", "Followers", "Reach", "Engagement", "Reply time", "Stats"] },
      // Social posting (live app origin/development: nav.social → /dashboard/social). Posts (not "Campaigns", so it
      // doesn't read like the email campaigns above) · Inbox · Accounts (designer 2026-12-04).
      { href: "/social", label: "Posts", icon: Share2Icon, exact: true, match: ["/social/new", "/social/campaigns"], keywords: ["Social", "New post", "Collections"] },
      { href: "/social/inbox", label: "Inbox", icon: InboxIcon, keywords: ["Comments", "Messages", "Replies"] },
      { href: "/social/accounts", label: "Accounts", icon: AtSignIcon, keywords: ["Social accounts", "Connections", "Posting slots"] },
    ],
  },
  {
    // AI clips for social posts (designer 2026-12-14): its own group, more kinds of content may join it later.
    label: "Create",
    items: [{ href: "/create/videos", label: "Videos", icon: ClapperboardIcon, keywords: ["Video", "AI video", "Clips", "Reels", "TikTok"] }],
  },
];
export const navGroups = SOCIAL_IN_MENU ? groups : groups.filter((g) => g.label !== "Social Media");
// The agent's own page: one prompt runs the whole outreach job (decisions.md). It sits above the nav as its own
// button (Rox "New Command", Unify "New chat"), not as one more row; the floating launcher still opens the agent in
// place on every other screen (PRD-03 AC-AG-C: panel + full tab).
// The agent's icon in lists (Ctrl K, help) is her avatar at 20px, over the 16px icons so her face reads (designer
// 2026-12-10: the new face everywhere). The sidebar's own Agent item draws it too (AgentButton below).
function AgentIcon() {
  return <SaellaAvatar variant="nav" size={20} className="-mx-0.5" />;
}
const AGENT_ITEM: NavItem = { href: "/agent", label: "Agent", icon: AgentIcon, keywords: ["Ask the agent", "AI", "Tasks"] };
// Settings lives in the account menu, not the nav; search (Ctrl K) still lists it.
const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: SettingsIcon,
};
export const navItems = [AGENT_ITEM, ...navGroups.flatMap((g) => g.items), SETTINGS_ITEM];

/** Tabs and sub-pages the command palette (Ctrl K) opens directly: "billing" goes to Billing, "contacts" to
 *  Self-upload, not to their parent page. `parent` is shown next to the label. */
export const subPages: (NavItem & { parent: string })[] = [
  { href: "/companies", label: "Find companies", parent: CRM_LABEL, icon: SearchIcon, keywords: ["Search companies", "Leads"] },
  { href: "/companies/unlocked", label: "Unlocked", parent: CRM_LABEL, icon: LockOpenIcon, keywords: ["Unlocked companies", "Leads"] },
  { href: "/contacts", label: "Self-upload", parent: CRM_LABEL, icon: UploadIcon, keywords: ["Contacts", "Import", "Upload", "Leads"] },
  { href: "/settings/profile", label: "Profile & preferences", parent: "Settings", icon: UserIcon, keywords: ["Account", "Password", "Photo"] },
  { href: "/settings/profile#notifications", label: "Notifications", parent: "Settings", icon: BellIcon, keywords: ["Emails", "Alerts"] },
  { href: "/settings/profile#language", label: "Language", parent: "Settings", icon: LanguagesIcon },
  { href: "/settings/workspace", label: "Company", parent: "Settings", icon: Building2Icon, keywords: ["Workspace", "Logo"] },
  { href: "/settings/domain", label: "Domain", parent: "Settings", icon: GlobeIcon, keywords: ["DNS", "DKIM", "Verify"] },
  { href: "/settings/sending", label: "Sending", parent: "Settings", icon: SendIcon, keywords: ["Senders", "Sending health"] },
  { href: "/settings/organization", label: "Members", parent: "Settings", icon: UsersIcon, keywords: ["Team", "Invite", "Users"] },
  { href: "/settings/billing", label: "Billing", parent: "Settings", icon: CreditCardIcon, keywords: ["Credits", "Plan", "Top up", "Invoices"] },
];

export type AppSidebarUser = {
  name: string;
  email: string;
  /** Photo URL; the initials show while it loads or if it fails. */
  avatar?: string;
};

function RouteNavGroups() {
  const current = usePathname();
  return (
    <>
      <AgentButton current={current} />
      <NavGroups current={current} />
    </>
  );
}

/**
 * The way into the agent, set apart from the nav: Saella's face (saella-avatar.tsx), no outline at rest. No orange
 * fill, so it doesn't compete with the selected nav row. While an agent is live, a badge on its right: an orange count
 * when something needs you, else a spinner. Collapsed to icons, the tooltip says it.
 */
/**
 * With an /agent run going and the user on another page, the Agent button and its live row open the run docked beside
 * the page (Apollo's AI Assistant) instead of leaving it; once the dock is open, they go to /agent (like Expand).
 */
function useOpenRunDock(current: string) {
  const dock = useAgentDock();
  return (e: React.MouseEvent) => {
    if (!dock.available || dock.open || current === "/agent") return;
    e.preventDefault();
    openAgentDock();
  };
}

function AgentButton({ current }: { current: string }) {
  const live = useLiveAgents();
  const openDock = useOpenRunDock(current);
  // One quiet status on the Agent row instead of a list of chats (designer 2026-12-04: the list repeated the Agent
  // page's Recents and pushed the menu down): an orange count when something needs you, a spinner while working.
  const needs = live.filter((a) => a.state === "needs-you").length;
  const running = live.filter((a) => a.state === "working").length;
  const status = [needs ? `${needs} need${needs === 1 ? "s" : ""} you` : null, running ? `${running} running` : null].filter(Boolean).join(" · ");
  const isCurrent = current === AGENT_ITEM.href;
  return (
    <SidebarGroup className="pt-0">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            asChild
            isActive={isCurrent}
            tooltip={status ? `Agent · ${status}` : AGENT_ITEM.label}
            // Her portrait in the old item's look (designer 2026-12-10: no outline, keep the old motion): 22px, centred on
            // the nav icons' column with "Agent" lined up with the other labels (designer 2026-12-10: it sat 12px off);
            // no border, peach tint on hover and on /agent; the
            // landing page CTA's effects: the streak (btn-shine, primary tint so it shows on white) once on open and
            // on each hover / focus, and the label that rolls up on hover (LP ui/Button.tsx). Plus her head tilt.
            className="group/agent saella-nav-item btn-shine btn-shine-primary h-10 gap-[5px] bg-transparent pl-[5px] font-medium text-foreground group-data-[collapsible=icon]:mt-1 group-data-[collapsible=icon]:overflow-visible group-data-[collapsible=icon]:p-[5px]! group-data-[collapsible=icon]:after:hidden hover:bg-primary-subtle hover:text-foreground data-active:bg-primary-subtle data-active:text-foreground data-active:hover:bg-primary-subtle data-active:hover:text-foreground"
          >
            <Link href={AGENT_ITEM.href} onClick={openDock} aria-current={isCurrent ? "page" : undefined}>
              {/* Her portrait: no arm; on hover she tilts her head and the tuft wiggles (globals.css .saella-nav-item). */}
              <SaellaAvatar variant="nav" size={22} />
              <span className="relative flex flex-col justify-center overflow-hidden py-1">
                <span className="transition-[translate,opacity] duration-200 ease-out group-hover/agent:-translate-y-full group-hover/agent:opacity-0 group-focus-visible/agent:-translate-y-full group-focus-visible/agent:opacity-0 motion-reduce:transition-none motion-reduce:translate-y-0! motion-reduce:opacity-100!">
                  {AGENT_ITEM.label}
                </span>
                <span
                  aria-hidden
                  className="absolute inset-0 flex items-center translate-y-full opacity-0 transition-[translate,opacity] duration-200 ease-out group-hover/agent:translate-y-0 group-hover/agent:opacity-100 group-focus-visible/agent:translate-y-0 group-focus-visible/agent:opacity-100 motion-reduce:hidden"
                >
                  {AGENT_ITEM.label}
                </span>
              </span>
            </Link>
          </SidebarMenuButton>
          {/* Centred on the 40px row (the badge's own top-1.5 is for 32px rows). */}
          {(needs > 0 || running > 0) && (
            <SidebarMenuBadge className="pointer-events-auto top-1/2! right-2 -translate-y-1/2">
              <Hint label={status}>
                <span tabIndex={0} className="flex items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {needs > 0 ? (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums">
                      {needs}
                    </span>
                  ) : (
                    <Spinner className="size-3.5 text-muted-foreground" />
                  )}
                  <span className="sr-only">{status}</span>
                </span>
              </Hint>
            </SidebarMenuBadge>
          )}
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarGroup>
  );
}

function NavGroups({ current }: { current: string }) {
  return navGroups.map((group) => (
    <SidebarGroup key={group.label ?? "home"} className="py-0">
      {group.label && (
        <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
      )}
      <SidebarGroupContent>
        <SidebarMenu>
          <NavItems items={group.items} current={current} />
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

function NavItems({ items, current }: { items: NavItem[]; current: string }) {
  // Social Inbox shows its unanswered count (designer 2026-12-04: moved here from the Posts week line, so it's seen on
  // every page, next to where it's answered).
  const { inbox } = useSocial();
  const counts: Record<string, number> = { "/social/inbox": waitingCounts(inbox).total };
  return items.map((item) => (
    <SidebarMenuItem key={item.href}>
      <SidebarMenuButton
        asChild
        isActive={
          current === item.href ||
          (!item.exact && current.startsWith(`${item.href}/`)) ||
          (item.match ?? []).some((h) => current === h || current.startsWith(`${h}/`)) ||
          Boolean(item.matchRe?.test(current))
        }
        tooltip={item.label}
      >
        <Link href={item.href}>
          <item.icon />
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {counts[item.href] > 0 && (
        <SidebarMenuBadge className="text-muted-foreground tabular-nums" aria-label={`${counts[item.href]} unanswered`}>
          {counts[item.href] > 99 ? "99+" : counts[item.href]}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  ));
}

/** The quick search (Ctrl K, search-command.tsx) listens for this; the sidebar's search icon sends it. Lives here
 *  because search-command already imports this file. */
export const OPEN_SEARCH_EVENT = "saella:open-search";
export function openSearch() {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

export function AppSidebar({
  user,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: AppSidebarUser;
}) {
  const { setOpen } = useSidebar();
  // Open and Close swap places: the focus goes from the one that hides to the one that shows.
  const swap = (open: boolean) => {
    setOpen(open);
    window.setTimeout(() =>
      document.querySelector<HTMLElement>(`[data-sidebar] button[aria-label="${open ? "Close" : "Open"} sidebar"]`)?.focus()
    );
  };
  return (
    <Sidebar {...props}>
      {/* Header (designer 2026-12-02: back to the open/close button, sidebar open by default). Expanded: the logo home
          and Close sidebar. Collapsed to the rail: the Saella mark; hovering or focusing it swaps in the open icon, and a
          click opens the sidebar. Ctrl+B toggles too. No Search here: it is the top bar's (Ctrl K). */}
      <SidebarHeader>
        <SidebarMenu className="flex-row items-center gap-1 group-data-[collapsible=icon]:hidden">
          <SidebarMenuItem className="min-w-0 flex-1">
            {/* The logo is a link home, not a menu row: no hover fill (designer 2026-11-27). */}
            <SidebarMenuButton size="lg" className="hover:bg-transparent active:bg-transparent" asChild>
              {/* Home is the agent (conversation first, boss 2026-11-26); Overview stays in the menu. */}
              <Link href="/agent">
                <Image src="/brand/saella-mark.png" alt="" width={32} height={16} className="w-8" />
                <span className="font-heading text-base font-semibold tracking-title text-foreground">Saella</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <Hint label="Close sidebar">
            <Button variant="ghost" size="icon-sm" aria-label="Close sidebar" onClick={() => swap(false)} className="text-muted-foreground">
              <PanelLeftCloseIcon />
            </Button>
          </Hint>
        </SidebarMenu>
        <SidebarMenu className="hidden group-data-[collapsible=icon]:flex">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Open sidebar"
              aria-label="Open sidebar"
              onClick={() => swap(true)}
              className="group/logo justify-center"
            >
              <Image
                src="/brand/saella-mark.png"
                alt=""
                width={32}
                height={16}
                className="w-8 group-hover/logo:hidden group-focus-visible/logo:hidden"
              />
              <PanelLeftOpenIcon aria-hidden className="hidden text-muted-foreground group-hover/logo:block group-focus-visible/logo:block" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* "Agent" opens the agent's page; "Ask the agent" in place stays on the floating launcher and search (Ctrl K). */}
      <SidebarContent>
        {/* The route is only known at request time on dynamic routes (cacheComponents), so the part that reads it
            suspends on its own; the fallback is the same list without a highlight. */}
        <nav aria-label="Main" className="flex flex-col">
          <Suspense
            fallback={
              <>
                <AgentButton current="" />
                <NavGroups current="" />
              </>
            }
          >
            <RouteNavGroups />
          </Suspense>
        </nav>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <AccountMenu user={user} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Account menu: Settings, the theme switch (Light / Dark / System, default light), Log out.
function AccountMenu({ user }: { user: AppSidebarUser }) {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg">
          <Avatar>
            {user.avatar && <AvatarImage src={user.avatar} alt="" />}
            <AvatarFallback>{initials(user.name)}</AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
            <span className="truncate font-medium text-foreground">
              {user.name}
            </span>
            <span
              className="truncate text-xs text-muted-foreground"
              title={user.email}
            >
              {user.email}
            </span>
          </span>
          <ChevronsUpDownIcon className="text-subtle-foreground" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
      >
        {/* The email shows once, on the trigger above. */}
        <DropdownMenuGroup>
          {/* One entry: Profile is the first Settings tab. */}
          <DropdownMenuItem asChild>
            <Link href="/settings/profile">
              <SettingsIcon />
              Settings
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Theme
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">
            <SunIcon />
            Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <MoonIcon />
            Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <MonitorIcon />
            System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {/* Mock: goes to sign-in; signing in again overwrites the preview session. */}
          <DropdownMenuItem asChild>
            <Link href="/login">
              <LogOutIcon />
              Log out
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
