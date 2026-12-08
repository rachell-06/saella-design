"use client";

import { taskDef } from "./tasks";
import type { TaskDraft } from "./tasks/types";
import type { AgentRun } from "./use-agent-run";

/**
 * A view of a social, inbox or leads task in the result modal (`task:<view>:<entry id>`, thread-parts openTaskView).
 * The card it came from says which draft it shows: the Plan's own copy, the live draft while it can still change
 * (editable: a page left out, a reply edited, a pair kept apart), or the draft as it went out.
 */
export function TaskDetail({ card, run }: { card: `task:${string}`; run: AgentRun }) {
  const [, view, id] = card.split(":");
  const t = run.s.task;
  const e = run.s.feed.find((x) => x.id === Number(id));
  if (!t || !e) return null;
  let d: TaskDraft = t.draft;
  let editable = false;
  if (e.t === "tplan") d = e.snap;
  else if (e.t === "tsteps") [d, editable] = e.snap ? [e.snap, false] : [t.draft, true];
  else if (e.t === "treview") [d, editable] = e.outcome ? [e.snap ?? t.draft, false] : [t.draft, true];
  else if (e.t === "texec") d = e.snap;
  else return null;
  const { View } = taskDef(d.kind);
  return (
    <View
      view={view}
      d={d}
      editable={editable}
      update={run.updateTask}
      exec={e.t === "texec" ? { items: e.items, states: e.states, when: e.when } : undefined}
    />
  );
}
