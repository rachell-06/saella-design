"use client";

import { useEffect, useRef } from "react";
import { XIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { closeAgentDetail, useWorkFocus } from "@/lib/mock/agent-status";
import { SourceList } from "./context-cards";
import { type Entry, type RunState, workTools } from "./run-model";
import type { AgentRun } from "./use-agent-run";
import { WORK_ICON, WorkSteps, doneLabel, workIsLive } from "./work-log";

// The steps and sources of the agent's work, in the detail panel beside the chat (Grok's "Thoughts" panel, designer
// 2026-12-02): the work line in the thread ("Searched for 8s ›") opens it on the steps, the sources button under the
// agent's answer ("2 sources") on the Sources section. Live while the work runs. × or Esc closes it.

type Work = Extract<Entry, { t: "work" }>;

/** The sources of these pieces of work, each once, in the order they were used. */
export function sourcesOf(works: Work[], s: RunState) {
  return [...new Set(works.flatMap((w) => workTools(s, w.key)))];
}

export function WorkPanel({ run, lead }: { run: AgentRun; lead?: React.ReactNode }) {
  const { s } = run;
  const focus = useWorkFocus();
  const works = s.feed.filter((e): e is Work => e.t === "work" && focus.ids.includes(e.id) && (!!e.result || workIsLive(e, s)));
  const tools = sourcesOf(works.filter((w) => w.result), s);
  const sourcesRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || document.querySelector("[role=dialog]")) return;
      closeAgentDetail();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Opened from the sources button: show that section; from the work line: the top.
  useEffect(() => {
    if (focus.section === "sources") sourcesRef.current?.scrollIntoView({ block: "start" });
    else bodyRef.current?.scrollTo({ top: 0 });
  }, [focus.n, focus.section]);

  return (
    <section aria-label="Steps and sources" className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        {lead}
        <h2 className="min-w-0 flex-1 truncate pl-1 text-sm font-medium">Steps</h2>
        <Hint label="Close">
          <Button variant="ghost" size="icon-sm" className="text-subtle-foreground" aria-label="Close steps" onClick={closeAgentDetail}>
            <XIcon />
          </Button>
        </Hint>
      </header>
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex w-full flex-col gap-7 px-6 py-5">
          <section aria-label="Steps" className="flex flex-col gap-6">
            {works.map((w) => {
              const Icon = WORK_ICON[w.key];
              return (
                <div key={w.id} className="flex flex-col gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                    <Icon aria-hidden className="size-4 shrink-0 text-subtle-foreground" />
                    {w.result ? doneLabel(w) : "Working"}
                  </h3>
                  <WorkSteps e={w} s={s} />
                </div>
              );
            })}
          </section>
          {tools.length > 0 && (
            <section ref={sourcesRef} aria-label="Sources" className="flex scroll-mt-6 flex-col gap-2">
              <h3 className="text-sm font-semibold">Sources</h3>
              <SourceList tools={tools} s={s} />
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
