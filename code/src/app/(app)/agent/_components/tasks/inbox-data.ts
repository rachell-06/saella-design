// The inbox task (designer 2026-12-04): the agent reads the new comments and messages on the workspace's pages, sorts
// out the ones that ask something, drafts a reply for each, and sends only what the user sends from the Review (PRD-12
// SOC-FLOW-002, AC-SOC-I-07, BR-RULE-SOC-15: an AI reply goes out only on the operator's click). A message past the
// 24-hour window can't be answered from Saella (BR-RULE-SOC-09, AC-SOC-I-05): it shows as blocked with the reason, and
// no call reaches the network. Mock: the fresh items of Social › Inbox (lib/mock/social.ts); names are fictional.
import { replyWindowClosed, socialInbox, type SocialNetwork } from "@/lib/mock/social";
import { brand } from "@/app/(app)/social/_components/rules";

/** An inbox item (PRD-12 inbox: kind, account, author, text, received_at, window_expires_at for messages). `asks`: it
 *  asks something, so it gets a draft; `spam`: skipped; `closed`: a message past the 24-hour window. */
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
  closed?: boolean;
  draft?: string;
  short?: string;
};

/** The new items on the workspace's pages (one source with Social › Inbox, lib/mock/social.ts). */
export const INBOX_MSGS: InboxMsg[] = socialInbox
  .filter((m) => m.fresh)
  .map((m) => ({
    id: m.id,
    kind: m.kind,
    network: m.network,
    page: m.page,
    author: m.who,
    ago: m.ago,
    text: m.text,
    asks: m.asks,
    spam: m.spam,
    // A message past the network's 24-hour window (closed to replies from Saella).
    closed: replyWindowClosed(m),
    draft: m.draft,
    short: m.short ?? m.draft?.split(/(?<=[.!?])\s/)[0],
  }));

export type InboxDraft = {
  kind: "inbox";
  /** Shorter replies, typed at the Plan or the Review. */
  short: boolean;
  /** Also thank the people who only said something nice. */
  thanks: boolean;
  /** Only these networks, when the user narrowed it. */
  nets: SocialNetwork[] | null;
  /** Replies the user unticked in the Preview. */
  off: string[];
  /** A reply's own words, edited in the Preview. */
  own: Record<string, string>;
};

export const freshInbox = (): InboxDraft => ({ kind: "inbox", short: false, thanks: false, nets: null, off: [], own: {} });

const inNets = (d: InboxDraft, m: InboxMsg) => !d.nets || d.nets.includes(m.network);
const comments = INBOX_MSGS.filter((m) => m.kind === "Comment").length;
const messages = INBOX_MSGS.length - comments;
export const pageCount = new Set(INBOX_MSGS.map((m) => `${m.network}:${m.page}`)).size;
export const INBOX_SUMMARY = `${comments} new comments and ${messages} messages on ${pageCount} pages`;

const thankYou = (m: InboxMsg) => `Thank you, ${m.author.split(/[ .]/)[0]}! That means a lot to the studio.`;

/** The items the agent drafts a reply for (asks something, or a thank-you when asked to), spam never. */
export const drafted = (d: InboxDraft) => INBOX_MSGS.filter((m) => !m.spam && inNets(d, m) && (m.asks || d.thanks));
/** The reply's words: the user's own, else the short or full draft. */
export const replyOf = (d: InboxDraft, m: InboxMsg) => d.own[m.id] ?? (m.asks ? (d.short ? (m.short ?? m.draft!) : m.draft!) : thankYou(m));
/** The replies that will go out: drafted, not past the window, not unticked. */
export const toSend = (d: InboxDraft) => drafted(d).filter((m) => !m.closed && !d.off.includes(m.id));
export const closedOnes = (d: InboxDraft) => drafted(d).filter((m) => m.closed);
export const skipped = (d: InboxDraft) => INBOX_MSGS.filter((m) => !drafted(d).includes(m));
export const replies = (k: number) => `${k} ${k === 1 ? "reply" : "replies"}`;

/** "2 spam, 4 thank-yous": why the rest get no reply. */
export function skipLine(d: InboxDraft) {
  const rest = skipped(d);
  const spam = rest.filter((m) => m.spam).length;
  const nice = rest.filter((m) => !m.spam && !m.asks).length;
  const other = rest.length - spam - nice;
  const parts = [nice && `${nice} thank-you${nice === 1 ? "" : "s"}`, spam && `${spam} spam`, other && `${other} on other networks`].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing";
}

export const netWords = (nets: SocialNetwork[]) => nets.map(brand).join(" and ");
