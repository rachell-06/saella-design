// One content → Saella fits it to each network → one review (New post, designer 2026-12-03; also the agent's social
// task). Mock transforms only: what the real "adapt" would do per network (length, hashtags, link, media), plus the
// problems left after adapting, said as the fix the user makes ("add a video").
import type { SocialAccount, SocialMedia, SocialNetwork, SocialPost, SocialTarget } from "@/lib/mock/social";
import { brand, checkPost, NETWORK_RULES, textLength } from "./rules";

/** Why a page can't be picked right now, or null when it can. One name for a broken page everywhere: "Disconnected"
 *  + Connect (designer 2026-12-10: Accounts, New post, Insights). No permission (EC-SOC-08) has no fix here: a page admin gives it. */
export function blockedReason(a: SocialAccount): { text: string; fix: string | null; kind: "disconnected" | "permission" } | null {
  // One state for the user (designer 2026-12-09): a page that lost its login, was removed or was turned off is
  // "Disconnected", and Connect brings it back. Checked before permission: reconnecting also asks for it again.
  if (a.login.status === "expired" || a.status === "lost" || a.status === "disabled") return { text: "Disconnected", fix: "Connect", kind: "disconnected" };
  // The login lost its role on the page (EC-SOC-08): only a page admin on the network can fix it, so there is no button
  // here (designer 2026-12-09, option C); Saella checks again by itself and Accounts says how to fix it.
  if (!a.canPublish) return { text: "No permission", fix: null, kind: "permission" };
  return null;
}

/** A page still to post whose account was disconnected meanwhile (or removed with its login): it won't go out there. */
export const pageOff = (t: Pick<SocialTarget, "status">, a: SocialAccount | undefined) => t.status === "queued" && (!a || blockedReason(a)?.kind === "disconnected");
/** How many posts still to go out are waiting for one of these pages (asked before disconnecting them). */
export const waitingFor = (posts: readonly SocialPost[], pageIds: number[]) =>
  posts.filter((p) => p.targets.some((t) => t.status === "queued" && pageIds.includes(t.accountId))).length;

const HASHTAGS = "#handmade #ceramics #tableware";
const URL_RE = /\b(?:https?:\/\/)?[a-z0-9-]+\.[a-z]{2,}(?:\/[^\s,]*)?/gi;

/** Cut at the last whole word that fits, with an ellipsis. */
function fit(text: string, max: number) {
  if (textLength(text) <= max) return text;
  const cut = Array.from(text)
    .slice(0, max - 1)
    .join("");
  return `${cut.slice(0, cut.lastIndexOf(" ")).trimEnd()}…`;
}

/** A sentence that must survive a cut: it carries a link or a code (the offer people act on). */
const KEEP_RE = new RegExp(`${URL_RE.source}|\\bcode\\b`, "i");
/** Sentences, grouped by paragraph. */
const sentencesOf = (text: string) => text.split(/\n{2,}/).map((p) => p.split(/(?<=[.!?])[ \t]+/).filter((x) => x.trim()));
const joinSentences = (paras: string[][]) =>
  paras
    .map((p) => p.join(" ").trim())
    .filter(Boolean)
    .join("\n\n");

/** Fit to `max` the way a person would (H3, QC 2026-12-07): drop whole sentences from the end, never the opening one
 *  nor one that carries a link or a code; only if that still doesn't fit, cut at a word. */
function fitSentences(text: string, max: number) {
  if (textLength(text) <= max) return text;
  const paras = sentencesOf(text);
  const units = paras.flatMap((p, pi) => p.map((t, si) => ({ t, pi, keep: (pi === 0 && si === 0) || KEEP_RE.test(t), drop: false })));
  const build = () => joinSentences(paras.map((_, pi) => units.filter((u) => u.pi === pi && !u.drop).map((u) => u.t)));
  for (let i = units.length - 1; i >= 0 && textLength(build()) > max; i--) if (!units[i].keep) units[i].drop = true;
  return fit(build(), max);
}

/** What Saella changed, in a few words; `why` (the network's rule) shows on hover. */
export type Note = { text: string; why?: string };
/** `cut`: Saella dropped some of the user's words to fit the network. Shown on its tab and by the buttons until the
 *  user keeps it or edits it (PRD-12 AC-SOC-P-02: never cut silently). It is also one of `notes`. */
export type Adapted = { text: string; media: SocialMedia[]; notes: Note[]; cut?: Note };

/** The network's version of the shared content, as Saella would adapt it (mock). */
export function adapt(n: SocialNetwork, text: string, media: SocialMedia[]): Adapted {
  const r = NETWORK_RULES[n];
  const notes: Note[] = [];
  const note = (text: string, why?: string) => {
    notes.push({ text, why });
    return notes[notes.length - 1];
  };
  let cut: Note | undefined;
  let t = text.trim();
  const hasTags = /(^|\s)#\w/.test(t);
  switch (n) {
    case "instagram":
      if (new RegExp(URL_RE.source, "i").test(t)) {
        // Links don't click in Instagram captions: take the link out (the rest of its sentence stays, unless only a
        // lead-in like "Shop the set:" is left) and add "Link in bio." Said as what Saella did (L4): it removed the link,
        // it never touches the bio.
        t = joinSentences(
          sentencesOf(t).map((p) =>
            p.flatMap((x) => {
              if (!new RegExp(URL_RE.source, "i").test(x)) return [x];
              const rest = x.replace(new RegExp(URL_RE.source, "gi"), "").replace(/\s{2,}/g, " ").trim();
              return rest.replace(/[:\s.!?,–-]+$/, "").split(/\s+/).filter(Boolean).length >= 4 ? [rest] : [];
            })
          )
        );
        t = `${t}\n\nLink in bio.`;
        note("removed the link", `${brand(n)} posts can't have links. Added “Link in bio.”`);
      }
      if (!hasTags && t) {
        t = `${t}\n\n${HASHTAGS}`;
        note("added hashtags");
      }
      break;
    case "tiktok": {
      // A short caption over the video: the first sentence, plus any sentence with a code (links don't click there).
      const all = t.split(/\n+|(?<=[.!?])\s+/).filter((x) => x.trim());
      const kept = all.filter((x, i) => i === 0 || (/\bcode\b/i.test(x) && !new RegExp(URL_RE.source, "i").test(x)));
      const first = kept.join(" ");
      if (kept.length < all.filter((x) => !/^\s*#/.test(x)).length) cut = note("kept the first sentence", `${brand(n)} shows a short caption over the video`);
      t = first && !/(^|\s)#\w/.test(first) ? `${first} #ceramics #handmade #pottery` : first; // inline, as TikTok shows them
      if (!/(^|\s)#\w/.test(first) && first) note("added hashtags");
      break;
    }
    case "linkedin":
      if (hasTags) {
        t = t.replace(/(^|\s)#\w+/g, "").replace(/\n{3,}/g, "\n\n").trim();
        note("removed hashtags", `Hashtags read as spam on ${brand(n)}`);
      }
      break;
    case "pinterest": {
      const [head = "", ...rest] = t.split("\n");
      if (textLength(head) > 100) {
        t = [fitSentences(head, 100), ...rest].join("\n");
        cut = note("shortened the title", `${brand(n)} titles fit 100 characters`);
      }
      break;
    }
  }
  if (textLength(t) > r.maxText) {
    t = fitSentences(t, r.maxText);
    cut = note(`cut it to ${r.maxText.toLocaleString("en-US")} characters`, `${brand(n)} takes up to ${r.maxText.toLocaleString("en-US")} characters`);
  }
  // Media: only what the network takes.
  const images = media.filter((m) => m.kind === "image");
  const videos = media.filter((m) => m.kind === "video");
  let m = media;
  if (r.videoOnly) m = videos.slice(0, 1);
  else if (!r.video) m = images.slice(0, r.maxImages);
  else if (!r.mixMedia && videos.length && images.length) m = images.slice(0, r.maxImages);
  else m = media.slice(0, r.maxImages || media.length);
  // Said as what Saella did to the user's files and why (designer 2026-12-03: "Video only" read as a rule, not an action).
  if (m.length > 0) {
    const keptImages = m.filter((x) => x.kind === "image").length;
    const keptVideos = m.length - keptImages;
    const why = r.videoOnly
      ? `${brand(n)} takes video only`
      : !r.video
        ? `${brand(n)} takes photos only`
        : `${brand(n)} can't mix photos and video`;
    if (keptVideos < videos.length) note("removed video", why);
    if (keptImages === 0 && images.length) note("removed photos", why);
    else if (keptImages < images.length) note(`kept ${keptImages} photos`, `${brand(n)} takes up to ${keptImages}`);
  }
  return { text: t, media: m, notes, cut };
}

export type Problem = { text: string; fix: string; add?: "image" | "video" };

/** What still blocks this network after adapting, worded as the fix (checkPost errors, rules.ts). */
export function problemsOf(n: SocialNetwork, text: string, media: SocialMedia[]): Problem[] {
  const b = brand(n);
  const out: Problem[] = [];
  for (const i of checkPost(n, text, media)) {
    if (i.level !== "error") continue;
    if (/needs a video|Use one video/.test(i.text)) out.push({ text: `${b} needs a video`, fix: "add a video", add: "video" });
    // Every problem comes with its fix (designer 2026-12-03: a warning with no action). Media the network can't use (a
    // video on Pinterest) still leaves it empty, so say what it takes and offer to add it.
    else if (/needs a photo or a video/.test(i.text))
      out.push({ text: NETWORK_RULES[n].video ? `${b} needs a photo or video` : `${b} needs a photo`, fix: "add a photo", add: "image" });
    else if (/characters/.test(i.text)) out.push({ text: i.text, fix: "shorten the text" });
    else if (/hashtags/.test(i.text)) out.push({ text: i.text, fix: "edit the text" });
    else if (/Write something/.test(i.text)) continue;
    else out.push({ text: i.text, fix: "change the media" });
  }
  return out;
}

export const PHOTO = (k: number): SocialMedia => ({ kind: "image", url: `mock:photo-${k}`, width: 1080, height: 1350 });
