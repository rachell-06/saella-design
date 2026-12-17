import { isFreeQuestion, isOutreach } from "./brief";
import { isAsking } from "./plain-yes";
import { type Entry, type RunState, areaOf, inArea, n, replyList, resultsIn, stats, target } from "./run-model";
import { routeTask, taskDef } from "./tasks";

// A chat whose job is over still takes words (designer 2026-12-16): a new job opens its own chat, a question about the
// finished one is answered here from its numbers. Mock: keywords, no NLU.

/** "Great, now…", "ok thanks, then…": words before the next ask. */
const LEAD_IN = /^(?:(?:ok(?:ay)?|thanks?(?: you)?|great|good|nice|perfect|cool|now|then|next|and|also|please|hi|hey|hello)\b[\s,.!]*)+/i;
/** Opens a word about the talk, the user or the job itself, not a new job. */
const ABOUT = /^(?:my|our|i have|i am|i'm|we are|we have|it|it's|its|this|that|these|those|the|they|only|just|not|no|yes|ok)\b/i;
/** Asks about something that happened. "Can you…" and "Do outreach…" can still ask for a job. */
const PAST_ASK = /^(?:what|which|how|why|who|where|when|did|does|has|have|was|were|is|are|any)\b|^do (?:i|you|we|they|the|people|my|our)\b/i;
/** The verbs of a post. A network's name alone ("only Facebook") is a change to one, not a new one. */
const POSTS = /\b(?:post|publish|promote|promo|share|announce|schedule|write)\b|đăng/i;
const SAME_POST = /^(?:post|publish|share|schedule)\s+(?:it|this|that|them|now|today|tomorrow|again)\b/i;

/** The words ask for a job of their own ("Find hotels in Hue", "Now post about the mugs"). */
export function asksForJob(raw: string): boolean {
  const text = raw.trim().replace(LEAD_IN, "");
  if (!text || PAST_ASK.test(text) || isFreeQuestion(text)) return false;
  const kind = routeTask(text);
  if (kind === "social") return POSTS.test(text) && (!SAME_POST.test(text) || /:\s+\S|["“]/.test(text));
  return !ABOUT.test(text) && (kind !== null || isOutreach(text, false));
}

/** "Thanks", "ok great": nothing to do. */
export const isThanks = (text: string) => /^(?:thanks?|thank you|thx|ok(?:ay)?|great|good|nice|perfect|cool|awesome|yes|no|cảm ơn)\b/i.test(text.trim()) && text.trim().split(/\s+/).length <= 4;

/** Asks, or tells the agent to say ("show me the replies", "list who opened"). */
const asks = (text: string) => isAsking(text) || PAST_ASK.test(text.trim().replace(LEAD_IN, "")) || /^(?:show|tell|give|list)\b/i.test(text.trim());
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(""));

/** A question about the job this chat ran, answered from its own numbers. Null: not about it, or nothing known. */
export function jobAnswer(s: RunState, text: string): string | null {
  if (!asks(text)) return null;
  if (s.task) return taskAnswer(s, text);
  if (!resultsIn(s) || /\b(?:posts?|pages?|likes?|views?|comments?|campaigns|credits? left|balance)\b/i.test(text)) return null;
  const x = stats(s);
  const who = target(s);
  if (/\b(?:repl|answer|respon|wrote back|interested)/i.test(text)) {
    if (!x.replied) return `No replies yet. ${n(x.sent)} emails went out.`;
    const names = replyList(s).slice(0, x.replied).map((r) => r.company);
    return `${n(x.replied)} of ${n(x.sent)} ${who} replied: ${list(names)}.`;
  }
  if (/\bbounc/i.test(text)) return `${n(x.bounced)} of ${n(x.sent)} bounced. I took them off the list.`;
  if (/\bclick/i.test(text)) return `${n(x.clicked)} of ${n(x.delivered)} clicked a link.`;
  if (/\bopen/i.test(text)) return `${n(x.opened)} of ${n(x.delivered)} opened email 1.`;
  if (/\b(?:credits?|cost|spen[dt]|charged?|pay|paid)\b/i.test(text)) return `This job used ${n(s.credits)} credits.`;
  if (/\bwho\b|\bwhich\b/i.test(text)) return `Email 1 went to ${n(x.sent)} ${who} ${inArea(areaOf(s))}.`;
  if (/\b(?:emails?|sent|send|going|go|went|doing|result|results|job|status|campaign|many|perform)\b/i.test(text))
    return `${n(x.sent)} sent, ${n(x.opened)} opened, ${n(x.replied)} replied.`;
  return null;
}

function taskAnswer(s: RunState, text: string): string | null {
  const e = s.feed.findLast((x): x is Extract<Entry, { t: "texec" }> => x.t === "texec");
  if (!e) return null;
  const def = taskDef(e.snap.kind);
  if (e.snap.kind === "social" && /\b(?:likes?|views?|reach|comments?|engagement|clicks?|perform\w*|numbers?)\b/i.test(text))
    return e.when ? "It isn't live yet, so there are no numbers. You'll see them on the post in Posts." : "The numbers come in over the next 30 days. You'll see them on the post in Posts.";
  if (!/\b(?:it|this|that|they|them|done|go|goes|went|live|out|publish\w*|post\w*|sent|send|repl\w*|merge\w*|flag\w*|duplicates?|contacts?|pages?|many|fail\w*|work\w*|status|results?|finish\w*)\b/i.test(text)) return null;
  const names = (state: "done" | "failed") => e.items.filter((x) => e.states[x.id] === state).map((x) => x.name);
  const failed = names("failed");
  const line = e.when ?? def.result(names("done").length, e.items.length, e.snap);
  return `${line}.${failed.length ? ` ${list(failed)} didn't go out. Press Retry above to try again.` : ""}`;
}
