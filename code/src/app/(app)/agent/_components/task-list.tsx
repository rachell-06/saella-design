"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCommandState } from "cmdk";
import Link from "next/link";
import {
  ChevronDownIcon,
  ClockIcon,
  EllipsisVerticalIcon,
  FolderInputIcon,
  ListFilterIcon,
  type LucideIcon,
  MessageSquareDotIcon,
  PanelLeftCloseIcon,
  PencilIcon,
  PinIcon,
  ScrollTextIcon,
  SearchIcon,
  Share2Icon,
  SignpostIcon,
  SquarePenIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Hint } from "@/components/saella/hint";
import { TextHighlight } from "@/components/saella/text-highlight";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { AGENT_INSTRUCTIONS_HREF, PAST_TASKS, type PastTask, SCHEDULED_TASKS, TASK_TITLE } from "@/lib/mock/agent-run";
import { useSetupProgress } from "@/lib/mock/setup-progress";
import { cn } from "@/lib/utils";
import { GUIDE_CHAT, GUIDE_TITLE } from "./guide";
import { pastChat } from "./past-chats";
import { type RunState, busy, chatName, needsYou, threadKind } from "./run-model";
import { KIND_ICON } from "./tasks";
import type { AgentRun } from "./use-agent-run";

// The agent's chats, left of the thread, laid out like Gemini's sidebar (designer 2026-11-27):
// - top: "Agent", then Hide on the right; no divider under it;
// - nav rows with an icon: New task, Search, Scheduled (opens in place), Agent instructions;
// - "Recents", one list for every feature (designer 2026-12-04, Grok / Claude; the "Campaigns" folders are gone), with
//   a filter (all / needs your OK): this session's chats first, then the earlier ones, newest first, each with its kind's small icon
//   (email, social, inbox, leads, or a plain question).
// Rows are Gemini's soft pills (rounded-full, 36px); the open chat is a grey pill in semibold. A state shows only as a
// mark at the row's end (orange needs-you dot, grey spinner while working); its words sit in the hint. A chat row shows
// ⋮ on hover: Share, Pin, Rename, Mark as unread, Move to campaign, Delete.
// Presentation and motion after Beautiful UI's SidebarNav and SearchList (MIT): one hover pill glides between the rows
// (GlideMenu), folders and Scheduled open with a height ease, the whole column slides open and shut with its content
// fading in after it (agent-workspace.tsx), and Search grows the field out of its button into grouped results with
// the match marked, ↑↓ / Enter / Esc and an empty state.

const CHATS_SHOWN = 8;
/** Chats loaded at a time as the list scrolls to its end (ChatGPT / Claude: no "All chats", a spinner, then more). */
const CHATS_PAGE = 8;
/** The mock's wait for the next page (live: the request for the next page of chats). */
const PAGE_MS = 600;
/** Rows found before anything is typed: the open chat and the latest few. */
const RECENT_SHOWN = 5;
/** Beautiful UI's sidebar ease (SidebarNav SIDEBAR_MOTION / CHAT_SEARCH_MOTION). */
const EASE_OUT = "cubic-bezier(0.16,1,0.3,1)";
const GLIDE_EASE = "cubic-bezier(0.23,1,0.32,1)";

// Rows sit above the gliding pill (`relative`); the pill is their hover, so the ghost button's own hover is off.
const ROW =
  "relative h-9 w-full justify-start gap-3 rounded-full px-3 font-normal hover:bg-transparent aria-expanded:bg-transparent aria-expanded:hover:bg-transparent active:scale-[0.99] motion-reduce:active:scale-100";
/** Folders and Scheduled open with a height ease rather than a jump. */
const OPENS =
  "flex flex-col gap-0.5 overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down duration-200 ease-emphasized motion-reduce:animate-none";

/**
 * One soft pill behind the rows that glides to the row under the pointer or with keyboard focus (after Beautiful UI's
 * GlideMenu, MIT). Rows mark themselves with `data-row`. `follow`: track the row cmdk marks selected instead (search
 * results), so the arrow keys and the pointer move the same pill. Reduced motion: it jumps instead of gliding.
 */
function Glide({ follow = false, className, children }: { follow?: boolean; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const shownRef = useRef(false);
  const [box, setBox] = useState<{
    top: number;
    height: number;
    glide: boolean;
  } | null>(null);
  const [shown, setShown] = useState(false);
  const place = useCallback((row: Element | null | undefined) => {
    const wrap = ref.current;
    if (!wrap || !(row instanceof HTMLElement) || !wrap.contains(row)) return;
    const w = wrap.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    const glide = shownRef.current;
    setBox((b) => (b && b.top === r.top - w.top && b.height === r.height ? b : { top: r.top - w.top, height: r.height, glide: glide && !!b }));
    shownRef.current = true;
    setShown(true);
  }, []);
  const hide = useCallback(() => {
    shownRef.current = false;
    setShown(false);
  }, []);
  useEffect(() => {
    const wrap = ref.current;
    if (!follow || !wrap) return;
    const sync = () => {
      const row = wrap.querySelector("[data-selected=true]");
      if (row) place(row);
      else hide();
    };
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(wrap, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-selected"],
    });
    return () => watch.disconnect();
  }, [follow, place, hide]);
  const rowOf = (t: EventTarget | null) => (t instanceof Element ? t.closest("[data-row]") : null);
  return (
    <div
      ref={ref}
      onMouseOver={follow ? undefined : (e) => place(rowOf(e.target))}
      onMouseLeave={follow ? undefined : hide}
      onFocusCapture={follow ? undefined : (e) => e.target instanceof Element && e.target.matches(":focus-visible") && place(rowOf(e.target))}
      onBlurCapture={follow ? undefined : (e) => !ref.current?.contains(e.relatedTarget as Node | null) && hide()}
      className={cn("relative", className)}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 rounded-full bg-muted/70 transition-opacity duration-150",
          box?.glide && "transition-[translate,opacity] duration-200 motion-reduce:transition-opacity"
        )}
        style={{ top: 0, translate: `0 ${box?.top ?? 0}px`, height: box?.height ?? 0, opacity: box && shown ? 1 : 0, transitionTimingFunction: GLIDE_EASE }}
      />
      {children}
    </div>
  );
}

/** The mark at the right end of a row: what state it's in, without words. */
function Mark({ dot, working }: { dot?: boolean; working?: boolean }) {
  if (working)
    return <Spinner aria-hidden role={undefined} aria-label={undefined} className="size-3.5 shrink-0 text-muted-foreground motion-reduce:animate-none" />;
  if (dot) return <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-brand" />;
  return null;
}

const notHere = () => toast("Not in this preview.");

/** Gemini's chat menu, under ⋮ on a hovered chat row. */
function ChatMenu({ title }: { title: string }) {
  const items: [React.ComponentType, string][] = [
    [Share2Icon, "Share chat"],
    [PinIcon, "Pin"],
    [PencilIcon, "Rename"],
    [MessageSquareDotIcon, "Mark as unread"],
    [FolderInputIcon, "Move to campaign"],
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`More for ${title}`}
          className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-full text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-background/70 hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100"
        >
          <EllipsisVerticalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="right" className="w-56 rounded-xl p-1.5">
        {items.map(([Icon, label]) => (
          <DropdownMenuItem key={label} className="gap-3 rounded-lg py-2" onSelect={notHere}>
            <Icon />
            {label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem variant="destructive" className="gap-3 rounded-lg py-2" onSelect={notHere}>
          <Trash2Icon />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One chat (or scheduled task): a single line; `hint` holds its state or time, shown on hover and read out. */
function ChatRow({
  title,
  hint,
  selected = false,
  indent,
  menu = true,
  icon: Icon,
  onSelect,
  ...mark
}: {
  title: string;
  /** The chat's kind (KIND_ICON): email, social, inbox, leads, a question. */
  icon?: LucideIcon;
  hint?: string;
  selected?: boolean;
  /** "nav": under a nav row or a campaign, lined up with its label (past the icon). */
  indent?: "nav";
  /** The ⋮ menu; scheduled tasks have none. */
  menu?: boolean;
  onSelect: () => void;
  dot?: boolean;
  working?: boolean;
}) {
  return (
    <div data-row className="group/row relative">
      <Hint label={hint} side="right">
        <Button
          variant="ghost"
          aria-current={selected ? "true" : undefined}
          aria-label={hint ? `${title}, ${hint}` : undefined}
          className={cn(
            ROW,
            menu && "pr-9",
            indent === "nav" && "pl-10",
            // The menu's row keeps its pill while the menu is open (the pointer has left for the menu).
            "group-has-data-[state=open]/row:bg-muted/70",
            selected && "bg-muted font-semibold hover:bg-muted group-has-data-[state=open]/row:bg-muted"
          )}
          onClick={onSelect}
        >
          {Icon && <Icon aria-hidden className="text-muted-foreground" />}
          <span className="min-w-0 flex-1 truncate text-left">{title}</span>
          {/* The state mark gives way to ⋮ on hover. */}
          <span className={cn("flex shrink-0 transition-opacity", menu && "group-hover/row:opacity-0 group-has-data-[state=open]/row:opacity-0")}>
            <Mark {...mark} />
          </span>
        </Button>
      </Hint>
      {menu && <ChatMenu title={title} />}
    </div>
  );
}

/** The state of a chat of this session in words: what its hint says. */
function liveHint(s: RunState) {
  if (busy(s)) return "Working";
  if (needsYou(s)) return "Needs your OK";
  if (s.stopped || s.task?.stopped) return "Stopped";
  return s.sizes.length ? "Sent · today" : "Today";
}

type Filter = "all" | "needs";

export function TaskList({
  chats: live,
  current = null,
  viewing = null,
  onView,
  onShow,
  open = true,
  onNew,
  onCollapse,
}: {
  /** This session's chats, newest first: the open one and the ones going on behind it. */
  chats: AgentRun["chats"];
  /** The open one. */
  current?: number | null;
  /** The past chat open read-only (past-chats.ts), if any: its row is the selected one. */
  viewing?: string | null;
  /** Opens a past chat read-only. */
  onView?: (id: string) => void;
  /** Opens a chat of this session. */
  onShow?: (id: number) => void;
  /** Off while the column slides shut: the content fades and drifts left ahead of it (Beautiful UI's sidebar copy). */
  open?: boolean;
  onNew: () => void;
  onCollapse: () => void;
}) {
  const scheduled = [
    ...SCHEDULED_TASKS,
  ];
  const liveRow = ({ id, s }: (typeof live)[number]) => (
    <ChatRow
      key={id}
      title={chatName(s) ?? TASK_TITLE}
      icon={KIND_ICON[threadKind(s)]}
      hint={liveHint(s)}
      selected={!viewing && id === current}
      working={busy(s)}
      dot={needsYou(s)}
      onSelect={() => onShow?.(id)}
    />
  );
  const [searching, setSearching] = useState(false);
  // All chats, or only the ones waiting for the user (the filter shows on the "Recents" row's hover, as ChatGPT).
  const [filter, setFilter] = useState<Filter>("all");
  // "Recents ⌄" folds the chats away and back (Claude's sidebar).
  const [recentsOpen, setRecentsOpen] = useState(true);
  // Chats come in pages as the list reaches its end (designer 2026-12-01): `shown` grows by a page each time the
  // spinner row scrolls into view; a new filter starts again from the first page.
  const [paging, setPaging] = useState({
    filter: "all" as Filter,
    shown: CHATS_SHOWN,
  });
  const shown = paging.filter === filter ? paging.shown : CHATS_SHOWN;
  const [loadingMore, setLoadingMore] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);

  // Chats: every chat, newest first (Gemini's "All"), narrowed by the filter.
  const chatsAll = [...PAST_TASKS]
    .sort((a, b) => a.daysAgo - b.daysAgo)
    .flatMap((g) => g.tasks)
    .filter((t) => filter === "all" || t.needsYou);
  const chats = chatsAll.slice(0, shown);
  const more = shown < chatsAll.length;
  // The spinner row at the end of the list: in view (the list scrolled to its end) → loading; loading → the next page
  // after a short wait, then the spinner moves down and waits to be scrolled to again.
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = moreRef.current;
    if (!el || !more || loadingMore) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setLoadingMore(true));
    io.observe(el);
    return () => io.disconnect();
  }, [more, loadingMore]);
  useEffect(() => {
    if (!loadingMore) return;
    const timer = window.setTimeout(() => {
      setPaging({ filter, shown: shown + CHATS_PAGE });
      setLoadingMore(false);
    }, PAGE_MS);
    return () => window.clearTimeout(timer);
  }, [loadingMore, filter, shown]);
  const shownLive = live.filter((c) => filter === "all" || needsYou(c.s));
  // Getting started (guide.ts), once offered: a chat of today's, right under this session's. It never needs an OK.
  const showGuide = useSetupProgress().log.length > 0 && filter === "all";
  const guideRow = () => (
    <ChatRow
      title={GUIDE_TITLE}
      icon={SignpostIcon}
      hint="Today"
      selected={viewing === GUIDE_CHAT}
      onSelect={() => onView?.(GUIDE_CHAT)}
    />
  );

  // A past chat with a transcript opens read-only in the thread; the others aren't in this preview yet.
  const openPast = (id: string) => (pastChat(id) && onView ? onView(id) : notHere());
  const past = (t: PastTask) => (
    <ChatRow
      key={t.id}
      title={t.title}
      icon={KIND_ICON[t.kind]}
      hint={t.needsYou ? `Needs your OK · ${t.when}` : t.when}
      dot={t.needsYou}
      selected={viewing === t.id}
      onSelect={() => openPast(t.id)}
    />
  );
  const closeSearch = () => {
    setSearching(false);
    requestAnimationFrame(() => searchButton.current?.focus());
  };

  const header = (
    <div className="relative flex h-12 shrink-0 items-center gap-1 pr-2 pl-4">
      {/* No Saella mini here (designer 2026-12-02): the sidebar's Agent already shows her; one icon, not three. */}
      <h2 className="min-w-0 flex-1 truncate text-lg font-medium tracking-title">Agent</h2>
      {searching && <SearchField onClose={closeSearch} />}
      <Hint label="Hide tasks">
        <Button variant="ghost" size="icon-sm" className="rounded-full text-muted-foreground" aria-label="Hide tasks" onClick={onCollapse}>
          <PanelLeftCloseIcon />
        </Button>
      </Hint>
    </div>
  );

  return (
    <nav
      aria-label="Agent tasks"
      className={cn(
        "flex h-full w-64 shrink-0 flex-col border-r transition-[opacity,translate] duration-200 motion-reduce:transition-none",
        !open && "-translate-x-2 opacity-0"
      )}
      style={{ transitionTimingFunction: EASE_OUT }}
    >
      {searching ? (
        // Search: the field grows out of its button over the title; the body gives way to grouped results.
        <Command
          shouldFilter={false}
          loop
          label="Search chats"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.preventDefault();
            e.stopPropagation();
            closeSearch();
          }}
          className="min-h-0 flex-1 rounded-none! bg-transparent p-0 text-foreground"
        >
          {header}
          <ChatResults
            live={live}
            scheduled={scheduled}
            onShow={(id) => {
              onShow?.(id);
              closeSearch();
            }}
            onPast={(id) => {
              if (id === GUIDE_CHAT) onView?.(id);
              else openPast(id);
              if (id === GUIDE_CHAT || pastChat(id)) closeSearch();
            }}
          />
        </Command>
      ) : (
        header
      )}

      <div hidden={searching} className="min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-4">
        <Glide>
          <div className="flex flex-col gap-0.5">
            <Button data-row variant="ghost" className={ROW} onClick={onNew}>
              <SquarePenIcon />
              New task
            </Button>
            {/* Search: the field grows over the column's title; the body gives way to the results. */}
            <Button ref={searchButton} data-row variant="ghost" className={ROW} aria-expanded={searching} onClick={() => setSearching(true)}>
              <SearchIcon />
              Search
            </Button>
            <ScheduledRow count={scheduled.length}>
              {scheduled.map((t) => (
                <ChatRow key={t.id} title={t.title} hint={t.when} indent="nav" menu={false} onSelect={notHere} />
              ))}
            </ScheduledRow>
            <Hint label="Settings › Company" side="right">
              <Button data-row variant="ghost" className={ROW} asChild>
                <Link href={AGENT_INSTRUCTIONS_HREF}>
                  <ScrollTextIcon />
                  Agent instructions
                </Link>
              </Button>
            </Hint>
          </div>

          {/* "Recents ⌄" (designer 2026-12-01, as Claude's sidebar): the heading folds the chats away and back. On hover,
              the filter and New chat show at its right end (ChatGPT); the filter stays while it narrows the list. */}
          <div role="group" aria-label="Recents" className="flex flex-col gap-0.5 pt-5">
            <div className="group/recents flex items-center justify-between pr-1.5">
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={recentsOpen}
                onClick={() => setRecentsOpen((o) => !o)}
                className="h-8 w-fit gap-1 px-3 font-normal text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:text-foreground"
              >
                Recents
                <ChevronDownIcon
                  className={cn(
                    "transition-transform duration-200 motion-reduce:transition-none",
                    !recentsOpen && "-rotate-90",
                  )}
                />
              </Button>
              <div
                className={cn(
                  "flex items-center gap-0.5 opacity-0 transition-opacity group-hover/recents:opacity-100 group-focus-within/recents:opacity-100 has-data-[state=open]:opacity-100 motion-reduce:transition-none",
                  filter !== "all" && "opacity-100",
                )}
              >
                <ChatFilter value={filter} onChange={setFilter} />
                <Hint label="New chat">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="New chat"
                    className="text-muted-foreground"
                    onClick={onNew}
                  >
                    <SquarePenIcon />
                  </Button>
                </Hint>
              </div>
            </div>
            {recentsOpen && (
              <>
                {shownLive.map(liveRow)}
                {showGuide && guideRow()}
                {chats.map((t) => past(t))}
                {!shownLive.length && !showGuide && chats.length === 0 && (
                  <p className="px-3 py-2 text-sm text-muted-foreground">No chats yet</p>
                )}
                {more && (
                  <div
                    ref={moreRef}
                    role="status"
                    aria-label="Loading more chats"
                    className="flex h-9 items-center justify-center"
                  >
                    <Spinner aria-hidden className="size-4 text-muted-foreground" />
                  </div>
                )}
              </>
            )}
          </div>
        </Glide>
      </div>
    </nav>
  );
}

/**
 * The search field, after Beautiful UI's SidebarNav chat search (MIT): it grows right to left out of the Search button
 * over the title (180ms), focused and ready; × or Esc closes it.
 */
function SearchField({ onClose }: { onClose: () => void }) {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      // Over the title and the Search button, up to Hide (pr-2 + the 32px button + gap-1 = 44px).
      // The shadcn field as Saella's pill: no inner padding, rounded-full.
      className="absolute top-2 right-11 z-10 h-8 overflow-hidden rounded-full bg-background transition-[width] duration-200 motion-reduce:transition-none [&_[data-slot=command-input-wrapper]]:p-0 [&_[data-slot=input-group]]:h-8! [&_[data-slot=input-group]]:rounded-full!"
      style={{
        width: grown ? "calc(100% - 3.25rem)" : "2rem",
        transitionTimingFunction: EASE_OUT,
      }}
    >
      <CommandInput
        autoFocus
        aria-label="Search chats"
        placeholder="Search chats"
        className="pr-8"
      />
      <Button variant="ghost" size="icon-xs" aria-label="Close search" className="absolute top-1 right-1 rounded-full text-muted-foreground" onClick={onClose}>
        <XIcon />
      </Button>
    </div>
  );
}

type Scheduled = { id: string; title: string; when: string };

/**
 * Search results, after Beautiful UI's SearchList (MIT): grouped (Chats, Scheduled), the match marked in
 * each title, one pill that follows ↑↓ and the pointer, Enter opens, Esc closes. Before anything is typed: this
 * session's chats and the latest few. Nothing found: an empty state with what to do. The chat filter doesn't apply here.
 */
function ChatResults({
  live,
  scheduled,
  onShow,
  onPast,
}: {
  live: AgentRun["chats"];
  scheduled: Scheduled[];
  onShow: (id: number) => void;
  onPast: (id: string) => void;
}) {
  const query = useCommandState((st) => st.search);
  const q = query.trim().toLowerCase();
  const hit = (text: string) => text.toLowerCase().includes(q);
  const guideHit = useSetupProgress().log.length > 0 && (!q || hit(GUIDE_TITLE));
  const latest = [...PAST_TASKS].sort((a, b) => a.daysAgo - b.daysAgo);
  const chats = latest.flatMap((g) => g.tasks);
  const nameOf = (s: RunState) => chatName(s) ?? TASK_TITLE;
  const foundLive = live.filter((c) => !q || hit(nameOf(c.s))).slice(0, q ? undefined : RECENT_SHOWN);
  const foundChats = q ? chats.filter((t) => hit(t.title)) : chats.slice(0, Math.max(0, RECENT_SHOWN - foundLive.length - (guideHit ? 1 : 0)));
  const foundScheduled = q ? scheduled.filter((t) => hit(t.title)) : [];
  const item = "h-9 gap-3 rounded-full px-3 data-selected:bg-transparent";
  const meta = "max-w-24 truncate tracking-normal";
  const group = "p-0 pt-3 first:pt-1 **:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:text-sm **:[[cmdk-group-heading]]:font-normal";
  return (
    <CommandList className="max-h-none flex-1 px-2 pb-4">
      <CommandEmpty className="py-0">
        <Empty className="gap-3 border-0 px-4 py-10 md:p-6 animate-in fade-in duration-300 motion-reduce:animate-none">
          <EmptyHeader className="gap-1">
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle className="text-sm">No chats found</EmptyTitle>
            <EmptyDescription>Try another word.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </CommandEmpty>
      <Glide follow>
        {(foundLive.length > 0 || guideHit || foundChats.length > 0) && (
          <CommandGroup heading={q ? "Chats" : "Recent"} className={group}>
            {foundLive.map(({ id, s }) => (
              <CommandItem key={id} value={`chat:live:${id}`} className={item} onSelect={() => onShow(id)}>
                <KindIcon kind={threadKind(s)} />
                <span className="min-w-0 flex-1 truncate">
                  <TextHighlight text={nameOf(s)} query={q} />
                </span>
                {needsYou(s) && <Mark dot />}
                <CommandShortcut className={meta}>{liveHint(s)}</CommandShortcut>
              </CommandItem>
            ))}
            {guideHit && (
              <CommandItem value={`chat:${GUIDE_CHAT}`} className={item} onSelect={() => onPast(GUIDE_CHAT)}>
                <SignpostIcon className="text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  <TextHighlight text={GUIDE_TITLE} query={q} />
                </span>
                <CommandShortcut className={meta}>Today</CommandShortcut>
              </CommandItem>
            )}
            {foundChats.map((t) => (
              <CommandItem key={t.id} value={`chat:${t.id}`} className={item} onSelect={() => onPast(t.id)}>
                <KindIcon kind={t.kind} />
                <span className="min-w-0 flex-1 truncate">
                  <TextHighlight text={t.title} query={q} />
                </span>
                {t.needsYou && <Mark dot />}
                <CommandShortcut className={meta}>{t.when}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {foundScheduled.length > 0 && (
          <CommandGroup heading="Scheduled" className={group}>
            {foundScheduled.map((t) => (
              <CommandItem key={t.id} value={`scheduled:${t.id}`} className={item} onSelect={notHere}>
                <ClockIcon className="text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  <TextHighlight text={t.title} query={q} />
                </span>
                <CommandShortcut className={meta}>{t.when}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </Glide>
    </CommandList>
  );
}

/** The filter on the "Recents" row: all chats, or only the ones waiting for the user. */
function ChatFilter({ value, onChange }: { value: Filter; onChange: (v: Filter) => void }) {
  return (
    <DropdownMenu>
      <Hint label="Filter chats">
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Filter chats"
            className={cn("text-muted-foreground", value !== "all" && "bg-muted text-foreground")}
          >
            <ListFilterIcon />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as Filter)}>
          <DropdownMenuRadioItem value="all" className="rounded-lg py-2">
            All chats
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="needs" className="rounded-lg py-2">
            Needs your OK
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Scheduled": a nav row with the count at its right end; it opens in place to the scheduled tasks, lined up with
 *  its label. The time of each is in its hint. */
function ScheduledRow({ count, children }: { count: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button data-row variant="ghost" className={ROW} aria-label={`Scheduled, ${count} ${count === 1 ? "task" : "tasks"}`}>
          <ClockIcon />
          <span className="min-w-0 flex-1 truncate text-left">Scheduled</span>
          {count > 0 && <span className="text-xs text-muted-foreground tabular-nums">{count}</span>}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className={OPENS}>
        {count > 0 ? children : <p className="py-2 pr-3 pl-10 text-sm text-muted-foreground">Nothing scheduled</p>}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A chat's kind as its small muted icon (search results). */
function KindIcon({ kind }: { kind: PastTask["kind"] }) {
  const Icon = KIND_ICON[kind];
  return <Icon className="text-muted-foreground" />;
}
