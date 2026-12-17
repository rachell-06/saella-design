// The inbox task (designer 2026-12-04; Inbox's "Let Saella reply" 2026-12-08): the agent reads the comments and
// messages waiting on the workspace's pages, sorts out the ones that ask something, drafts a reply for each, and sends
// only what the user sends from the Review (PRD-12 SOC-FLOW-002, AC-SOC-I-07, BR-RULE-SOC-15: an AI reply goes out only
// on the operator's click). A direct message follows the Inbox's windows (replyWindow, AC-SOC-I-05/14): within 24 hours
// Saella drafts it; 24 hours to 7 days the user writes it (Human Agent, no Saella draft); past 7 days, or a private
// reply still waiting for the person, it can't be answered and no call reaches the network. Each reply goes out as the
// page that received it; a Facebook tag is optional (AC-SOC-I-15). Mock: one source with Social › Inbox
// (lib/mock/social-store.ts); names are fictional.
import { toast } from "sonner";
import { CURRENT_USER } from "@/lib/mock/constants";
import { needsReply, replyWindow, type InboxItem, type SocialNetwork } from "@/lib/mock/social";
import { socialActions, socialNow } from "@/lib/mock/social-store";
import { NOW_MS } from "@/app/(app)/social/_components/model";
import { brand } from "@/app/(app)/social/_components/rules";
import type { ExecItem, ItemState } from "./types";

/** An inbox item as the agent reads it. `asks`: it asks something, so it gets a draft; `spam`: skipped; `win`: the
 *  message's reply window (comments are always "open"); `tag`: a Facebook comment whose author can be tagged. */
export type InboxMsg = {
  id: string;
  kind: "Comment" | "Message";
  network: SocialNetwork;
  page: string;
  author: string;
  ago: string;
  text: string;
  asks: boolean;
  spam?: boolean;
  win: ReturnType<typeof replyWindow>;
  tag: boolean;
  draft?: string;
  short?: string;
};

/** A person's first name; a handle ("lan.home.saigon") stays whole, its first part ("lan") reads like a typo. */
const firstName = (who: string) => (who.includes(" ") ? who.split(" ")[0] : who);

function toMsg(m: InboxItem): InboxMsg {
  return {
    id: m.id,
    kind: m.kind,
    network: m.network,
    page: m.page,
    author: m.who,
    ago: m.ago,
    text: m.text,
    asks: m.asks,
    spam: m.spam,
    win: replyWindow(m),
    // Tagging needs Facebook and the commenter's id (AC-SOC-I-15, EC-SOC-19), as the Inbox's reply box.
    tag: m.kind === "Comment" && m.network === "facebook" && !m.noAuthorId && !m.mention,
    draft: m.draft ?? (m.asks ? `Thanks, ${firstName(m.who)}! We'll get back to you shortly.` : undefined),
    short: m.short ?? m.draft?.split(/(?<=[.!?])\s/)[0],
  };
}

export type InboxDraft = {
  kind: "inbox";
  /** What the agent read, as it was when the task began. */
  msgs: InboxMsg[];
  /** Shorter replies, typed at the Plan or the Review. */
  short: boolean;
  /** Also thank the people who only said something nice. */
  thanks: boolean;
  /** Only these networks, when the user narrowed it. */
  nets: SocialNetwork[] | null;
  /** Replies the user unticked in See drafts. */
  off: string[];
  /** A reply's own words, edited (or, past 24 hours, written) in See drafts. */
  own: Record<string, string>;
  /** Facebook comments whose author is tagged in the reply. */
  tags: string[];
};

const draftOf = (msgs: InboxMsg[]): InboxDraft => ({ kind: "inbox", msgs, short: false, thanks: false, nets: null, off: [], own: {}, tags: [] });

/** From the agent's start page: what came in since the agent last looked, still open. */
export const freshInbox = (): InboxDraft => draftOf(socialNow().inbox.filter((m) => m.fresh && m.status === "open").map(toMsg));
/** From Social › Inbox: the open items of the tab and filters on screen. */
export const inboxDraft = (items: readonly InboxItem[]): InboxDraft => draftOf(items.filter((m) => m.status === "open").map(toMsg));

/** Worth handing to the agent: at least one item waits for an answer, asks something, and can still be answered from
 *  Saella (thank-yous alone are a typed "thank everyone" away, not a reason to show the button). */
export const canHandOver = (items: readonly InboxItem[]) =>
  items.some((m) => needsReply(m) && m.asks && ["open", "human"].includes(replyWindow(m)));

const inNets = (d: InboxDraft, m: InboxMsg) => !d.nets || d.nets.includes(m.network);
const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** "6 comments and 2 messages on 4 pages". */
export function inboxSummary(d: InboxDraft) {
  const comments = d.msgs.filter((m) => m.kind === "Comment").length;
  const messages = d.msgs.length - comments;
  const pages = new Set(d.msgs.map((m) => `${m.network}:${m.page}`));
  const what = [comments && plural(comments, "comment"), messages && plural(messages, "message")].filter(Boolean).join(" and ") || "Nothing";
  return pages.size === 1 ? `${what} on ${d.msgs[0].page}` : `${what} on ${pages.size} pages`;
}

const thankYou = (m: InboxMsg) => `Thank you, ${firstName(m.author)}! That means a lot to the studio.`;
/** Past 24 hours: the user's own words only. */
export const ownWords = (m: InboxMsg) => m.win === "human";
/** Past 7 days, or a private reply waiting for the person: no reply from Saella. */
export const locked = (m: InboxMsg) => m.win === "closed" || m.win === "waiting";

/** The items that get a reply (asks something, or a thank-you when asked to), never spam or a locked message. */
export const drafted = (d: InboxDraft) => d.msgs.filter((m) => !m.spam && !locked(m) && inNets(d, m) && (m.asks || d.thanks));
/** Locked messages that would otherwise get a reply. */
export const lockedOnes = (d: InboxDraft) => d.msgs.filter((m) => !m.spam && locked(m) && inNets(d, m) && (m.asks || d.thanks));
/** Messages past 24 hours that still wait for the user's words. */
export const unwritten = (d: InboxDraft) => drafted(d).filter((m) => ownWords(m) && !d.off.includes(m.id) && !d.own[m.id]?.trim());
/** The reply's words: the user's own, else the short or full draft (none past 24 hours). */
export const replyOf = (d: InboxDraft, m: InboxMsg) =>
  d.own[m.id] ?? (ownWords(m) ? "" : m.asks ? (d.short ? (m.short ?? m.draft!) : m.draft!) : thankYou(m));
/** The tag that goes before the reply, when the user ticked it. */
export const tagOf = (d: InboxDraft, m: InboxMsg) => (m.tag && d.tags.includes(m.id) ? `@${m.author}` : null);
/** The replies that will go out: drafted, not unticked, with words in them. */
export const toSend = (d: InboxDraft) => drafted(d).filter((m) => !d.off.includes(m.id) && replyOf(d, m).trim());
export const skipped = (d: InboxDraft) => d.msgs.filter((m) => !drafted(d).includes(m) && !lockedOnes(d).includes(m));
export const replies = (k: number) => plural(k, "reply", "replies");

/** What the agent leaves unanswered that needs no reply at all: the thank-yous (not spam, asking nothing), on the
 *  networks in play. Marking them closes them, so they stop counting as waiting (designer 2026-12-08). */
export const noReplyOnes = (d: InboxDraft) => skipped(d).filter((m) => !m.spam && !m.asks && inNets(d, m));

/** Marks items "No reply needed" in Social › Inbox; the toast's Undo opens again only what this changed. */
export function markNoReply(ids: string[]) {
  const changed = socialNow().inbox.filter((m) => ids.includes(m.id) && m.status === "open").map((m) => m.id);
  if (!changed.length) return;
  const put = (status: "open" | "done") => changed.forEach((id) => socialActions.updateInbox(id, (m) => ({ ...m, status })));
  put("done");
  toast.success(`${changed.length} marked as no reply needed`, { action: { label: "Undo", onClick: () => put("open") } });
}

/** Replies whose comment or message was answered, closed or deleted in Social › Inbox since the agent read it: they're
 *  left out just before they go, never answered twice (2026-12-16). */
export function recheckInbox(d: InboxDraft, ids: string[]) {
  const now = socialNow().inbox;
  const gone = ids.filter((id) => now.find((m) => m.id === id)?.status !== "open");
  if (!gone.length) return null;
  const answered = gone.every((id) => now.find((m) => m.id === id)?.status === "replied");
  const one = gone.length === 1;
  return {
    gone,
    next: { ...d, off: [...d.off, ...gone] },
    said: `${gone.length} ${one ? "was" : "were"} already ${answered ? "answered" : "handled"} in the Inbox, so I left ${one ? "it" : "them"} out.`,
  };
}

/** "2 spam, 4 thank-yous": why the rest get no reply. */
export function skipLine(d: InboxDraft) {
  const rest = skipped(d);
  const spam = rest.filter((m) => m.spam).length;
  const nice = rest.filter((m) => !m.spam && !m.asks).length;
  const other = rest.length - spam - nice;
  const parts = [nice && plural(nice, "thank-you"), spam && `${spam} spam`, other && `${other} on other networks`].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing";
}

export const netWords = (nets: SocialNetwork[]) => nets.map(brand).join(" and ");

// ---------- after Send: the replies land in Social › Inbox ----------

const landed = new Set<string>();
const told = new Map<number, number>();

/**
 * Each reply that went out is written into the Inbox as the page's reply (status replied), so the unanswered counts
 * drop. Once nothing is left to send, a toast says how many went out. `entry`: the execution's id, so a replay of the
 * same states (a re-render, Strict Mode) writes nothing twice.
 */
export function syncInboxReplies(entry: number, d: InboxDraft, items: ExecItem[], states: Record<string, ItemState>) {
  const at = new Date(NOW_MS).toISOString();
  for (const x of items) {
    const key = `${entry}:${x.id}`;
    if (states[x.id] !== "done" || landed.has(key)) continue;
    const m = d.msgs.find((y) => y.id === x.id);
    if (!m) continue;
    landed.add(key);
    const tag = tagOf(d, m);
    const text = tag ? `${tag} ${replyOf(d, m).trim()}` : replyOf(d, m).trim();
    socialActions.updateInbox(m.id, (y) => ({ ...y, status: "replied", replies: [...(y.replies ?? []), { text, by: CURRENT_USER, at }] }));
  }
  if (items.some((x) => states[x.id] === "queued" || states[x.id] === "running")) return;
  const sent = items.filter((x) => states[x.id] === "done").length;
  const failed = items.length - sent;
  const before = told.get(entry) ?? 0;
  if (sent <= before && !(failed && !told.has(entry))) return;
  told.set(entry, sent);
  toast.success(sent > before ? `${replies(sent - before)} sent` : "No reply went out", {
    description: failed ? `${plural(failed, "reply", "replies")} didn't go out. Retry in the chat.` : undefined,
  });
}
