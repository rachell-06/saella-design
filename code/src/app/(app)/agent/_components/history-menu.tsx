"use client";

import { useState } from "react";
import Link from "next/link";
import { EllipsisVerticalIcon, Maximize2Icon, Minimize2Icon, ScrollTextIcon, SquareArrowOutUpRightIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AGENT_INSTRUCTIONS_HREF } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { chatTitle } from "./chat-switcher";
import { asksForJob } from "./finished";
import { pastChat, readOnlyRun } from "./past-chats";
import { AGENT_MENUS } from "./prompt-menus";
import { FLOAT_COMPOSER, ThreadView } from "./thread-view";
import { push } from "./run-model";
import type { AgentRun } from "./use-agent-run";

/** Gemini's density: 36px rows, 14px text, 16px icons in the muted colour. */
const ITEM = "h-9 gap-3 px-2.5 [&_svg]:text-muted-foreground";
const SURFACE = "rounded-card p-1.5";

/**
 * The dock's menu under ⋮ (designer 2026-12-01, after Gemini's side panel): Expand chat, Open in Agent page, Agent
 * instructions. The chats moved to the title's dropdown (ChatSwitcher).
 */
export function HistoryMenu({
  run,
  expanded,
  onExpandedChange,
  onAgentPage,
}: {
  run: AgentRun;
  expanded: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** /agent with the open chat (a past one stays read-only there). */
  onAgentPage: () => void;
}) {
  const title = chatTitle(run);
  return (
    <DropdownMenu>
      <Hint label="Chat menu">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Chat menu">
            <EllipsisVerticalIcon />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      {/* Close to the dock's width (26rem) and inside it, like Gemini: under ⋮, its right edge near ×'s. */}
      <DropdownMenuContent align="end" alignOffset={-40} collisionPadding={8} className={cn("w-88 max-w-[calc(100vw-2rem)]", SURFACE)}>
        <DropdownMenuItem className={ITEM} onSelect={() => onExpandedChange?.(!expanded)}>
          {expanded ? <Minimize2Icon /> : <Maximize2Icon />}
          {expanded ? "Collapse chat" : "Expand chat"}
        </DropdownMenuItem>
        <DropdownMenuSeparator className="-mx-1.5 my-1.5" />
        <DropdownMenuItem className={ITEM} onSelect={onAgentPage}>
          <SquareArrowOutUpRightIcon aria-hidden />
          <span className="min-w-0 flex-1 truncate">{title ? `Open in Agent page: ${title}` : "Open in Agent page"}</span>
        </DropdownMenuItem>
        {/* One real destination for now, so one row, not a "Settings & Help" submenu with a single item (designer
            2026-12-01). Bring the submenu back when Help has real pages. */}
        <DropdownMenuItem className={ITEM} asChild>
          <Link href={AGENT_INSTRUCTIONS_HREF}>
            <ScrollTextIcon aria-hidden />
            Agent instructions
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A past chat, open like any chat (designer 2026-12-01, as Gemini, ChatGPT and Claude: no "past chat" bar, no read-only
 * mode). Its title is in the header, the composer works. This preview keeps only transcripts of past chats, so words
 * sent here get one line saying so; the running task is first in the title's dropdown, with its dot.
 */
export function PastThread({ run, column }: { run: AgentRun; column: string }) {
  const [s, setS] = useState(() => (run.viewing ? pastChat(run.viewing) : undefined));
  if (!s) return null;
  return (
    <ThreadView
      run={readOnlyRun(run, s)}
      column={column}
      readOnly
      footerClassName="pb-2"
      footer={
        <ChatComposer
          busy={false}
          // A new job (or a file) opens its own chat, as in any finished chat (designer 2026-12-16).
          onSend={(t, files) => (files || asksForJob(t) ? run.start(t, files) : setS(push(s, { t: "user", text: t }, { t: "say", text: PAST_REPLY })))}
          onStop={() => {}}
          placeholder="Ask anything"
          inline
          surfaceClassName={FLOAT_COMPOSER}
          menus={AGENT_MENUS}
        />
      }
    />
  );
}

const PAST_REPLY =
  "This chat is a sample in this preview, so I can't pick it up again. Tell me what's next and I'll start it in a new chat.";
