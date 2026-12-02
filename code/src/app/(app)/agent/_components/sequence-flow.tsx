"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { MailIcon } from "lucide-react";
import { StatusBadge } from "@/components/saella/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { campaignStatus, emailList } from "./result-cards";
import { type RunState, batchSize, n, resultsIn } from "./run-model";

// The 3-email sequence as a flowchart, after Beautiful UI's Flowchart (MIT): the emails are nodes on a dotted canvas,
// joined by measured curves. It branches the way the sequence really works: Day 1 goes to every hotel; Day 4 only to
// those who didn't open it, Day 8 only to those who opened but didn't click (emailsFor). Nodes stay neutral; the only
// colour is the state badge from the tokens. In the result modal only (the thread lists the emails as plain rows since
// 2026-12-02): a node lights its path and scrolls to the email below. Not taken: dragging nodes and the condition
// dropdowns: the sequence is fixed here, and a canvas that moves would read as editable.

/** Where email 1 stands: the send's own status, or the review it waits for. */
export function day1State(s: RunState): React.ReactNode {
  if (!s.campaign) return null;
  const cs = campaignStatus(s);
  return cs.label ? <Badge variant="outline">{cs.label}</Badge> : <StatusBadge status={cs.status} />;
}

/** Emails 2 and 3 go out on the plan's rhythm with no further OK (storyboard 2026-12-02). */
export function followState(s: RunState): React.ReactNode {
  return <Badge variant="secondary">{resultsIn(s) ? "Goes out on its own" : "After email 1"}</Badge>;
}

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);


type NodeId = "d1" | "c4" | "c8" | "d4" | "d8";
const EDGES: [NodeId, NodeId][] = [
  ["d1", "c4"],
  ["d1", "c8"],
  ["c4", "d4"],
  ["c8", "d8"],
];
/** The nodes on each step's path, to light the curves leading to it. */
const PATH: Record<number, NodeId[]> = { 0: ["d1"], 1: ["d1", "c4", "d4"], 2: ["d1", "c8", "d8"] };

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

  const step = (i: number, id: NodeId) => {
    const e = list[i];
    const day = i === 0 ? null : i === 1 ? 4 : 8;
    // Who it reaches and when: email 1 to the batch, the follow-ups by what each hotel did with it.
    const meta = day === null ? `To ${n(batchSize(s, Math.max(1, s.batch)))} hotels` : `${e.wait} days later`;
    const state = day === null ? day1State(s) : followState(s);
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
          <span className="font-medium">{day === null ? "Email 1" : `Email ${i + 1} · Day ${day}`}</span>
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
