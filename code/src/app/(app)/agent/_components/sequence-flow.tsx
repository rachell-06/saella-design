"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/saella/status-badge";
import { Badge } from "@/components/ui/badge";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { campaignStatus, emailList } from "./result-cards";
import { saveEmailWho, useEmailEdits } from "./email-edits";
import { type RunState, batchSize, n, resultsIn, target } from "./run-model";

/** Who a follow-up can go to: what the campaign can measure about each recipient. */
const CONDITIONS = ["Didn't open email 1", "Opened, didn't reply", "Clicked, didn't reply", "Didn't reply yet"];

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
  if (s.paused) return <StatusBadge status="paused" />;
  return <Badge variant="secondary">{resultsIn(s) ? "Goes out on its own" : "After email 1"}</Badge>;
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

export function SequenceFlow({
  s,
  selected,
  onSelect,
}: {
  s: RunState;
  /** The step picked (lit path, ring). */
  selected?: number | null;
  /** A node was clicked: it opens that email for editing. */
  onSelect: (step: number) => void;
}) {
  useEmailEdits(s.startedAt);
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
    // Three levels (designer 2026-12-02): which email and when (bold, the day at the right), its subject (muted), and
    // only once email 1 has gone out, a green "Sent". No icon tiles, no "Waiting for your OK" / "After email 1" badges.
    const when = day === null ? `Day 1 · ${n(batchSize(s, Math.max(1, s.batch)))} ${target(s)}` : `Day ${day}`;
    const sent = day === null && resultsIn(s);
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
        <span className="flex min-w-0 flex-1 flex-col gap-1 text-[15px]">
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-semibold">Email {i + 1}</span>
            <span className="shrink-0 text-sm text-subtle-foreground tabular-nums">{when}</span>
          </span>
          <span className="truncate text-muted-foreground">{e.subject}</span>
          {sent && <span className="text-sm font-medium text-success-soft-foreground">Sent</span>}
        </span>
      </Button>
    );
  };

  // The condition sits on the line as quiet text (no chip), the line passing behind its background; a click opens the
  // conditions the follow-up can have (designer 2026-12-02: editable here too). Measurable ones only, no free text.
  const cond = (id: NodeId, step: number, text: string) => (
    <span ref={ref(id)} className="relative max-w-full justify-self-center">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="group/cond h-7 max-w-full gap-1 bg-background px-2 text-sm font-normal text-subtle-foreground hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground"
            aria-label={`Email ${step + 1} goes to: ${text}. Change`}
          >
            <span className="truncate">{text}</span>
            <ChevronDownIcon aria-hidden className="size-3.5 opacity-0 transition-opacity group-hover/cond:opacity-100 group-data-[state=open]/cond:opacity-100" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="min-w-56">
          {/* Hierarchy by colour (designer 2026-12-02): the current condition in full ink with the brand check; the
              others muted until hovered. No label above them. */}
          <DropdownMenuRadioGroup value={text} onValueChange={(v) => saveEmailWho(s.startedAt, list[step].day, v)}>
            {CONDITIONS.map((c) => (
              <DropdownMenuRadioItem
                key={c}
                value={c}
                className="text-muted-foreground focus:text-foreground data-[state=checked]:font-medium data-[state=checked]:text-foreground [&_svg]:text-primary"
              >
                {c}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );

  return (
    <div
      ref={canvas}
      role="group"
      aria-label="How the emails go out"
      // The dotted canvas says this is a working area (designer 2026-12-02): the emails can be edited from here.
      className="relative overflow-hidden rounded-xl border bg-background bg-[radial-gradient(var(--border)_1px,transparent_1.25px)] bg-size-[18px_18px] bg-center px-6 py-6"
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
        {cond("c4", 1, list[1].who)}
        {cond("c8", 2, list[2].who)}
        {step(1, "d4")}
        {step(2, "d8")}
      </div>
    </div>
  );
}
