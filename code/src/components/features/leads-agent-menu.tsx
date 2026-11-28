"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BrushCleaningIcon, CopyPlusIcon, ListFilterIcon, MailIcon } from "lucide-react";
import { AnimatedSparkles } from "@/components/saella/animated-sparkles";
import { Button } from "@/components/ui/button";
import { Command, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { describeSearch, useSessionUpload } from "@/lib/mock/lead-agent";
import { useUnlocks } from "@/lib/mock/unlocks";
import { cn } from "@/lib/utils";

// CRM's one way into the in-tab agent (PATTERNS 9.20): "Run with agent" at the end of the tab row, the same place on all
// three tabs, opens "What should the agent do?": a describe field (Enter = describe → filters on Find companies) over
// the CRM tasks, this tab's first. A task of another tab goes there and runs on arrival (?task=, read by the tab's
// screen), so one pick is enough. A task that can't run yet stays in the list, dimmed, with what it needs instead of
// what it does. The button is the touchpoint's one agent mark: no sparkles, badge or colour inside the menu.
// Popover + Command (cmdk) and not DropdownMenu: the menu starts with a text field, and DropdownMenu's typeahead
// would take the keys typed into it.

export type LeadsTab = "find" | "unlocked" | "upload";
export type LeadsTask = "describe" | "email" | "more" | "clean";

const TAB_LABEL: Record<LeadsTab, string> = { find: "Find companies", unlocked: "Unlocked", upload: "Self-upload" };
const TAB_HREF: Record<LeadsTab, string> = { find: "/companies", unlocked: "/companies/unlocked", upload: "/contacts" };
/** Canonical order; the current tab's tasks move to the top. */
const ORDER: LeadsTask[] = ["describe", "email", "more", "clean"];
const ICON = { describe: ListFilterIcon, email: MailIcon, more: CopyPlusIcon, clean: BrushCleaningIcon } as const;

/** The tab a task runs on, seen from `tab` (emailing a selection runs on either companies tab). */
function homeOf(task: LeadsTask, tab: LeadsTab): LeadsTab {
  if (task === "describe") return "find";
  if (task === "email") return tab === "upload" ? "find" : tab;
  if (task === "more") return "unlocked";
  return "upload";
}

/** The link that opens `tab` and runs `task` there. */
export function taskHref(task: LeadsTask, tab: LeadsTab, text?: string) {
  const q = new URLSearchParams({ task });
  if (text) q.set("text", text);
  return `${TAB_HREF[tab]}?${q}`;
}

const n = (x: number) => x.toLocaleString("en-US");

export function LeadsAgentMenu({
  tab,
  selected = 0,
  selectedWithEmail = 0,
  listed = 0,
  busy = false,
  onRun,
}: {
  tab: LeadsTab;
  /** Companies selected on this tab (Find companies, Unlocked). */
  selected?: number;
  /** Of those, the ones with an email (only they can be emailed). */
  selectedWithEmail?: number;
  /** Companies listed on Unlocked: "Find more like these" reads them when nothing is selected. */
  listed?: number;
  /** A run is already going on this tab. */
  busy?: boolean;
  /** Run a task that belongs to this tab (`text`: the description typed in the field). */
  onRun: (task: LeadsTask, text?: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  // A pick moves focus (the search box, a dialog): closing then must not send it back to the button.
  const picked = useRef(false);
  const { unlocked } = useUnlocks();
  const upload = useSessionUpload();
  const described = text.trim() ? describeSearch(text) : null;

  const rows: Record<LeadsTask, { label: string; detail?: string; blocked?: boolean }> = {
    describe: {
      label: "Find companies from a description",
      detail: described ? (described.mapped ? `Set filters: ${described.summary}` : "No matching filters") : undefined,
    },
    email: (() => {
      const label = "Email the selected companies";
      if (tab === "upload" || selected === 0) return { label, detail: "Select companies first", blocked: true };
      if (selectedWithEmail === 0)
        return { label, detail: `None of the ${n(selected)} has an email`, blocked: true };
      if (busy) return { label, detail: "Already running", blocked: true };
      return { label, detail: `${n(selected)} selected · ${tab === "find" ? "unlock, then New batch" : "open New batch"}` };
    })(),
    more: (() => {
      const label = "Find similar companies";
      if (unlocked.size === 0) return { label, detail: "Unlock companies first", blocked: true };
      if (tab === "unlocked" && busy) return { label, detail: "Already running", blocked: true };
      if (tab === "unlocked")
        return { label, detail: selected > 0 ? `Like the ${n(selected)} selected` : `Like the ${n(listed)} listed` };
      return { label, detail: `Like your ${n(unlocked.size)} unlocked` };
    })(),
    clean: {
      label: "Clean this upload",
      // No upload yet: picking it opens the upload, and the check runs after it.
      detail: upload ? `Last upload · ${n(upload.length)} ${upload.length === 1 ? "contact" : "contacts"}` : "Upload a file first",
    },
  };

  // Typed text is a description: that row goes first, so it is the highlighted one Enter runs (cmdk highlights the
  // first row whenever the text changes).
  const typed = described !== null;
  const order: LeadsTask[] = typed ? ["describe", ...ORDER.filter((t) => t !== "describe")] : ORDER;
  const here = order.filter((t) => homeOf(t, tab) === tab || (typed && t === "describe"));
  const elsewhere = order.filter((t) => !here.includes(t));

  const run = (task: LeadsTask) => {
    if (rows[task].blocked) return;
    const home = homeOf(task, tab);
    const said = task === "describe" ? text.trim() || undefined : undefined;
    picked.current = true;
    setOpen(false);
    setText("");
    if (home === tab) onRun(task, said);
    else router.push(taskHref(task, home, said));
  };

  const item = (task: LeadsTask) => {
    const row = rows[task];
    const Icon = ICON[task];
    const home = homeOf(task, tab);
    return (
      <CommandItem
        key={task}
        value={task}
        disabled={row.blocked}
        onSelect={() => run(task)}
        // The reason a task can't run stays readable: only the label and icon dim.
        className="items-start gap-2.5 px-2 py-2 data-[disabled=true]:opacity-100"
      >
        <Icon className="mt-0.5 text-muted-foreground group-data-[disabled=true]/command-item:opacity-50" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium group-data-[disabled=true]/command-item:opacity-50">{row.label}</span>
          {row.detail && <span className="line-clamp-2 text-muted-foreground tabular-nums">{row.detail}</span>}
        </span>
        {home !== tab && (
          <span className="mt-0.5 shrink-0 text-xs text-muted-foreground" data-slot="command-shortcut">
            {TAB_LABEL[home]}
          </span>
        )}
      </CommandItem>
    );
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          picked.current = false;
          setText("");
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ai" size="sm">
          <AnimatedSparkles data-icon="inline-start" />
          Run with agent
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-96 gap-0 p-0"
        aria-label="What should the agent do?"
        onCloseAutoFocus={(e) => {
          if (picked.current) e.preventDefault();
        }}
      >
        <Command shouldFilter={false} loop className="rounded-lg! bg-transparent">
          <p className="px-3 pt-2.5 pb-1.5 text-sm font-medium">What should the agent do?</p>
          <CommandInput
            placeholder="Describe it…"
            aria-label="Describe the companies to find"
            value={text}
            onValueChange={setText}
          />
          <CommandList className="max-h-none p-1">
            {here.map(item)}
            <CommandSeparator alwaysRender className={cn("my-1", here.length === 0 && "hidden")} />
            {elsewhere.map(item)}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
