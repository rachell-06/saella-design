"use client";

import Link from "next/link";
import { ArrowUpRightIcon, DatabaseIcon, type LucideIcon, ScrollTextIcon, TextIcon } from "lucide-react";
import { initialInstructions } from "@/app/(app)/settings/_components/data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AGENT_INSTRUCTIONS_HREF } from "@/lib/mock/agent-run";
import { findCompaniesHref } from "@/lib/mock/lead-agent";
import { type RunState, type SourceKey, n, scopeOf } from "./run-model";

// What a say line relied on, after Beautiful UI's ContextCards (MIT): the source chip right after the sentence opens
// the chunks the agent read, one card each (what it is, how long, the text itself), entering once one after another,
// with the way to the source at the foot. Real Saella sources only: the registry search behind the list (its filters
// and what came back) and the workspace's agent instructions as saved in Settings › Company.
// Backend: the tool call's input and output for the registry; the retrieved instruction paragraphs for writing.

type Chunk = { title: string; meta: string; body: React.ReactNode };
type Source = { label: string; icon: LucideIcon; href: string; hrefLabel: string; chunks: Chunk[] };

/** The registry has no city filter (lead-agent describeSearch): the agent searched by industry and country, then kept
 *  the hotels whose address is in the area. */
const REGISTRY_FILTERS = { country: "VN" as const, isic: ["5510"], quality: ["email" as const] };

function sourceOf(k: SourceKey, s: RunState): Source {
  if (k === "registry") {
    const sc = scopeOf(s);
    return {
      label: "Company registry",
      icon: DatabaseIcon,
      href: findCompaniesHref(REGISTRY_FILTERS),
      hrefLabel: "Find companies",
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
    label: "Agent instructions",
    icon: ScrollTextIcon,
    href: AGENT_INSTRUCTIONS_HREF,
    hrefLabel: "Settings › Company",
    chunks: paras.map((p, i) => ({ title: titles[i] ?? `Part ${i + 1}`, meta: `${n(p.length)} characters`, body: p })),
  };
}

/** The chip after a sentence: opens what the agent read from that source. */
export function SourceChips({ src, s }: { src: SourceKey[]; s: RunState }) {
  return src.map((k) => {
    const x = sourceOf(k, s);
    const Icon = x.icon;
    return (
      <Popover key={k}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="mx-1 inline-flex h-5.5 -translate-y-px gap-1 rounded-md bg-card px-1.5 align-middle text-sm leading-none font-normal text-muted-foreground ring-1 ring-border transition-colors duration-200 ease-standard hover:bg-card hover:text-foreground hover:ring-foreground/25 aria-expanded:text-foreground aria-expanded:ring-foreground/25 animate-in fade-in zoom-in-95 motion-reduce:animate-none [&_svg:not([class*='size-'])]:size-3.5"
          >
            <Icon aria-hidden />
            <span className="sr-only">Source: </span>
            {x.label}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={12} className="max-h-(--radix-popover-content-available-height) w-96 gap-2 overflow-y-auto overscroll-contain p-3">
          <ContextCards source={x} />
        </PopoverContent>
      </Popover>
    );
  });
}

function ContextCards({ source }: { source: Source }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-0.5">
        <span className="text-sm font-medium">{source.label}</span>
        <Badge variant="secondary" className="tabular-nums">
          {source.chunks.length}
        </Badge>
      </div>
      {source.chunks.map((c, i) => (
        <article
          key={c.title}
          aria-label={c.title}
          className="overflow-hidden rounded-md border bg-card animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <header className="flex items-center gap-2 border-b px-3 py-1.5">
            <TextIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            <h4 className="min-w-0 truncate text-sm font-medium">{c.title}</h4>
            <span className="ml-auto shrink-0 text-sm text-muted-foreground tabular-nums">{c.meta}</span>
          </header>
          <p className="px-3 py-2 text-sm leading-relaxed text-muted-foreground">{c.body}</p>
        </article>
      ))}
      <Button variant="outline" size="sm" className="self-start" asChild>
        <Link href={source.href}>
          {source.hrefLabel}
          <ArrowUpRightIcon data-icon="inline-end" />
        </Link>
      </Button>
    </div>
  );
}
