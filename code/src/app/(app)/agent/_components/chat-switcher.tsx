"use client";

import { useState } from "react";
import { ArrowRightIcon, ChevronDownIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { PastTask } from "@/lib/mock/agent-run";
import { useSetupProgress } from "@/lib/mock/setup-progress";
import { TODAY } from "@/lib/mock/constants";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { GUIDE_CHAT, GUIDE_TITLE } from "./guide";
import { RECENT_CHATS, pastChat, pastTask } from "./past-chats";
import { type RunState, chatName, chatStart, needsYou } from "./run-model";
import type { AgentRun } from "./use-agent-run";

// The chat switcher (designer 2026-12-01, after a "Copilot · New chat ▾" header): the chat's title in the header is the
// trigger; it opens every chat, searchable, grouped by date. Same component in the dock and on /agent.

/** `preview`: the last thing the agent said, searched with the title (not shown). */
type Row = { id: string; title: string; preview?: string; time: string; age: number; dot: boolean; open: boolean };

/** A chat of this session's row id: "live:3". */
const LIVE = "live:";
/** Last thing the agent said in a chat, as one plain line (markdown bold dropped). */
function lastSay(s: RunState | undefined): string | undefined {
  const say = s?.feed.findLast((e) => e.t === "say");
  return say && "text" in say ? say.text.replace(/\*\*/g, "").replace(/\s+/g, " ").trim() : undefined;
}

const DAY = 864e5;
const today = new Date(`${TODAY}T00:00:00`);
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Days between the mock's fixed today and a past chat's `when` ("Mon": the last Monday before today; "Oct 21": that
 *  day this year). */
function ageOf(when: string): number {
  const wd = WEEKDAYS.indexOf(when);
  if (wd >= 0) return (today.getDay() - wd + 7) % 7 || 7;
  const d = new Date(`${when}, ${today.getFullYear()} 00:00:00`);
  return Number.isNaN(d.getTime()) ? 30 : Math.round((today.getTime() - d.getTime()) / DAY);
}
const dateLabel = (age: number) => new Date(today.getTime() - age * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** "8:12 AM" in workspace time, like the rest of the app (PATTERNS 9.8, 9.13). */
const timeLabel = (ms: number) => formatTime(new Date(ms));

const GROUPS: { heading: string; has: (age: number) => boolean }[] = [
  { heading: "Today", has: (a) => a === 0 },
  { heading: "Last 7 days", has: (a) => a >= 1 && a <= 7 },
  { heading: "Earlier", has: (a) => a > 7 },
];

const pastRow = (t: PastTask, open: boolean): Row => {
  const age = ageOf(t.when);
  return { id: t.id, title: t.title, preview: lastSay(pastChat(t.id)), time: dateLabel(age), age, dot: Boolean(t.needsYou), open };
};

/** The open chat's title: the past chat being read, else the open run's. */
export function chatTitle(run: AgentRun): string | undefined {
  if (run.viewing === GUIDE_CHAT) return GUIDE_TITLE;
  if (run.viewing) return pastTask(run.viewing)?.title;
  return chatName(run.s) ?? (run.s.mode === "run" ? "New task" : undefined);
}

/**
 * The header's title as a dropdown of every chat: search on top (titles and the agent's last words), Today / Last 7
 * days / Earlier, each row its title and when; the open chat on a grey wash, a dot when it needs the user.
 * Picking one opens it here: a chat of this session as it stands now, a past chat as a chat of its own, the rest "Not in
 * this preview."
 * The trigger is the title alone (designer 2026-12-02: no Saella mini, the sidebar's Agent shows her).
 */
export function ChatSwitcher({
  run,
  fallback,
  onAllChats,
  className,
}: {
  run: AgentRun;
  fallback: string;
  /** "All chats" at the end of the list: the dock goes to /agent, /agent opens its task list (Recents). */
  onAllChats: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const title = chatTitle(run) ?? fallback;
  const pick = (id: string) => {
    setOpen(false);
    if (id.startsWith(LIVE)) return run.show(Number(id.slice(LIVE.length)));
    if (id === GUIDE_CHAT || pastChat(id)) return run.view(id);
    toast("Not in this preview.");
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`${title}, switch chat`} className={cn("h-8 max-w-full min-w-0 justify-start gap-1.5 px-2", className)}>
          <span className="min-w-0 truncate">{title}</span>
          <ChevronDownIcon aria-hidden className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} className="w-104 max-w-[calc(100vw-2rem)] gap-0 rounded-card p-0">
        {open && (
          <ChatList
            run={run}
            onPick={pick}
            onAllChats={() => {
              setOpen(false);
              onAllChats();
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Chats in the list before "All chats" (ChatGPT / Claude show the latest few; search still looks through every one). */
const SHOWN = 10;

function ChatList({ run, onPick, onAllChats }: { run: AgentRun; onPick: (id: string) => void; onAllChats: () => void }) {
  // When the list opened: a chat's time if its run hasn't stamped a start yet.
  const [openedAt] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  // Getting started (guide.ts), once offered: a chat of today's.
  const guide = useSetupProgress().log;
  const guideSaid = guide.findLast((l) => l.t === "say");
  const all: Row[] = [
    ...run.chats.map(({ id, s }) => ({
      id: `${LIVE}${id}`,
      title: chatName(s) ?? "New task",
      preview: lastSay(s),
      time: timeLabel(chatStart(s) ?? openedAt),
      age: 0,
      dot: needsYou(s),
      open: !run.viewing && id === run.open,
    })),
    ...(guide.length
      ? [
          {
            id: GUIDE_CHAT,
            title: GUIDE_TITLE,
            preview: guideSaid?.t === "say" ? guideSaid.text : undefined,
            time: timeLabel(guide[0].at),
            age: 0,
            dot: false,
            open: run.viewing === GUIDE_CHAT,
          },
        ]
      : []),
    ...RECENT_CHATS.map((t) => pastRow(t, run.viewing === t.id)).sort((a, b) => a.age - b.age),
  ];
  // Plain "contains" on the title and the preview, newest first: cmdk's fuzzy score would reorder the dates.
  const q = query.trim().toLowerCase();
  const rows = q ? all.filter((r) => `${r.title} ${r.preview ?? ""}`.toLowerCase().includes(q)) : all.slice(0, SHOWN);
  return (
    <Command loop shouldFilter={false} label="Switch chat" defaultValue={run.viewing ?? `${LIVE}${run.open}`} className="rounded-card! bg-transparent p-0">
      <div className="border-b p-2">
        <CommandInput autoFocus value={query} onValueChange={setQuery} placeholder="Search your chats" aria-label="Search your chats" />
      </div>
      {/* About a third of the window at most (designer 2026-12-01): on a short screen it leaves the chat in view. */}
      <CommandList className="max-h-[min(17rem,36vh)] p-1.5">
        <CommandEmpty className="py-8 text-muted-foreground">No chats found</CommandEmpty>
        {GROUPS.map((g) => {
          const inGroup = rows.filter((r) => g.has(r.age));
          if (!inGroup.length) return null;
          return (
            <CommandGroup
              key={g.heading}
              heading={g.heading}
              className="mt-3 p-0 first:mt-0 **:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-1.5 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
            >
              {inGroup.map((r) => (
                <ChatRow key={r.id} row={r} onPick={onPick} />
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>
      {/* "All chats" (designer 2026-12-01): the full list, with infinite scroll, lives in the /agent task list. */}
      <div className="border-t p-1.5">
        <Button variant="ghost" className="h-9 w-full justify-between rounded-lg px-3 font-normal text-muted-foreground hover:text-foreground" onClick={onAllChats}>
          All chats
          <ArrowRightIcon aria-hidden />
        </Button>
      </div>
    </Command>
  );
}

/** One chat: its title and when, as the /agent task list (designer 2026-12-01: calmer, no kind tiles or previews);
 *  the orange dot when it needs the user, the open one tinted. */
function ChatRow({ row: r, onPick }: { row: Row; onPick: (id: string) => void }) {
  return (
    <CommandItem
      value={r.id}
      data-current={r.open || undefined}
      onSelect={() => onPick(r.id)}
      // The open chat on a plain grey wash, as Grok's history (designer 2026-12-02: no orange fill or outline).
      className="gap-2 rounded-lg px-3 py-2 *:[svg]:hidden data-current:bg-muted data-current:font-medium"
    >
      <span className="min-w-0 truncate">{r.title}</span>
      {r.dot && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-brand" />}
      <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground tabular-nums">{r.time}</span>
      {r.open && <span className="sr-only">, open now</span>}
      {r.dot && <span className="sr-only">, needs your OK</span>}
    </CommandItem>
  );
}
