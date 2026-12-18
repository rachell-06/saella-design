// New post in three steps (designer 2026-12-09): 1 Pages → 2 Write → 3 Review & send. What the steps share: each
// picked page's version of the post (Saella's fit of the shared post, or its network's own post), what still blocks it,
// and the marks the lists show.
import { SUPPORTED_NETWORKS, tiktokCreators, type SocialAccount, type SocialMedia, type SocialNetwork, type SocialTarget } from "@/lib/mock/social";
import { adapt, problemsOf, type Adapted, type Problem } from "../../_components/adapt";
import { dayKey, hhmm, minuteOfDay } from "../../_components/model";
import { brand, NETWORK_RULES } from "../../_components/rules";
import { NEW_TIKTOK, tiktokMissing, type TiktokChoice } from "./tiktok-card";

export type Step = 0 | 1 | 2;
export const STEP_KEYS = ["pages", "write", "review"] as const;
export const STEPS = [
  { id: "pages", label: "Pages" },
  { id: "write", label: "Write" },
  { id: "review", label: "Review & send" },
];

/** When it goes out: now, or scheduled (designer 2026-12-09: one time for every page, or a time per network). */
export type When = "now" | "schedule";
/** A picked day and time in workspace time: "2026-10-29", "09:00". Pages of one network share one. */
export type PickedAt = { date: string; time: string };
export const pickedOf = (iso: string): PickedAt => ({ date: dayKey(iso), time: hhmm(minuteOfDay(iso)) });

/** A network's own post (designer 2026-12-09, as the live app's lock): its own text and media. A network without one
 *  follows the shared post, fitted by Saella (adapt.ts). */
export type OwnPost = { text: string; media: SocialMedia[] };
export type OwnPosts = Partial<Record<SocialNetwork, OwnPost>>;
/** A page's own post (designer 2026-12-17, the same lock on a page row): its own text and media, by page id. A page
 *  without one takes its network's version (the network's own post, else the shared post fitted). */
export type PagePosts = Record<number, OwnPost>;

/** One picked page's version. `own`: it has its own post (its network's, or `pageOwn`: the page's own). `check`: Saella cut the shared text to fit
 *  and the user hasn't kept it yet (PRD-12 AC-SOC-P-02: never cut silently). `drafts`: a TikTok page sending to TikTok
 *  drafts (the video only, no caption). */
export type PageRow = {
  a: SocialAccount;
  n: SocialNetwork;
  adapted: Adapted;
  final: string;
  own: boolean;
  pageOwn: boolean;
  problems: Problem[];
  check: boolean;
  drafts: boolean;
};

export function buildRows({
  chosen,
  text,
  media,
  own,
  pageOwn,
  accepted,
  tiktokDrafts,
  hasContent,
}: {
  chosen: SocialAccount[];
  text: string;
  media: SocialMedia[];
  own: OwnPosts;
  pageOwn: PagePosts;
  accepted: Partial<Record<SocialNetwork, string>>;
  tiktokDrafts: readonly number[];
  hasContent: boolean;
}): PageRow[] {
  const byNet = new Map<SocialNetwork, Adapted>();
  const fitted = (n: SocialNetwork) => {
    const mine = own[n];
    return byNet.get(n) ?? byNet.set(n, mine ? { text: mine.text, media: mine.media, notes: [] } : adapt(n, text, media)).get(n)!;
  };
  return SUPPORTED_NETWORKS.flatMap((n) =>
    chosen
      .filter((a) => a.network === n)
      .map((a): PageRow => {
        const mine = pageOwn[a.id];
        const adapted: Adapted = mine ? { text: mine.text, media: mine.media, notes: [] } : fitted(n);
        const drafts = n === "tiktok" && tiktokDrafts.includes(a.id);
        const isOwn = !!mine || !!own[n];
        const final = drafts ? "" : adapted.text;
        const problems: Problem[] = [];
        if (hasContent) {
          problems.push(...problemsOf(n, final, adapted.media));
          // TikTok checks against the creator's own settings (AC-SOC-P-11).
          const c = n === "tiktok" && !drafts ? tiktokCreators[a.id] : undefined;
          if (c && !c.canPost) problems.push({ text: "TikTok can't take a post right now. Try again later.", fix: "try later" });
          else if (c && adapted.media.some((m) => m.kind === "video" && (m.durationS ?? 0) > c.maxVideoSec))
            problems.push({ text: `${a.name} takes videos up to ${Math.round(c.maxVideoSec / 60)} min`, fix: "change the media" });
          // Something is written somewhere, but not for this network (the shared post is empty, or its own is).
          if (!problems.length && !drafts && !final.trim() && !adapted.media.length) problems.push({ text: `Nothing for ${brand(n)} yet`, fix: "write" });
        }
        const check = hasContent && !drafts && !isOwn && !!adapted.cut && accepted[n] !== adapted.text;
        return { a, n, adapted, final, own: isOwn, pageOwn: !!mine, problems, check, drafts };
      })
  );
}

/** "Facebook", "Facebook and TikTok", "Facebook, Instagram and TikTok". */
export function listNames(names: string[]) {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** A network that drops some of the shared media, said as what happens (designer 2026-12-09): "TikTok takes the video
 *  only. The photo stays on Facebook." Null when it takes everything. */
export function mediaNote(n: SocialNetwork, media: SocialMedia[], kept: SocialMedia[], nets: SocialNetwork[]) {
  if (!kept.length || kept.length === media.length) return null;
  const r = NETWORK_RULES[n];
  const dropped = media.filter((m) => !kept.includes(m));
  const photos = dropped.filter((m) => m.kind === "image").length;
  const videos = dropped.length - photos;
  const what = !videos ? (photos > 1 ? "photos" : "photo") : !photos ? (videos > 1 ? "videos" : "video") : "rest";
  const plural = what === "photos" || what === "videos";
  // Where the dropped media still goes: the other picked networks that take that kind.
  const others = nets
    .filter((x) => x !== n && (!videos || NETWORK_RULES[x].video) && (!photos || NETWORK_RULES[x].maxImages > 0))
    .map(brand);
  const takes = r.videoOnly ? "the video only" : !r.video ? "photos only" : !r.mixMedia && videos ? "photos or a video, not both" : `up to ${r.maxImages} photos`;
  const stays = others.length ? ` The ${what} ${plural ? "stay" : "stays"} on ${listNames(others)}.` : "";
  return `${brand(n)} takes ${takes}.${stays}`;
}

/** A network needs a look in the Write list: a page of it can't go, or a cut waits to be kept. A network that's fine
 *  shows nothing (designer 2026-12-09: only warnings stand out). */
/** What a page or network needs on Write's rail: "problem" (can't go as is, red like Review's marks), "check" (Saella
 *  cut the text, have a look), or null. */
export type Look = "problem" | "check" | null;
export const rowLook = (r: PageRow): Look => (r.problems.length > 0 ? "problem" : r.check ? "check" : null);
export const netLook = (rows: PageRow[], n: SocialNetwork): Look => {
  const looks = rows.filter((r) => r.n === n).map(rowLook);
  return looks.includes("problem") ? "problem" : looks.includes("check") ? "check" : null;
};

/** "1 page", "3 pages". */
export const pagesWord = (k: number) => `${k} ${k === 1 ? "page" : "pages"}`;

/** Media Saella made (mock files are named so): "Made with AI" is ticked for it, and its tile carries a mark. */
export const isAiMedia = (m: SocialMedia) => m.url.startsWith("mock:ai-");

const sameMedia = (x: SocialMedia[], y: SocialMedia[]) => x.length === y.length && x.every((m, i) => m.url === y[i].url);
const samePost = (x: OwnPost, y: OwnPost) => x.text === y.text && sameMedia(x.media, y.media);

/** The own posts read back from a saved post. A page saved with its own post (`SocialTarget.pageOwn`) gets it back.
 *  Of a network's other pages: when one still takes the shared post's fit, the network follows the shared post;
 *  otherwise its first page's version is the network's own post. A page whose version differs from its network's has
 *  its own too (posts saved before page locks, or by the agent). */
export function ownFrom(p: { body: string; media: SocialMedia[]; targets: SocialTarget[] } | null): { own: OwnPosts; pageOwn: PagePosts } {
  const own: OwnPosts = {};
  const pageOwn: PagePosts = {};
  if (!p) return { own, pageOwn };
  for (const n of SUPPORTED_NETWORKS) {
    const ts = p.targets.filter((t) => t.network === n && !t.tiktokDraft);
    if (!ts.length) continue;
    const f = adapt(n, p.body, p.media);
    const fit: OwnPost = { text: f.text, media: f.media };
    // Nothing saved = the shared post as the network takes it.
    const version = (t: SocialTarget): OwnPost => ({ text: t.bodyOverride ?? fit.text, media: t.mediaOverride ?? fit.media });
    const rest = ts.filter((t) => !t.pageOwn);
    for (const t of ts) if (t.pageOwn) pageOwn[t.accountId] = version(t);
    if (!rest.length) continue;
    const follows = rest.some((t) => samePost(version(t), fit));
    const net = follows ? fit : version(rest[0]);
    if (!follows) own[n] = net;
    for (const t of rest) if (!samePost(version(t), net)) pageOwn[t.accountId] = version(t);
  }
  return { own, pageOwn };
}

/** A TikTok page that posts still has a pick to make (who can see it, the brand label). */
export function needsPick(r: PageRow, choices: Readonly<Record<number, TiktokChoice>>) {
  return r.n === "tiktok" && !r.drafts && !r.problems.length && tiktokMissing(choices[r.a.id] ?? NEW_TIKTOK) !== null;
}

/** A page the post was for that can't take it now: `off` disconnected (else no permission), `fix` Connect brings it back. */
export type AwayPage = { name: string; off: boolean; fix: boolean };
/** "Northwind Clay (Instagram) is left out: it's disconnected." */
export const awayText = (away: AwayPage[]) => {
  const why = away.every((p) => p.off) ? "disconnected" : away.some((p) => p.off) ? null : "no permission";
  const one = away.length === 1;
  const tail = !why ? "" : why === "disconnected" ? `: ${one ? "it's" : "they're"} disconnected` : ": no permission to post";
  return `${one ? `${away[0].name} is` : `${away.length} pages are`} left out${tail}.`;
};
