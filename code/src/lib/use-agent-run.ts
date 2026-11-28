"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { AgentStep } from "@/components/saella/agent-steps";
import { setLiveRun } from "@/lib/mock/agent-status";

// One agent run inside a screen (PATTERNS 9.20): steps run one after another, each shown while it runs and ticked when
// done; a step marked `gate` waits for the user's OK first (anything that spends credits or changes data). Stop ends
// the run at once: the running step's work never happens, nothing after it starts.
// Mock: each step's work runs at the end of its fixed duration (deterministic timers). Backend: steps are the
// agent's tool calls streamed over SSE (PRD-03 AC-AG-S-02).
// A run started with a `name` shows on the sidebar under the Agent button while it works or waits for an OK
// (lib/mock/agent-status.ts), linking back to the tab it runs on.

export type RunStep = {
  title: string;
  ms: number;
  /** Wait for approve() before this step starts. */
  gate?: boolean;
  /** The step's work, at the end of the step. Return false when it couldn't be done: the run fails there. */
  run?: () => void | boolean;
};

export type RunPhase = "idle" | "running" | "waiting" | "done" | "stopped" | "failed";

export function useAgentRun() {
  const [meta, setMeta] = useState<{ title: string; duration: string }[]>([]);
  const [statuses, setStatuses] = useState<AgentStep["status"][]>([]);
  const [phase, setPhase] = useState<RunPhase>("idle");
  const [index, setIndex] = useState(0);
  const defs = useRef<RunStep[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const indexRef = useRef(0);
  const id = useId();
  const [live, setLive] = useState<{ name: string; href: string } | null>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  // The sidebar lists the run while it is live; done, stopped, failed or gone (left the tab) takes it off.
  const liveState = phase === "running" ? "working" : phase === "waiting" ? "needs-you" : null;
  useEffect(() => {
    setLiveRun(id, live && liveState ? { title: live.name, href: live.href, state: liveState } : null);
  }, [id, live, liveState]);
  useEffect(() => () => setLiveRun(id, null), [id]);

  const mark = (i: number, status: AgentStep["status"]) => setStatuses((s) => s.map((x, j) => (j === i ? status : x)));

  const runFrom = useCallback(function step(i: number) {
    const list = defs.current;
    indexRef.current = i;
    setIndex(i);
    if (i >= list.length) return setPhase("done");
    setPhase("running");
    mark(i, "running");
    timer.current = window.setTimeout(() => {
      if (list[i].run?.() === false) {
        mark(i, "error");
        return setPhase("failed");
      }
      mark(i, "done");
      if (list[i + 1]?.gate) {
        indexRef.current = i + 1;
        setIndex(i + 1);
        return setPhase("waiting");
      }
      step(i + 1);
    }, list[i].ms);
  }, []);

  /** `name`: the task as the sidebar row reads it ("Email the selected companies"); no name, no row. */
  const start = useCallback(
    (steps: RunStep[], name?: string) => {
      window.clearTimeout(timer.current);
      setLive(name ? { name, href: window.location.pathname } : null);
      defs.current = steps;
      setMeta(steps.map((s) => ({ title: s.title, duration: `${(s.ms / 1000).toFixed(1)}s` })));
      setStatuses(steps.map(() => "pending"));
      if (steps[0]?.gate) {
        indexRef.current = 0;
        setIndex(0);
        setPhase("waiting");
      } else runFrom(0);
    },
    [runFrom]
  );

  /** The user said yes to the waiting step. */
  const approve = useCallback(() => runFrom(indexRef.current), [runFrom]);

  /** Nothing past the current step happens; the current step's own work is dropped. */
  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    setStatuses((s) => s.map((x) => (x === "running" ? "pending" : x)));
    setPhase("stopped");
  }, []);

  const reset = useCallback(() => {
    window.clearTimeout(timer.current);
    defs.current = [];
    setMeta([]);
    setStatuses([]);
    setPhase("idle");
  }, []);

  const steps: AgentStep[] = meta.map((m, i) => {
    const status = statuses[i] ?? "pending";
    return { title: m.title, status, duration: status === "done" ? m.duration : undefined };
  });
  return { steps, phase, index, start, approve, stop, reset, active: phase !== "idle" };
}
