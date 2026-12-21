// The social task (moved from the /social/post-3 draft, designer 2026-12-04): the post as the agent plans and runs it.
// The Plan is a SocialDraft (what, where, when); the steps after Start read it (write → fit to each page → checks, PRD-12
// SOC-FLOW-001), and the Review sends the pages that passed their checks. Mock rules only, no NLU.
import { SUPPORTED_NETWORKS, type SocialAccount, type SocialCollection, type SocialMedia, type SocialNetwork, type SocialPost } from "@/lib/mock/social";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { brand } from "@/app/(app)/social/_components/rules";
import { type Adapted, adapt, blockedReason, type Problem, problemsOf } from "@/app/(app)/social/_components/adapt";
import { fold } from "../plain-yes";
import { addedLine, type Intent, NET_RE, offerOf, readTweak, type Style, SUGGESTED_AT, writePost } from "./social-write";

export type SocialDraft = {
  kind: "social";
  intent: Intent;
  style: Style;
  media: SocialMedia[];
  /** The pages it goes to (Saella's pick, then the user's changes). */
  picked: number[];
  why: Record<number, string>;
  /** Pages the user unticked in Preview: still listed there, so they can be ticked back. */
  dropped: number[];
  when: "now" | "suggested";
  /** A page's own words, edited by hand in Preview (PRD-12: a target's body override). */
  own: Record<number, string>;
  /** The collection the post goes in: every post has one (designer 2026-12-09). Saella picks the best fit; the user
   *  changes it by typing its name or in the post's Details. null: the workspace has none yet, so Saella makes one
   *  named after the post when it goes out. */
  collectionId: number | null;
  /** What the agent couldn't do from the first sentence (a network that isn't connected, a time it can't set), said with
   *  the Plan; gone after a change. */
  note?: string;
};

/** Words in the ask → words in a collection's name, most specific first. */
const TOPICS: [RegExp, RegExp][] = [
  [/\b(gifts?|christmas|holidays?|t[eế]t|birthday)\b/i, /\b(gift|holiday)/i],
  [/\b(caf[eé]|partner|wholesale|hotel|restaurant|trade|b2b)/i, /\b(caf[eé]|partner|wholesale|trade)/i],
  [/\b(mugs?|cups?|bowls?|plates?|tableware|vases?|glazes?|kiln|new|launch)\b/i, /\b(glaze|range|launch|autumn|new)/i],
];
/** The collection whose name the words carry in full ("Holiday gift sets", "autumn glaze"). */
const namedIn = (text: string, collections: readonly SocialCollection[]) => {
  const t = text.toLowerCase();
  return collections.find((c) => {
    const w = c.name.toLowerCase().split(/\s+/).filter((x) => x !== "collection");
    return w.length > 0 && w.every((x) => t.includes(x));
  });
};
/** Saella's pick of collection for an ask: one it names, else one that fits its topic, else the one posted to most
 *  lately; null when the workspace has none. */
export function fitCollection(text: string, collections: readonly SocialCollection[], posts: readonly SocialPost[]) {
  const named = namedIn(text, collections);
  if (named) return named.id;
  for (const [ask, name] of TOPICS) {
    const c = ask.test(text) ? collections.find((x) => name.test(x.name)) : undefined;
    if (c) return c.id;
  }
  const latest = [...posts]
    .filter((p) => collections.some((c) => c.id === p.collectionId))
    .sort((a, b) => Date.parse(b.editedAt ?? b.createdAt) - Date.parse(a.editedAt ?? a.createdAt))[0];
  return latest?.collectionId ?? collections[0]?.id ?? null;
}
/** The name of the collection Saella makes when the workspace has none: the post's subject ("Ember mugs"). */
export const newCollectionName = (d: SocialDraft) => {
  const n = d.intent.product?.name ?? "Studio news";
  return n[0].toUpperCase() + n.slice(1);
};
/** The Plan's Collection row: its name, or the one Saella will make. */
export const collectionLine = (d: SocialDraft, collections: readonly SocialCollection[]) =>
  collections.find((c) => c.id === d.collectionId)?.name ?? `New: “${newCollectionName(d)}”`;

/** What writing the post costs (AC-SOC-P-05: the per-network variants are one AI task). Named once, in the Plan. */
export const POST_COST = 5;

export const plural = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
export const postText = (d: SocialDraft) => writePost(d.intent, d.style);
export const atOf = (d: SocialDraft) => (d.when === "suggested" ? SUGGESTED_AT : undefined);
/** "Wed 9:00 AM" (the workspace's zone). */
export const shortSlot = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
/** "Now" / "Wed 9:00 AM": the time in a meta line. */
export const slotOf = (d: SocialDraft) => (d.when === "now" ? "Now" : shortSlot(SUGGESTED_AT));
/** The time with its zone, where the user decides on it (PATTERNS 9.8). */
export const whenOf = (d: SocialDraft) => (d.when === "now" ? "Now, once you say go" : `${shortSlot(SUGGESTED_AT)} ${WORKSPACE_TZ_LABEL}`);

/** The pages that will get the post: picked and able to publish. */
export const chosenOf = (d: SocialDraft, accounts: SocialAccount[]) => accounts.filter((a) => d.picked.includes(a.id) && !blockedReason(a));

/** A page as it will get the post: the network's version (or the user's own words for it) and what still blocks it. */
export type PageCheck = { a: SocialAccount; adapted: Adapted; text: string; problems: Problem[] };
export function pagesOf(d: SocialDraft, accounts: SocialAccount[]): PageCheck[] {
  const base = postText(d);
  return chosenOf(d, accounts).map((a) => {
    const adapted = adapt(a.network, base, d.media);
    const text = d.own[a.id] ?? adapted.text;
    return { a, adapted, text, problems: problemsOf(a.network, text, adapted.media) };
  });
}
/** A failed check blocks only its page (BR-RULE-SOC-05): the rest go out on the click (now or on schedule; no teammate
 *  approval, PRD-12 US-SOC-A dropped 2026-12-08). */
export const readyOf = (pages: PageCheck[]) => pages.filter((p) => !p.problems.length);
/** The problems left, one per network ("Instagram needs a photo"). */
export function problemsLeft(pages: PageCheck[]) {
  const seen = new Set<SocialNetwork>();
  return pages.flatMap((p) => (p.problems.length && !seen.has(p.a.network) && seen.add(p.a.network) ? [{ n: p.a.network, ...p.problems[0] }] : []));
}

/** The pages in a phrase: "Northwind Ceramics on Facebook", "2 Facebook pages", "3 pages on Facebook and Instagram". */
export function pagesPhrase(chosen: SocialAccount[]) {
  const nets = SUPPORTED_NETWORKS.filter((n) => chosen.some((a) => a.network === n));
  if (!chosen.length) return "No pages";
  if (chosen.length === 1) return `${chosen[0].name} on ${brand(chosen[0].network)}`;
  if (nets.length === 1) return `${chosen.length} ${brand(nets[0])} pages`;
  if (nets.length === 2) return `${chosen.length} pages on ${brand(nets[0])} and ${brand(nets[1])}`;
  return `${chosen.length} pages on ${nets.length} networks`;
}

/** The Plan's Post row: "Ember mugs · 15% off" (+ "code EMBER15" only when the user gave it), then any change of
 *  wording asked for. */
export function postLine(d: SocialDraft) {
  const own = d.intent.exact;
  if (own) return `Your words: “${own.length > 70 ? `${own.slice(0, 70).trimEnd()}…` : own}”`;
  const o = offerOf(d.intent, d.style);
  const name = d.intent.product?.name ?? "Studio news";
  const offer = o.percent ? [`${o.percent}% off`, ...(o.code ? [`code ${o.code}`] : [])] : o.gift ? ["free gift wrap"] : ["no offer"];
  const style = [d.style.short && "short", d.style.playful && "light tone", !d.style.hashtags && "no hashtags"].filter(Boolean);
  return [name[0].toUpperCase() + name.slice(1), ...offer, ...style].join(" · ");
}

/** Saella's one sentence over the Plan: the decision in words ("Push the Ember mugs with 15% off this week, on 3 pages
 *  Wednesday morning."). */
export function planSentence(d: SocialDraft, accounts: SocialAccount[]) {
  const chosen = chosenOf(d, accounts);
  if (!chosen.length && d.note) return d.note;
  const o = offerOf(d.intent, d.style);
  const what = d.intent.product ? `the ${d.intent.product.name}` : "your news";
  const window = (d.intent.window ?? "This week only").replace(/ only$/, "").toLowerCase();
  const offer = o.percent ? ` with ${o.percent}% off ${window}` : o.gift ? " as a gift, with free gift wrap" : "";
  const where = !chosen.length ? "once you pick a page" : chosen.length === 1 ? `on ${chosen[0].name}` : `on ${chosen.length} pages`;
  const line = d.intent.exact ? "Post your words as you wrote them" : `Push ${what}${offer}`;
  return `${line}, ${where} ${d.when === "now" ? "right away" : "Wednesday morning"}.${d.note ? ` ${d.note}` : ""}`;
}

/** Saella's sentence over the Review: how many pages are ready, what keeps the others back, and the line she added
 *  that the user should check (only facts the user gave go out unmarked). */
export function reviewSentence(d: SocialDraft, accounts: SocialAccount[]) {
  const pages = pagesOf(d, accounts);
  const ready = readyOf(pages).length;
  const left = problemsLeft(pages)[0];
  const added = addedLine(d.intent, d.style);
  const check = added ? ` I added one line, check it's true: “${added}” Say “shorter” to drop it.` : "";
  if (!pages.length) return "No page is picked. Tell me where to post it.";
  if (ready === pages.length)
    return `${pages.length === 1 ? "Your page is" : `All ${pages.length} pages are`} ready. Nothing goes out until you say so.${check}`;
  const fix = left ? ` ${brand(left.n)} stays out unless you ${left.fix}.` : "";
  return ready ? `${ready} of ${pages.length} pages are ready.${fix}${check}` : `No page is ready yet.${fix}`;
}

const WORDING: Record<string, string> = {
  "short:true": "shorter",
  "short:false": "longer",
  "playful:true": "a lighter tone",
  "playful:false": "a plainer tone",
  "hashtags:false": "no hashtags",
  "hashtags:true": "with hashtags",
};

/** When the words ask to post: now, the suggested slot (tomorrow, Wed 9:00 AM), or `other`, a time it can't set here
 *  ("Friday", "tomorrow at 3pm"). "not now" is never now. */
export function readWhen(text: string): SocialDraft["when"] | "other" | null {
  const t = fold(text).replace(/\b(?:not|dont|instead of|khong)(?: \w+)? (?:now|today|right away|ngay)\b/g, " ");
  const hour = t.match(/\b(?:at|luc) (\d{1,2})(?: ?(\d{2}))? ?(am|pm|h|gio)?\b/) ?? t.match(/\b(\d{1,2})(?: (\d{2}))? ?(am|pm|gio)\b/);
  const nine = !hour || (Number(hour[1]) === 9 && !Number(hour[2] ?? 0) && hour[3] !== "pm");
  if (/\b(?:monday|tuesday|thursday|friday|saturday|sunday|(?:on|next|for) (?:mon|tues?|thurs?|thu|fri|sat|sun)|next week|next month|next wed(?:nesday)?|weekend|tonight|this evening|this afternoon|in \d+ (?:hours?|minutes?|days?|weeks?)|tuan sau|toi nay|chieu nay)\b/.test(t) && !/\bthis weekend\b/.test(t)) return "other";
  if (/\b(?:tomorrow|wed|wednesday|schedule|later|morning|ngay mai|sang mai|thu tu)\b/.test(t)) return nine ? "suggested" : "other";
  if (/\b(?:now|right away|asap|immediately|today|ngay bay gio|dang ngay|hom nay)\b/.test(t)) return hour ? "other" : "now";
  return hour && !nine ? "other" : null;
}
/** Two times to pick from here; the rest is done in Posts (post-ops "Schedule again", Edit). */
export const NO_OTHER_TIME = `I can only post it now or ${shortSlot(SUGGESTED_AT)} from here. For another time, schedule it, then change the time in Posts.`;

/**
 * A change typed at the Plan or the Review, read by keywords: when ("post now", "tomorrow"), where ("only Facebook",
 * "add Instagram", "no Instagram"), the offer ("no discount", "20% off") and the wording ("shorter", "no hashtags").
 * `said` names what changed for Saella's "Done: …" sentence; `refuse` is what she says when it can't be done; null when
 * the words change nothing here.
 */
export function readChange(
  text: string,
  d: SocialDraft,
  accounts: SocialAccount[],
  collections: readonly SocialCollection[] = []
): { next: SocialDraft; said: string; rewrite: boolean } | { refuse: string } | null {
  const t = text.toLowerCase();
  const said: string[] = [];
  let { picked, why, when, intent, style, collectionId } = d;
  // A collection named in full moves the post there ("put it in Holiday gift sets").
  const named = namedIn(text, collections);
  if (named && named.id !== collectionId) {
    collectionId = named.id;
    said.push(`in ${named.name}`);
  }
  const time = readWhen(text);
  if (time === "other") return { refuse: NO_OTHER_TIME };
  if (time === "now" && when !== "now") said.push("posting now");
  if (time === "suggested" && when !== "suggested") said.push(`posting ${shortSlot(SUGGESTED_AT)}`);
  when = time ?? when;

  const nets = SUPPORTED_NETWORKS.filter((n) => NET_RE[n]?.test(t));
  const netOf = (id: number) => accounts.find((a) => a.id === id)?.network;
  const usable = (n: SocialNetwork) => accounts.filter((a) => a.network === n && !blockedReason(a));
  const names = nets.map(brand).join(" and ");
  const none = nets.filter((n) => !usable(n).length);
  // "Add Northwind Saigon": one page by its own name.
  const called = accounts.filter((a) => t.includes(a.name.toLowerCase()) && !picked.includes(a.id) && !blockedReason(a) && (!nets.length || nets.includes(a.network)));
  if (called.length === 1 && /\b(add|also|include|post|on|to|only)\b/.test(t) && !/\b(no|not|without|drop|remove|skip|leave)\b/.test(t)) {
    const [a] = called;
    const alone = /\bonly\b/.test(t) && !nets.length;
    picked = alone ? [a.id] : [...picked, a.id];
    why = { ...why, [a.id]: "You asked for it" };
    said.push(`${alone ? "only" : "adding"} ${a.name}`);
  }
  if (nets.length && /\bonly\b/.test(t)) {
    if (none.length === nets.length) return { refuse: `${names} isn't connected right now. Reconnect it in Accounts first.` };
    const keep = picked.filter((id) => nets.includes(netOf(id)!));
    picked = keep.length ? keep : nets.flatMap((n) => usable(n).slice(0, 1).map((a) => a.id));
    said.push(`only ${names}`);
  } else if (nets.length && /\b(no|not|without|drop|remove|skip|leave)\b/.test(t)) {
    picked = picked.filter((id) => !nets.includes(netOf(id)!));
    said.push(`leaving out ${names}`);
  } else if (nets.length) {
    for (const n of nets) {
      const u = usable(n);
      if (!u.length) return { refuse: `${brand(n)} isn't connected right now, so I can't add it. Reconnect it in Accounts first.` };
      if (u.some((a) => picked.includes(a.id))) continue;
      const a = u.find((x) => x.kind === "linkedin_org") ?? u[0];
      picked = [...picked, a.id];
      why = { ...why, [a.id]: "You asked for it" };
      said.push(`adding ${brand(n)}`);
    }
  }

  let rewrite = false;
  const o = offerOf(intent, style);
  const pct = t.match(/(\d{1,2})\s*%/);
  if (/\b(no|without|drop|remove)\b[^.]*\b(discount|offer|code|sale)\b/.test(t)) {
    if (o.percent || o.gift) {
      said.push("no discount");
      intent = { ...intent, percent: null, angle: intent.angle === "gift" ? "plain" : intent.angle };
      style = { ...style, discount: false };
      rewrite = true;
    }
  } else if (pct && Number(pct[1]) !== o.percent) {
    intent = { ...intent, percent: Number(pct[1]), angle: intent.angle === "gift" ? "launch" : intent.angle };
    said.push(`${pct[1]}% off`);
    rewrite = true;
  }
  // Wording: what differs from the post as it is (the offer is read above).
  const tweak = readTweak(text, style) ?? {};
  delete tweak.discount;
  // The user's own words go out as written: only hashtags can be added to them.
  if (intent.exact && (rewrite || "short" in tweak || "playful" in tweak))
    return { refuse: "I'm posting your words as you wrote them. To change them, use Preview at the review." };
  for (const [k, v] of Object.entries(tweak)) said.push(WORDING[`${k}:${v}`]);
  if (Object.keys(tweak).length) {
    style = { ...style, ...tweak };
    rewrite = true;
  }

  if (!said.length) return time === "suggested" ? { refuse: `It's already set for ${shortSlot(SUGGESTED_AT)}. Nothing is posted yet.` } : null;
  const dropped = d.dropped.filter((id) => !picked.includes(id));
  // A page's words edited by hand stay as the user wrote them, and it says so.
  if (rewrite && Object.keys(d.own).length) said.push("the pages you edited stay as you wrote them");
  return { next: { ...d, picked, why, dropped, when, intent, style, collectionId, note: undefined }, said: said.join(", "), rewrite };
}
