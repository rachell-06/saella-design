"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { MailIcon } from "lucide-react";
import { StatusBadge } from "@/components/saella/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FOLLOW_UP_AT } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { useShowCard } from "./gate-card";
import { campaignStatus, emailList } from "./result-cards";
import { type FollowDay, type RunState, followAudience, n, recipients, resultsIn } from "./run-model";

// The 3-email sequence as a flowchart, after Beautiful UI's Flowchart (MIT): the emails are nodes on a dotted canvas,
// joined by measured curves. It branches the way the sequence really works: Day 1 goes to every hotel; Day 4 only to
// those who didn't open it, Day 8 only to those who opened but didn't click (emailsFor). Nodes stay neutral; the only
// colour is the state badge from the tokens. In the detail panel only (the thread lists the emails as plain rows since
// 2026-12-02): a node lights its path and scrolls to the email below. Not taken: dragging nodes and the condition
// dropdowns: the sequence is fixed here, and a canvas that moves would read as editable.

/** Where Day 1 stands: the send's own status, or the approval it waits for. */
export function day1State(s: RunState): React.ReactNode {
  if (s.gate) {
    const cs = campaignStatus(s);
    return <StatusBadge status={cs.status} label={cs.label} />;
  }
  if (s.campaign) return <Badge variant="outline">Waiting for your OK</Badge>;
  return null;
}

/** Each follow-up has its own OK, proposed once Day 1's results are in. */
export function followState(s: RunState, day: FollowDay): React.ReactNode {
  const fu = s.fu[day];
  if (fu === "ask") return <Badge variant="outline">Waiting for your OK</Badge>;
  if (fu === "yes") return <Badge variant="success">{s.fuEdit[day] ? "Approved · edited" : "Approved"}</Badge>;
  if (fu === "skip") return <Badge variant="secondary">Skipped</Badge>;
  return <Badge variant="secondary">Proposed after Day 1 results</Badge>;
}

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Tells an open Emails panel to show a step. */
export const STEP_EVENT = "saella:sequence-step";

/** A step to scroll to when the panel opens from an email row in the thread. */
let pendingStep: number | null = null;
export function takePendingStep() {
  const k = pendingStep;
  pendingStep = null;
  return k;
}

type NodeId = "d1" | "c4" | "c8" | "d4" | "d8";
const EDGES: [NodeId, NodeId][] = [
  ["d1", "c4"],
  ["d1", "c8"],
  ["c4", "d4"],
  ["c8", "d8"],
];
/** The nodes on each step's path, to light the curves leading to it. */
const PATH: Record<number, NodeId[]> = { 0: ["d1"], 1: ["d1", "c4", "d4"], 2: ["d1", "c8", "d8"] };

/** Opens the Emails panel on one email (an email row in the thread): the panel picks it up on opening, or at once when
 *  it's already open. */
export function useOpenStep() {
  const show = useShowCard();
  return (i: number) => {
    pendingStep = i;
    show("emails");
    window.dispatchEvent(new CustomEvent(STEP_EVENT, { detail: i }));
  };
}

export function SequenceFlow({
  s,
  selected,
  onSelect,
}: {
  s: RunState;
  /** The step picked (lit path, ring). */
  selected?: number | null;
  /** A node was clicked. */
  onSelect: (step: number) => void;
}) {
  const list = emailList(s);
  const canvas = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<NodeId, HTMLElement>());
  const [paths, setPaths] = useState<{ key: string; d: string; to: NodeId }[]>([]);
  const [hover, setHover] = useState<number | null>(null);

  // The curves follow the nodes: measured after layout and again whenever the canvas or a node resizes.
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const at = (id: NodeId) => nodes.current.get(id)?.getBoundingClientRect();
      setPaths(
        EDGES.flatMap(([a, b]) => {
          const ra = at(a);
          const rb = at(b);
          if (!ra || !rb) return [];
          const x1 = ra.left + ra.width / 2 - box.left;
          const y1 = ra.bottom - box.top;
          const x2 = rb.left + rb.width / 2 - box.left;
          const y2 = rb.top - box.top;
          const k = Math.min(Math.max((y2 - y1) * 0.55, 12), 64);
          return [{ key: `${a}-${b}`, to: b, d: `M ${x1} ${y1} C ${x1} ${y1 + k}, ${x2} ${y2 - k}, ${x2} ${y2}` }];
        })
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    nodes.current.forEach((node) => ro.observe(node));
    return () => ro.disconnect();
  }, []);

  const ref = (id: NodeId) => (node: HTMLElement | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  };
  const lit = PATH[hover ?? selected ?? -1] ?? [];
  const sent = s.gate === "now";
  const results = resultsIn(s);

  const step = (i: number, id: NodeId) => {
    const e = list[i];
    const day = i === 0 ? null : ((i === 1 ? 4 : 8) as FollowDay);
    // Who it reaches and when, from the run (counts only once Day 1's results are in; dates only once it's sent).
    const meta =
      day === null
        ? `To ${n(recipients(s))} hotels`
        : [results && `${n(followAudience(s, day))} hotels`, sent && `${FOLLOW_UP_AT[day].date}, ${FOLLOW_UP_AT[day].time}`].filter(Boolean).join(" · ");
    const state = day === null ? day1State(s) : followState(s, day);
    const on = selected === i;
    return (
      <Button
        ref={ref(id)}
        variant="outline"
        aria-pressed={on}
        onClick={() => onSelect(i)}
        onMouseEnter={() => setHover(i)}
        onMouseLeave={() => setHover(null)}
        onFocus={() => setHover(i)}
        onBlur={() => setHover(null)}
        className={cn(
          // A node, not a pill: Button for its focus and keys, reshaped as the canvas card (neutral, hairline).
          "relative h-auto w-full min-w-0 items-start justify-start gap-2.5 rounded-lg bg-card text-left font-normal whitespace-normal transition-[border-color,box-shadow] duration-150 ease-standard hover:border-foreground/25 hover:bg-card hover:text-foreground aria-pressed:bg-card motion-reduce:transition-none",
          "p-3",
          on && "border-foreground/40 ring-1 ring-foreground/40"
        )}
      >
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-md border text-muted-foreground">
          <MailIcon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
          <span className="font-medium">{day === null ? "Day 1" : `Day ${day} follow-up`}</span>
          <span className="truncate text-muted-foreground">{e.subject}</span>
          {(meta || state) && (
            <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground tabular-nums">
              {meta && <span>{meta}</span>}
              {state}
            </span>
          )}
        </span>
      </Button>
    );
  };

  const cond = (id: NodeId, text: string) => (
    <span
      ref={ref(id)}
      className="relative inline-flex h-7 max-w-full items-center gap-1 justify-self-center truncate rounded-full border bg-card px-2.5 text-sm text-muted-foreground"
    >
      If <span className="truncate font-medium text-foreground">{text}</span>
    </span>
  );

  return (
    <div
      ref={canvas}
      role="group"
      aria-label="How the emails go out"
      className="relative overflow-hidden rounded-lg border bg-background bg-[radial-gradient(var(--border)_1px,transparent_1.25px)] bg-size-[18px_18px] bg-center px-6 py-6"
    >
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
        {paths.map((p) => (
          <path
            key={p.key}
            d={p.d}
            fill="none"
            stroke={lit.includes(p.to) ? "var(--muted-foreground)" : "var(--border)"}
            strokeWidth={lit.includes(p.to) ? 1.5 : 1.25}
            className="transition-[stroke] duration-150 motion-reduce:transition-none"
          />
        ))}
      </svg>
      <div className="relative mx-auto grid max-w-2xl grid-cols-2 items-start gap-x-6 gap-y-6">
        {/* More room under Day 1, where the curves branch. */}
        <div className="col-span-2 mb-8 w-[calc(50%-0.75rem)] justify-self-center">{step(0, "d1")}</div>
        {cond("c4", lower(list[1].who))}
        {cond("c8", lower(list[2].who))}
        {step(1, "d4")}
        {step(2, "d8")}
      </div>
    </div>
  );
}
