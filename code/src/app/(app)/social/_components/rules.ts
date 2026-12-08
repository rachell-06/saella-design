// What each network accepts in one post, and the words the social screens use for networks, statuses and problems.
// Mirrors the live app (origin/development): lib/social/rules.ts, components/social/labels.ts.
import type { SocialMedia, SocialNetwork, SocialPost, SocialTarget } from "@/lib/mock/social";
import { SUPPORTED_NETWORKS } from "@/lib/mock/social";
import type { Status } from "@/components/saella/status-badge";

export const NET_LABEL: Record<SocialNetwork, string> = {
  facebook: "Facebook Page",
  instagram: "Instagram",
  threads: "Threads",
  linkedin: "LinkedIn Page",
  tiktok: "TikTok",
  youtube: "YouTube",
  pinterest: "Pinterest",
  douyin: "Douyin",
};
/** The bare network name for sentences: "Facebook", not "Facebook Page". */
export const brand = (n: SocialNetwork) => (n === "facebook" ? "Facebook" : n === "linkedin" ? "LinkedIn" : NET_LABEL[n]);
/** What one login brings, for "Add {what}". */
export const NET_WHAT: Record<SocialNetwork, string> = {
  facebook: "Pages",
  instagram: "account",
  threads: "profile",
  linkedin: "Company Pages",
  tiktok: "account",
  youtube: "channel",
  pinterest: "account",
  douyin: "account",
};
export const kindLabel = (n: SocialNetwork, kind?: string) => (n === "linkedin" && kind === "linkedin_member" ? "LinkedIn profile" : NET_LABEL[n]);

type NetworkRules = {
  maxText: number;
  textOnly: boolean;
  maxImages: number;
  video: boolean;
  videoOnly?: boolean;
  mixMedia: boolean;
  maxVideoSeconds?: number;
  aspect?: [number, number];
  /** Most hashtags one post takes (Instagram 30, Meta content publishing). */
  maxHashtags?: number;
};
export const NETWORK_RULES: Record<SocialNetwork, NetworkRules> = {
  facebook: { maxText: 63206, textOnly: true, maxImages: 10, video: true, mixMedia: false },
  instagram: { maxText: 2200, textOnly: false, maxImages: 10, video: true, mixMedia: true, maxVideoSeconds: 900, aspect: [0.8, 1.91], maxHashtags: 30 },
  threads: { maxText: 500, textOnly: true, maxImages: 20, video: true, mixMedia: true, maxVideoSeconds: 300 },
  linkedin: { maxText: 3000, textOnly: true, maxImages: 20, video: false, mixMedia: false },
  tiktok: { maxText: 2200, textOnly: false, maxImages: 0, video: true, videoOnly: true, mixMedia: false, maxVideoSeconds: 600 },
  pinterest: { maxText: 800, textOnly: false, maxImages: 5, video: false, mixMedia: false },
  youtube: { maxText: 5000, textOnly: false, maxImages: 0, video: true, videoOnly: true, mixMedia: false },
  douyin: { maxText: 1000, textOnly: false, maxImages: 0, video: true, videoOnly: true, mixMedia: false, maxVideoSeconds: 900 },
};

/** Once a post is live: which networks let Saella take it down (live rules.ts LIVE_DELETE). */
export const LIVE_DELETE: Record<SocialNetwork, boolean> = { facebook: true, instagram: false, threads: true, linkedin: true, tiktok: false, youtube: false, pinterest: true, douyin: false };

export type Issue = { level: "error" | "warn" | "info"; text: string };

export const textLength = (s: string) => Array.from(s).length;

/** Problems with one network's version of a post; an error blocks sending. Each message names its network. */
export function checkPost(n: SocialNetwork, text: string, media: SocialMedia[]): Issue[] {
  const r = NETWORK_RULES[n];
  const b = brand(n);
  const out: Issue[] = [];
  const images = media.filter((m) => m.kind === "image");
  const videos = media.filter((m) => m.kind === "video");
  const len = textLength(text);
  if (!text.trim() && media.length === 0) out.push({ level: "error", text: "Write something or add a photo" });
  if (len > r.maxText) out.push({ level: "error", text: `${b}: the text is ${len.toLocaleString("en-US")} characters, the limit is ${r.maxText.toLocaleString("en-US")}` });
  const tags = text.match(/(^|\s)#\w/g)?.length ?? 0;
  if (r.maxHashtags && tags > r.maxHashtags) out.push({ level: "error", text: `${b} takes up to ${r.maxHashtags} hashtags` });
  if (r.videoOnly) {
    if (images.length > 0) out.push({ level: "error", text: `${b} photo posts are not supported yet. Use one video` });
    else if (videos.length === 0) out.push({ level: "error", text: `${b} needs a video` });
    if (videos.length > 1) out.push({ level: "error", text: `${b} takes a single video, without photos` });
  } else {
    if (!r.textOnly && media.length === 0) out.push({ level: "error", text: `${b} needs a photo or a video` });
    if (videos.length > 0 && !r.video) out.push({ level: "error", text: `${b} videos are not supported yet. Use photos` });
    if (images.length > r.maxImages) out.push({ level: "error", text: `${b} takes at most ${r.maxImages} photos` });
    if (r.video && !r.mixMedia && videos.length > 0 && (images.length > 0 || videos.length > 1))
      out.push({ level: "error", text: `${b} takes a single video, without photos` });
  }
  if (r.maxVideoSeconds && videos.some((v) => (v.durationS ?? 0) > r.maxVideoSeconds!))
    out.push({ level: "error", text: `${b} takes videos up to ${r.maxVideoSeconds} seconds` });
  if (r.aspect) {
    const [lo, hi] = r.aspect;
    if (images.some((m) => m.width && m.height && (m.width / m.height < lo - 0.01 || m.width / m.height > hi + 0.01)))
      out.push({ level: "warn", text: `${b} crops photos outside 4:5 to 1.91:1` });
  }
  if (n === "pinterest") {
    if (textLength(text.trim().split("\n")[0] ?? "") > 100) out.push({ level: "warn", text: "Pinterest uses the first line as the title and cuts it at 100 characters" });
    out.push({ level: "info", text: "Pins go to the board “Saella” on the account" });
  }
  return out;
}

/** One page's status on StatusBadge (dot + word). Social has no family of its own: the batch family is the closest.
 *  A page uses the post's words (PRD-12 BR-RULE-SOC-28): a page being sent is Scheduled ("Publishing…"), a copy the
 *  network removed stays Published, a cancelled page is Failed; the note (`issueText`) says which. */
export const TARGET_STATUS: Record<SocialTarget["status"], { status: Status; label: string }> = {
  draft: { status: "draft", label: "Draft" },
  queued: { status: "scheduled", label: "Scheduled" },
  publishing: { status: "scheduled", label: "Scheduled" },
  published: { status: "sent", label: "Published" },
  failed: { status: "failed", label: "Failed" },
  removed: { status: "sent", label: "Published" },
  cancelled: { status: "failed", label: "Failed" },
};

/** A page on its way that only needs time: being sent, or accepted and not shown by the network yet. Shown as a small
 *  moving mark, never as words (PRD-12 global rules, EC-SOC-04); screen readers hear "publishing". */
export const isMoving = (t: Pick<SocialTarget, "status" | "issue">) => t.status === "publishing" || (t.status === "published" && t.issue === "pending_network");

/** The page note shown after its word: held by the network, sent to TikTok drafts, removed by the network, cancelled.
 *  Null when the word (and the moving mark) says it all. */
export function pageNote(t: Pick<SocialTarget, "network" | "status" | "issue" | "tiktokDraft">) {
  if (t.status === "queued" && t.issue === "rate_limited") return `Delayed by ${brand(t.network)}'s posting limit`;
  if (t.status === "queued" && t.issue === "provider_down") return `${brand(t.network)} is down. It goes when it's back`;
  if (t.status === "published" && t.tiktokDraft) return "In TikTok drafts";
  if (t.status === "removed") return `Removed by ${brand(t.network)}`;
  if (t.status === "cancelled") return "Cancelled";
  return null;
}

/** A page's word on hover (page marks): the status, plus the short note when the word alone would mislead. */
export function pageWord(t: Pick<SocialTarget, "network" | "status" | "issue" | "tiktokDraft">) {
  const note = pageNote(t);
  return note ? `${TARGET_STATUS[t.status].label} · ${note}` : TARGET_STATUS[t.status].label;
}

/** Why one failed page failed, short, for the note beside a Failed post ("Instagram needs reconnecting"). */
export function failNote(t: Pick<SocialTarget, "network" | "issue">) {
  const b = brand(t.network);
  if (t.issue === "reconnect") return `${b} needs reconnecting`;
  if (t.issue === "no_permission") return `No permission on ${b}`;
  if (t.issue === "timeout") return `${b} didn't respond`;
  if (t.issue === "tiktok_creators" || t.issue === "tiktok_daily") return "TikTok's daily limit";
  if (t.issue === "tiktok_drafts") return "TikTok drafts are full";
  return `${b} turned it down`;
}

/** Why a page is not simply live or on its way, in the PRD's words (PRD-12 target errors): what happened, then the
 *  fix. Returns null when there is nothing to say. */
export function issueText(t: SocialTarget): string | null {
  const b = brand(t.network);
  if (t.status === "removed") return `Removed by ${b}.`;
  if (t.status === "cancelled") return "Cancelled.";
  if (t.status === "publishing") return t.network === "tiktok" ? "TikTok may take a few minutes to process." : null;
  if (t.tiktokDraft && t.status === "published") return "In TikTok drafts. Finish and post it in the TikTok app.";
  switch (t.issue) {
    case "reconnect":
      return `${b} needs reconnecting. Reconnect, then retry.`;
    case "no_permission":
      return `No permission to post on this page. Ask a ${b} page admin.`;
    case "rate_limited":
      return `Delayed by ${b}'s posting limit. Goes out on the next try.`;
    case "pending_network":
      return null;
    case "provider_down":
      return `${b} is down right now. It goes out when it's back.`;
    case "tiktok_creators":
      return "TikTok's daily limit is reached. Try again tomorrow.";
    case "tiktok_daily":
      return "This account hit TikTok's daily post limit. Try again tomorrow.";
    case "tiktok_drafts":
      return "Your TikTok drafts are full for today. Post some in TikTok first.";
    case "timeout":
      return `${b} didn't respond. Nothing was posted.`;
    default:
      return t.status === "failed" ? `${b} turned it down. Nothing was posted.` : null;
  }
}

/** What to call a post in a list: its name, else the first line of what went out. */
export function postName(p: Pick<SocialPost, "title" | "body" | "targets">) {
  const shared = p.targets.some((x) => !x.bodyOverride);
  if (p.title?.trim()) return p.title.trim();
  const text = ((shared ? p.body : p.targets[0]?.bodyOverride) || p.body || "").trim();
  return shortName(text);
}

/** A short name from the post's text when it has no title (designer 2026-12-04: titles ran the whole first line). The
 *  first sentence without links; over ~40 characters, the part before its first comma (e.g. "Oat glaze plates"), else
 *  cut at a word with "…". The full text is always in the preview. */
function shortName(text: string, max = 40) {
  const line = (text.split("\n")[0] ?? "").replace(/https?:\/\/\S+|\b[\w-]+(?:\.[a-z]{2,})+\/\S*/g, "").trim();
  const sentence = (line.split(/(?<=[.!?])\s/)[0] ?? line).replace(/[\s.!?:;,–-]+$/, "");
  const len = (s: string) => Array.from(s).length;
  if (len(sentence) <= max) return sentence;
  const clause = sentence.split(/,|\s[–-]\s/)[0].trim();
  if (len(clause) >= 12 && len(clause) <= max) return clause;
  const cut = Array.from(sentence).slice(0, max).join("");
  const space = cut.lastIndexOf(" ");
  return `${(space > 20 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export const networksOf = (targets: { network: SocialNetwork }[]) => SUPPORTED_NETWORKS.filter((n) => targets.some((x) => x.network === n));
