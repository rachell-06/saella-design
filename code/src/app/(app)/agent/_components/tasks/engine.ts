import type { ChoiceOption } from "../choice-card";
import { type Entry, type RunState, push } from "../run-model";
import { taskDef } from ".";
import type { AutoKind, ItemState, TaskDraft, TaskState } from "./types";

// The engine every task type but outreach runs on (designer 2026-12-04), as plain state and pure helpers like
// run-model.ts: the hook only ticks (use-agent-run). Plan → Start → steps → Review (the only gate) → items one by one,
// a failed one retried on its own → done. A typed change at the Plan or the Review brings the card back under the
// agent's "Done: …", the old one folded.

/** The pace of each phase: readable, the way the outreach run counts. */
const THINK_MS = 650;
const STEP_MS = 1100;
const ITEM_MS = 750;
/** About how long the whole execution plays (each item takes two ticks). */
const EXEC_MS = 6000;

type Of<K extends Entry["t"]> = Extract<Entry, { t: K }>;
const lastOf = <K extends Entry["t"]>(s: RunState, t: K) => s.feed.findLast((e): e is Of<K> => e.t === t);
const patch = <K extends Entry["t"]>(s: RunState, id: number, f: (e: Of<K>) => Of<K>): RunState => ({
  ...s,
  feed: s.feed.map((e) => (e.id === id ? f(e as Of<K>) : e)),
});
const withTask = (s: RunState, t: Partial<TaskState>): RunState => ({ ...s, task: { ...s.task!, ...t } });
const say = (s: RunState, text: string) => push(s, { t: "say", text });

/** The task is doing something on its own (Stop shows on the composer). */
export const taskBusy = (t: TaskState | null) => !!t && !t.stopped && (t.phase === "think" || t.phase === "steps" || t.phase === "exec");
/** The task waits at a card for the user. */
export const taskWaits = (t: TaskState | null) => !!t && !t.ask && (t.phase === "plan" || t.phase === "review");

/** Reads the ask, then plans: the think log, then the Plan. */
function think(s: RunState, kind: AutoKind, text: string): RunState {
  const def = taskDef(kind);
  const draft = def.begin(text);
  const st: RunState = { ...s, ask: null, task: { kind, draft, phase: "think", stopped: false } };
  return push(st, { t: "tthink", steps: def.thinkSteps(draft), result: "Plan ready", step: 0 });
}

/** A new task from the user's sentence: one question when it is too thin to plan from, else straight to the Plan. */
export function beginTask(s: RunState, kind: AutoKind, text: string): RunState {
  const st = push({ ...s, mode: "run", startedAt: s.startedAt || Date.now() }, { t: "user", text });
  const q = taskDef(kind).clarify?.(text);
  if (q) return { ...say({ ...st, task: { kind, draft: taskDef(kind).begin(text), phase: "plan", stopped: false, ask: q.options } }, q.say), ask: "task" };
  return think(st, kind, text);
}

/** A task started from its own screen (Social › Inbox's "Let Saella reply"): the click said what to do on what, so no
 *  Plan: the steps run at once, then the Review, still the only gate. `said`: the click in the user's words. */
export function runTaskNow(s: RunState, said: string, draft: TaskDraft): RunState {
  const st = push({ ...s, mode: "run", startedAt: s.startedAt || Date.now() }, { t: "user", text: said });
  return push({ ...st, ask: null, task: { kind: draft.kind, draft, phase: "steps", stopped: false } }, { t: "tsteps", step: 0 });
}

/** The clarifying question answered: a pick (its full ask) or typed words added to the first sentence. */
export function answerTask(s: RunState, o: ChoiceOption | string): RunState {
  if (!s.task) return s;
  const first = s.feed.findLast((e) => e.t === "user");
  const typed = typeof o === "string";
  const st = push(s, typed ? { t: "user", text: o } : { t: "picked", text: o.title });
  const text = typed ? `${first?.t === "user" ? first.text : ""} ${o}`.trim() : o.value;
  return think({ ...st, task: { ...s.task, ask: undefined } }, s.task.kind, text);
}

/** "Start": the Plan is decided, the steps run. */
export function startTask(s: RunState, said = "Start"): RunState {
  const plan = lastOf(s, "tplan");
  if (!s.task || s.task.phase !== "plan" || !plan || plan.outcome || !taskDef(s.task.kind).canStart(s.task.draft)) return s;
  const st = patch<"tplan">(s, plan.id, (e) => ({ ...e, outcome: "ok" }));
  return push(withTask(push(st, { t: "user", text: said }), { phase: "steps", stopped: false }), { t: "tsteps", step: 0 });
}

/** The Review's click: what passed goes out now (item by item) or is scheduled. Everything that read the live draft
 *  keeps it as it was sent. */
export function goTask(s: RunState, said?: string): RunState {
  const t = s.task;
  const review = lastOf(s, "treview");
  if (!t || t.phase !== "review" || !review || review.outcome) return s;
  const def = taskDef(t.kind);
  const d = t.draft;
  if (!def.canGo(d)) return s;
  const items = def.items(d);
  const when = def.later?.(d);
  const states = Object.fromEntries(items.map((x) => [x.id, when ? "done" : "queued"])) as Record<string, ItemState>;
  let st = push(s, { t: "user", text: said ?? def.goLabel(d) });
  st = {
    ...st,
    feed: st.feed.map((e) =>
      e.id === review.id && e.t === "treview" ? { ...e, outcome: "sent" as const, snap: d } : e.t === "tsteps" && !e.snap ? { ...e, snap: d } : e
    ),
  };
  return push(withTask(st, { phase: when ? "done" : "exec", stopped: false }), {
    t: "texec",
    snap: d,
    items,
    states,
    retrying: [],
    when,
    fail: when ? undefined : def.failsOnce?.(items),
  });
}

/** Retry one failed item, alone. */
export function retryItem(s: RunState, entry: number, item: string): RunState {
  const e = s.feed.find((x) => x.id === entry);
  if (e?.t !== "texec" || e.states[item] !== "failed") return s;
  return withTask(patch<"texec">(s, entry, (x) => ({ ...x, states: { ...x.states, [item]: "running" }, retrying: [...x.retrying, item] })), {
    phase: "exec",
  });
}

/** A change typed at the Plan or the Review. */
export function changeTask(s: RunState, text: string): RunState {
  const t = s.task!;
  const def = taskDef(t.kind);
  const at = t.phase === "plan" ? "plan" : "review";
  const st = push(s, { t: "user", text });
  const r = def.change(text, t.draft);
  if (!r) return say(st, def.changeHelp[at]);
  if ("refuse" in r) return say(st, r.refuse);
  const next = withTask(st, { draft: r.next });
  if (at === "plan") {
    const plan = lastOf(next, "tplan")!;
    return push(patch<"tplan">(next, plan.id, (e) => ({ ...e, outcome: "changed" })), { t: "say", text: `Done: ${r.said}. Here's the plan now.` }, { t: "tplan", snap: r.next });
  }
  const review = lastOf(next, "treview")!;
  return push(
    patch<"treview">(next, review.id, (e) => ({ ...e, outcome: "changed", snap: t.draft })),
    { t: "say", text: `Done: ${r.said}. ${def.reviewSay(r.next)}` },
    { t: "treview" }
  );
}

/** A change made in the Preview modal (a page left out, a reply edited, a pair kept apart). */
export const updateDraft = (s: RunState, f: (d: TaskDraft) => TaskDraft): RunState => (s.task ? withTask(s, { draft: f(s.task.draft) }) : s);

export function stopTask(s: RunState): RunState {
  const t = s.task;
  if (!taskBusy(t)) return s;
  const feed = s.feed.map((e) =>
    (e.t === "tthink" || e.t === "tsteps") && !e.doneAt ? { ...e, stopped: true } : e
  );
  const st = withTask({ ...s, feed }, { stopped: true });
  if (t!.phase === "think") return say(st, "Stopped. Nothing was done. Press Continue when you're ready.");
  if (t!.phase === "exec") {
    const x = lastOf(st, "texec")!;
    const sent = x.items.filter((i) => x.states[i.id] === "done").length;
    return say(st, `Stopped: ${sent} done, ${x.items.length - sent} not yet. Press Continue and I'll do the rest.`);
  }
  return say(st, "Stopped. Nothing has gone out. Press Continue when you're ready.");
}

/** Continue after Stop: the live log moves to the end of the thread, under the "Stopped" words. */
export function resumeTask(s: RunState): RunState {
  const t = s.task;
  if (!t?.stopped) return s;
  const i = s.feed.findLastIndex((e) => e.t === "tthink" || e.t === "tsteps" || e.t === "texec");
  const line = s.feed[i];
  const live = line && line.t !== "texec" ? { ...line, stopped: false } : line;
  return withTask({ ...s, feed: line ? [...s.feed.filter((_, j) => j !== i), live as Entry] : s.feed }, { stopped: false });
}

/** The wait before the task's next tick. */
export function taskTickMs(s: RunState) {
  const t = s.task;
  if (!t) return 0;
  if (t.phase === "think") return THINK_MS;
  if (t.phase === "steps") return STEP_MS;
  // Many items (38 merges) go faster, so the whole run takes a few seconds.
  const n = lastOf(s, "texec")?.items.length ?? 1;
  return Math.max(80, Math.min(ITEM_MS, EXEC_MS / (2 * n)));
}

/** One tick of the task: the next step of the log, or the next item of the execution. */
export function taskTick(s: RunState): RunState {
  const t = s.task;
  if (!taskBusy(t)) return s;
  const def = taskDef(t!.kind);
  if (t!.phase === "think") {
    const e = lastOf(s, "tthink")!;
    if (e.step + 1 < e.steps.length) return patch<"tthink">(s, e.id, (x) => ({ ...x, step: x.step + 1 }));
    const done = patch<"tthink">(s, e.id, (x) => ({ ...x, step: x.steps.length, doneAt: Date.now() }));
    return push(withTask(done, { phase: "plan" }), { t: "say", text: def.planSay(t!.draft) }, { t: "tplan", snap: t!.draft });
  }
  if (t!.phase === "steps") {
    const e = lastOf(s, "tsteps")!;
    const n = def.steps(t!.draft, { live: false, update: () => {} }).length;
    if (e.step + 1 < n) return patch<"tsteps">(s, e.id, (x) => ({ ...x, step: x.step + 1 }));
    const done = patch<"tsteps">(s, e.id, (x) => ({ ...x, step: n, doneAt: Date.now() }));
    return push(withTask(done, { phase: "review" }), { t: "say", text: def.reviewSay(t!.draft) }, { t: "treview" });
  }
  // exec: a retried item lands; else the running item lands (the one meant to fail fails once); else the next starts.
  const e = lastOf(s, "texec")!;
  const retried = e.retrying[0];
  const running = e.items.find((x) => e.states[x.id] === "running" && !e.retrying.includes(x.id));
  const next = e.items.find((x) => e.states[x.id] === "queued");
  const st = retried
    ? patch<"texec">(s, e.id, (x) => ({ ...x, states: { ...x.states, [retried]: "done" }, retrying: x.retrying.slice(1) }))
    : running
      ? patch<"texec">(s, e.id, (x) => ({ ...x, states: { ...x.states, [running.id]: running.id === x.fail ? "failed" : "done" } }))
      : next
        ? patch<"texec">(s, e.id, (x) => ({ ...x, states: { ...x.states, [next.id]: "running" } }))
        : s;
  // Nothing left to do (a failed item waits for its Retry): the task is done, Stop goes.
  const x = lastOf(st, "texec")!;
  const left = x.retrying.length || x.items.some((i) => x.states[i.id] === "queued" || x.states[i.id] === "running");
  return left ? st : withTask(st, { phase: "done" });
}

/** What moves the tick timer on: the live log's position. */
export function taskKey(s: RunState) {
  const t = s.task;
  if (!t) return "";
  const e = s.feed.findLast((x) => x.t === "tthink" || x.t === "tsteps" || x.t === "texec");
  const pos = !e ? "" : e.t === "texec" ? JSON.stringify(e.states) + e.retrying.join() : `${e.id}:${e.step}`;
  return `${t.phase}:${t.stopped}:${pos}`;
}
