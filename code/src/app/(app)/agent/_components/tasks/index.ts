import { type LucideIcon, ListChecksIcon, MailIcon, MegaphoneIcon, MessageCircleIcon, MessageSquareReplyIcon } from "lucide-react";
import { INBOX_TASK } from "./inbox";
import { LEADS_TASK } from "./leads";
import { SOCIAL_TASK } from "./social";
import type { AutoKind, TaskDef, TaskKind } from "./types";

// Every task type of the agent, in one place: the start page's suggestions, the Recents icons, and which type a sentence
// asks for (mock: keywords, checked inbox → leads → social, outreach when none matches).

export const TASKS: Record<AutoKind, TaskDef> = { social: SOCIAL_TASK, inbox: INBOX_TASK, leads: LEADS_TASK };
export const taskDef = (kind: AutoKind) => TASKS[kind];

/** The task type a sentence asks for; null is email outreach (or a question). */
export function routeTask(text: string): AutoKind | null {
  for (const k of ["inbox", "leads", "social"] as const) if (TASKS[k].match(text)) return k;
  return null;
}

/** The small icon of each kind, in Recents and on the start page. `chat`: a question with no task behind it. */
export const KIND_ICON: Record<TaskKind | "chat", LucideIcon> = {
  outreach: MailIcon,
  social: MegaphoneIcon,
  inbox: MessageSquareReplyIcon,
  leads: ListChecksIcon,
  chat: MessageCircleIcon,
};

/** The start page's suggestions, one per feature: a click fills the composer with `fill`, never sends. */
export const TASK_SUGGESTIONS: { kind: TaskKind; label: string; fill: string }[] = [
  { kind: "outreach", label: "Find buyers and email them", fill: "New wall tiles to hotels in Da Nang" },
  { kind: "social", label: "Post this week's promo on social", fill: "Promote our new Ember mugs this week, 15% off" },
  { kind: "inbox", label: "Reply to new comments and messages", fill: "Reply to new comments and messages on my pages" },
  { kind: "leads", label: "Clean up my leads list", fill: "Clean up my leads list in Self-upload" },
];

/** The task a page's "Ask the agent" suggests first, opening /agent with its words (designer 2026-12-04). */
export function pageTask(pathname: string): { kind: TaskKind; label: string; fill: string } | null {
  const p = pathname.replace(/\/$/, "");
  if (p === "/social" || p === "/social/new")
    return { kind: "social", label: "Post this week's promo", fill: TASK_SUGGESTIONS[1].fill };
  if (p === "/social/inbox" || p === "/social/accounts")
    return { kind: "inbox", label: "Reply to new comments and messages", fill: TASK_SUGGESTIONS[2].fill };
  if (p === "/contacts" || p.startsWith("/contacts/") || p.startsWith("/companies"))
    return { kind: "leads", label: "Clean up my leads list", fill: TASK_SUGGESTIONS[3].fill };
  return null;
}
