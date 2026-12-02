"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  BuildingIcon,
  ChevronRightIcon,
  CoinsIcon,
  DatabaseIcon,
  InboxIcon,
  LockOpenIcon,
  type LucideIcon,
  MailCheckIcon,
  MailIcon,
  ScrollTextIcon,
  Settings2Icon,
  TextIcon,
} from "lucide-react";
import { initialInstructions } from "@/app/(app)/settings/_components/data";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AGENT_INSTRUCTIONS_HREF, AGENT_USER, SEND_WINDOW } from "@/lib/mock/agent-run";
import { findCompaniesHref } from "@/lib/mock/lead-agent";
import { cn } from "@/lib/utils";
import { TEXT_LINK } from "./gate-card";
import { type RunState, n, scopeOf } from "./run-model";

// The sources a piece of work drew on (run-model workTools), in the detail panel's Sources section (work-panel.tsx;
// opened from the sources button under the agent's answer, Grok style, 2026-12-02). A source the agent read opens what
// it read, after Beautiful UI's ContextCards (MIT): the chunks, one card each (what it is, how long, the text itself),
// with the way to the source at the foot. Real Saella sources only: the registry search behind the list (its filters and
// what came back) and the workspace's agent instructions as saved in Settings › Company.
// Backend: the tool call's input and output for the registry; the retrieved instruction paragraphs for writing.

/** Each Saella source or setting a piece of work can draw on, with its icon. */
export const TOOL_ICON: Record<string, LucideIcon> = {
  "Company registry": DatabaseIcon,
  "Email check": MailCheckIcon,
  "Email unlock": LockOpenIcon,
  Credits: CoinsIcon,
  "Company settings": BuildingIcon,
  "Agent instructions": ScrollTextIcon,
  Campaigns: MailIcon,
  "Sending settings": Settings2Icon,
  "Sender mailbox": InboxIcon,
};

/** What each source gave the work, in one muted line (the ones the agent read open in full instead). */
const TOOL_NOTE: Record<string, string> = {
  "Email check": "Which hotels have an email that can receive mail",
  "Email unlock": "Unlocked the emails you chose",
  Credits: "Your workspace's credit balance",
  "Company settings": "Your company's name, website and offer",
  Campaigns: "Where the campaign and its emails are saved",
  "Sending settings": `Send window: ${SEND_WINDOW}`,
  "Sender mailbox": AGENT_USER.email,
};

/** A source the agent read. */
type SourceKey = "registry" | "instructions";
const TOOL_SOURCE: Partial<Record<string, SourceKey>> = { "Company registry": "registry", "Agent instructions": "instructions" };

type Chunk = { title: string; meta: string; body: React.ReactNode };
type Source = { href: string; hrefLabel: string; chunks: Chunk[] };

/** The registry has no city filter (lead-agent describeSearch): the agent searched by industry and country, then kept
 *  the hotels whose address is in the area. */
const REGISTRY_FILTERS = { country: "VN" as const, isic: ["5510"], quality: ["email" as const] };

function sourceOf(k: SourceKey, s: RunState): Source {
  if (k === "registry") {
    const sc = scopeOf(s);
    return {
      href: findCompaniesHref(REGISTRY_FILTERS),
      hrefLabel: "Open in Find companies",
      chunks: [
        {
          title: "Search",
          meta: "3 filters",
          body: (
            <>
              Hotels &amp; resorts (ISIC 5510) · Vietnam · Has email. No city filter in the registry, so I kept hotels
              whose address is {sc.key === "dn" ? `in ${sc.short}` : `on ${sc.short}`}.
            </>
          ),
        },
        {
          title: "Result",
          meta: `${n(sc.found)} rows`,
          body: `${n(sc.found)} hotels · ${n(sc.email)} with email · ${n(sc.unlocked)} already unlocked by your workspace`,
        },
      ],
    };
  }
  const paras = initialInstructions.split("\n\n");
  const titles = ["About the company", "Tone and offers", "Rules"];
  return {
    href: AGENT_INSTRUCTIONS_HREF,
    hrefLabel: "Open in Settings › Company",
    chunks: paras.map((p, i) => ({ title: titles[i] ?? `Part ${i + 1}`, meta: `${n(p.length)} characters`, body: p })),
  };
}

/**
 * The Sources section of the work panel: one row per source, its icon, its name and what it gave. A source the agent
 * read opens in place on what it read (the chunks) and the way to it.
 */
export function SourceList({ tools, s }: { tools: string[]; s: RunState }) {
  return (
    <ul aria-label="Sources" className="flex flex-col">
      {tools.map((t) => (
        <li key={t}>
          <SourceRow tool={t} s={s} />
        </li>
      ))}
    </ul>
  );
}

function SourceRow({ tool, s }: { tool: string; s: RunState }) {
  const [open, setOpen] = useState(false);
  const Icon = TOOL_ICON[tool] ?? TextIcon;
  const k = TOOL_SOURCE[tool];
  const head = (
    <>
      <Icon aria-hidden className="size-4 shrink-0 text-subtle-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span>{tool}</span>
        <span className="truncate text-subtle-foreground group-hover/src:text-muted-foreground">{k ? (k === "registry" ? "The search and what came back" : "Your instructions, as saved") : TOOL_NOTE[tool]}</span>
      </span>
    </>
  );
  if (!k) return <div className="flex items-center gap-3 py-1.5 text-sm">{head}</div>;
  const source = sourceOf(k, s);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button
          variant="ghost"
          className="group/src -mx-2 h-auto w-[calc(100%+1rem)] justify-start gap-3 rounded-md px-2 py-1.5 text-left text-sm font-normal hover:bg-foreground/5 dark:hover:bg-foreground/5"
        >
          {head}
          <ChevronRightIcon
            aria-hidden
            className="size-4 shrink-0 text-subtle-foreground opacity-0 transition-[opacity,rotate] duration-200 ease-emphasized group-hover/src:opacity-100 group-focus-visible/src:opacity-100 group-aria-expanded/src:rotate-90 group-aria-expanded/src:opacity-100 motion-reduce:transition-none"
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1 pb-2 pl-7">
        <ContextCards source={source} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function ContextCards({ source }: { source: Source }) {
  return (
    <div className="flex flex-col gap-2">
      {source.chunks.map((c, i) => (
        <article
          key={c.title}
          aria-label={c.title}
          className="overflow-hidden rounded-md border bg-card animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <header className="flex items-center gap-2 border-b px-3 py-1.5">
            <TextIcon aria-hidden className="size-3.5 shrink-0 text-subtle-foreground" />
            <h4 className="min-w-0 truncate text-sm font-medium">{c.title}</h4>
            <span className="ml-auto shrink-0 text-sm text-subtle-foreground tabular-nums">{c.meta}</span>
          </header>
          <p className="px-3 py-2 text-sm leading-relaxed text-subtle-foreground">{c.body}</p>
        </article>
      ))}
      <Button variant="link" className={cn(TEXT_LINK, "self-start")} asChild>
        <Link href={source.href}>
          {source.hrefLabel}
          <ArrowRightIcon aria-hidden data-icon="inline-end" />
        </Link>
      </Button>
    </div>
  );
}
