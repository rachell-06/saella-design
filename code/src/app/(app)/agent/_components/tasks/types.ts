import type { LucideIcon } from "lucide-react";
import type { ChoiceOption } from "../choice-card";
import type { GateAction } from "../plain-yes";
import type { InboxDraft } from "./inbox-data";
import type { LeadsDraft } from "./leads-data";
import type { SocialDraft } from "./social-flow";

// One agent for every Saella feature (designer 2026-12-04): each task type runs the same shape, fed with its own rows
// and steps: one sentence + the Plan → Start → the step log → the Review (the only gate before anything external
// happens) → progress per item, Retry only on the failed ones → a result line that opens the Results modal. Email
// outreach keeps its own richer run (run-model.ts) on the same thread parts; the other types are described here and
// played by one engine (engine.ts).

/** Every kind of task the agent runs. `chat`: a past question with no task behind it (Recents only). */
export type TaskKind = "outreach" | "social" | "inbox" | "leads";
/** The kinds played by the shared engine (outreach has its own run). */
export type AutoKind = Exclude<TaskKind, "outreach">;

export type TaskDraft = SocialDraft | InboxDraft | LeadsDraft;

/** Where a task stands: reading the ask, waiting at the Plan, running its steps, waiting at the Review, carrying it
 *  out item by item, or done. */
export type TaskPhase = "think" | "plan" | "steps" | "review" | "exec" | "done";

export type TaskState = {
  kind: AutoKind;
  /** The task as planned, then as changed by the user (typed, or in the Preview modal). */
  draft: TaskDraft;
  phase: TaskPhase;
  stopped: boolean;
  /** Parts of the first sentence this task can't do, named once with the Plan. */
  missed?: string[];
  /** The one clarifying question, while open: its options (quick-reply pills under the agent's words). */
  ask?: ChoiceOption[];
};

/** One thing the execution acts on: a page to publish to, a reply to send, a pair to merge. */
export type ExecItem = { id: string; name: string; sub?: string };
export type ItemState = "queued" | "running" | "done" | "failed";

/** A Plan row: label and value; `open` puts a "See list" chip after it that opens a view in the modal. */
export type PlanRow = { k: string; v: string; open?: string };

/** A step of the log, as it reads while running and once done; `open`: its Details view; `warns`: what the step
 *  found that needs the user (shown as rows under it, each with its fix). */
export type StepDef = { run: string; done: string; open?: string; warns?: { text: string; fix?: React.ReactNode }[] };

/** What a task type tells the engine and the thread parts. Pure text and numbers, except the views (React). */
export type TaskDef = {
  kind: AutoKind;
  icon: LucideIcon;
  /** Does this sentence ask for this kind of task? (Mock: keywords, no NLU.) */
  match: (text: string) => boolean;
  /** Too little to plan from: the one question and its answers (each answer's `value` is the full ask). */
  clarify?: (text: string) => { say: string; options: ChoiceOption[] } | null;
  begin: (text: string) => TaskDraft;
  title: (d: TaskDraft) => string;
  thinkSteps: (d: TaskDraft) => string[];
  planSay: (d: TaskDraft) => string;
  planRows: (d: TaskDraft) => PlanRow[];
  /** The Plan's box once decided: "3 pages · Wed 9:00 AM". */
  planMeta: (d: TaskDraft) => string;
  canStart: (d: TaskDraft) => boolean;
  /** Credits Start takes, the ones its Cost row names (use-agent-run.ts charges them, once); none: free. */
  cost?: (d: TaskDraft) => number;
  /** The composer's hint while the Plan, then the Review, wait: what can be typed to change it. A function when the
   *  example depends on the task (the inbox names only networks it holds). */
  planHint: string | ((d: TaskDraft) => string);
  reviewHint: string | ((d: TaskDraft) => string);
  /** What the agent says when a typed change isn't one it can make. */
  changeHelp: { plan: string; review: string };
  /** Words about things this task does; a part of the user's sentence without them, that `change` can't make either, is
   *  named as not done (engine.ts missedIn). */
  knows: RegExp;
  change: (text: string, d: TaskDraft) => { next: TaskDraft; said: string } | { refuse: string } | null;
  /** The steps after Start. `live`: the draft can still change (the fix buttons show and use `update`). */
  steps: (d: TaskDraft, ctx: StepCtx) => StepDef[];
  reviewSay: (d: TaskDraft) => string;
  reviewMeta: (d: TaskDraft) => string;
  /** The Review's one solid button ("Publish now", "Send 8 replies", "Merge 38"); off when nothing can go. */
  goLabel: (d: TaskDraft) => string;
  canGo: (d: TaskDraft) => boolean;
  /** What the button does, for a typed yes (plain-yes.ts): its verbs. */
  goAction: (d: TaskDraft) => GateAction;
  /** Said when typed words don't approve the Review: "Nothing is sent yet." */
  held: string;
  /** Looks at the items again just before they go (Send, Continue, Retry): the ones that changed meanwhile (a comment
   *  answered by hand, a page disconnected, a contact deleted) are left out of the draft; `said` tells the user. */
  recheck?: (d: TaskDraft, ids: string[]) => { gone: string[]; next: TaskDraft; said: string } | null;
  /** Why Start / the Review's button is off, in its tooltip (PATTERNS 9.12: never a silent disabled button). ≤10 words. */
  blocked: { start: string; go: string };
  /** The Review's second button, which opens the modal ("See drafts"); "Preview" when not given. */
  previewLabel?: string;
  /** A quiet extra step in the Review, after its two buttons (Inbox: "Mark 4 as no reply needed", designer 2026-12-08). */
  ReviewExtra?: React.ComponentType<{ d: TaskDraft }>;
  /** The decided Review's box: "Post · 3 pages · published"; while it goes, or stopped part way: "1 of 3 pages published". */
  sentTitle: string;
  sentMeta: (d: TaskDraft, done: number, total: number) => string;
  sentIcon: LucideIcon;
  /** Set when the task goes out later (a scheduled post): no per-item progress, one "Scheduled" line. */
  later?: (d: TaskDraft) => string | undefined;
  items: (d: TaskDraft) => ExecItem[];
  /** The item that fails once (the mock's network error), so Retry shows. */
  failsOnce?: (items: ExecItem[]) => string | undefined;
  /** "Publishing", "Sending", "Merging": the progress line's verb. */
  execVerb: string;
  execHint: string;
  /** Why an item failed, after its name: "Facebook didn't respond". */
  failWhy: (item: ExecItem) => string;
  /** The result line: "Live on 2 of 3 pages", "Sent 8 replies". */
  result: (done: number, total: number, d: TaskDraft) => string;
  /** Renders a view in the result modal. */
  View: React.ComponentType<TaskViewProps>;
};

export type StepCtx = { live: boolean; update: (f: (d: TaskDraft) => TaskDraft) => void };

export type TaskViewProps = {
  view: string;
  d: TaskDraft;
  /** The draft can still change (before the Review is decided). */
  editable: boolean;
  update: (f: (d: TaskDraft) => TaskDraft) => void;
  /** The execution, for the Results view. */
  exec?: { items: ExecItem[]; states: Record<string, ItemState>; when?: string };
};
