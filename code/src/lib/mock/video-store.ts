import { useSyncExternalStore } from "react";
import { spendCredits } from "./credits";
import type { SocialMedia } from "./social";
import {
  FORMATS,
  NOW_MS,
  SEED,
  captionFor,
  clipsFor,
  estimateOf,
  perClip,
  seed,
  THUMB_CREDITS,
  tracksFor,
  YOUTUBE_CHANNEL,
  type Video,
  type VideoSettings,
  type YoutubePost,
} from "./videos";

// Create › Videos (mock): the session's videos and the simulated work. Progress moves on a timer that starts the
// first time a video screen opens, so other screens never get a toast out of nowhere. Module state: survives moving
// between screens, resets on reload.

let videos: readonly Video[] = SEED;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function set(next: readonly Video[]) {
  videos = next;
  emit();
}
const patch = (id: string, f: (v: Video) => Video) => set(videos.map((v) => (v.id === id ? f(v) : v)));

/** Something finished while the seller may be elsewhere: the app frame turns it into a toast (VideoJobs). */
export type VideoEvent = { kind: "clips-ready" | "video-ready"; id: string; name: string };
const eventListeners = new Set<(e: VideoEvent) => void>();
export function onVideoEvent(l: (e: VideoEvent) => void) {
  eventListeners.add(l);
  return () => void eventListeners.delete(l);
}
const fire = (e: VideoEvent) => eventListeners.forEach((l) => l(e));

// The simulated work: every tick moves clips and the put-together forward. Starts with the first video screen.
const TICK = 250;
let timer: number | null = null;
let last = 0;
function busy() {
  return videos.some((v) => v.status === "making" || (v.status === "clips" && v.clips.some((c) => c.state === "making")));
}
function tick() {
  const now = Date.now();
  const dt = now - last;
  last = now;
  const events: VideoEvent[] = [];
  const next = videos.map((v) => {
    if (v.status === "clips" && v.clips.some((c) => c.state === "making")) {
      const clips = v.clips.map((c) => {
        if (c.state !== "making") return c;
        const progress = Math.min(1, c.progress + dt / c.takes);
        return progress >= 1 ? { ...c, state: "ready" as const, progress: 1 } : { ...c, progress };
      });
      if (!clips.some((c) => c.state === "making")) events.push({ kind: "clips-ready", id: v.id, name: v.name });
      return { ...v, clips };
    }
    if (v.status === "making" && v.making) {
      const progress = Math.min(1, v.making.progress + dt / v.making.takes);
      if (progress >= 1) {
        events.push({ kind: "video-ready", id: v.id, name: v.name });
        return { ...v, status: "review" as const, making: null };
      }
      return { ...v, making: { ...v.making, progress } };
    }
    return v;
  });
  set(next);
  events.forEach(fire);
  if (!busy()) stopTicker();
}
function startTicker() {
  if (typeof window === "undefined" || timer !== null || !busy()) return;
  last = Date.now();
  timer = window.setInterval(tick, TICK);
}
function stopTicker() {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  startTicker();
  return () => void listeners.delete(l);
};

// The YouTube channel Saella posts to (mock: one connected). `?youtube=none` on the first load previews "not
// connected"; the server and hydration render the connected one.
type Channel = typeof YOUTUBE_CHANNEL;
let channel: Channel | null =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("youtube") === "none" ? null : YOUTUBE_CHANNEL;
export function useYoutubeChannel() {
  return useSyncExternalStore(subscribe, () => channel, () => YOUTUBE_CHANNEL as Channel | null);
}
export function connectYoutube() {
  channel = YOUTUBE_CHANNEL;
  emit();
}

/** Every video, newest first; the first render (server and hydration) sees the seed. */
export function useVideos() {
  return useSyncExternalStore(subscribe, () => videos, () => SEED);
}
export function readVideo(id: string | null | undefined) {
  return id ? (videos.find((v) => v.id === id) ?? null) : null;
}


let seq = 0;
/** "Now" in mock time: the seed's NOW plus the time since the page loaded. */
const LOADED = typeof window === "undefined" ? 0 : Date.now();
const mockNow = () => new Date(NOW_MS + (Date.now() - LOADED)).toISOString();


export const videoActions = {
  /** Saves the form as a draft (new or the one being edited). Returns its id. */
  saveDraft(s: VideoSettings, draftId?: string | null) {
    const existing = draftId ? readVideo(draftId) : null;
    if (existing && existing.status === "draft") {
      patch(existing.id, (v) => ({ ...v, ...s, estimate: estimateOf(s) }));
      return existing.id;
    }
    const id = `v${200 + ++seq}`;
    set([seed({ ...s, id, status: "draft", createdAt: mockNow() }), ...videos]);
    return id;
  },
  /** Pays the estimate and starts the clips. Returns the id, or null when the balance is short (nothing spent). */
  create(s: VideoSettings, draftId?: string | null) {
    const estimate = estimateOf(s);
    if (!spendCredits(estimate, { kind: "video", label: `Video · ${s.name}` })) return null;
    const draft = draftId ? readVideo(draftId) : null;
    const id = draft && draft.status === "draft" ? draft.id : `v${200 + ++seq}`;
    const tracks = tracksFor(s.mood, id);
    const video: Video = {
      ...s,
      id,
      status: "clips",
      createdAt: mockNow(),
      clips: clipsFor(s, "making", id),
      tracks,
      trackId: tracks[0]?.id ?? null,
      estimate,
      used: estimate,
      making: null,
      note: null,
      failure: null,
      refunded: false,
      caption: null,
      hashtags: [],
      youtube: null,
    };
    set([video, ...videos.filter((v) => v.id !== id)]);
    startTicker();
    return id;
  },
  approve(id: string, clipId: string, on: boolean) {
    patch(id, (v) => ({ ...v, clips: v.clips.map((c) => (c.id === clipId && c.state !== "making" ? { ...c, state: on ? "approved" : "ready" } : c)) }));
  },
  approveAll(id: string) {
    patch(id, (v) => ({ ...v, clips: v.clips.map((c) => (c.state === "ready" ? { ...c, state: "approved" } : c)) }));
  },
  /** Makes one clip again for one clip's price. False when the balance is short (nothing spent). */
  redo(id: string, clipId: string) {
    const v = readVideo(id);
    if (!v) return false;
    const cost = perClip(v);
    if (!spendCredits(cost, { kind: "video", label: `Clip redo · ${v.name}` })) return false;
    patch(id, (x) => ({
      ...x,
      used: x.used + cost,
      clips: x.clips.map((c) => (c.id === clipId ? { ...c, state: "making", progress: 0, takes: 9_000, redos: c.redos + 1, look: c.look + 3 } : c)),
    }));
    startTicker();
    return true;
  },
  pickTrack(id: string, trackId: string) {
    patch(id, (v) => ({ ...v, trackId }));
  },
  /** Every clip approved: Saella puts the video together (free). */
  putTogether(id: string) {
    patch(id, (v) => ({ ...v, status: "making", note: null, making: { progress: 0, takes: 20_000 } }));
    startTicker();
  },
  /** Stops putting it together: back to the clips, all still approved. */
  stop(id: string) {
    patch(id, (v) => ({ ...v, status: "clips", making: null }));
  },
  /** Gate 2 said no: back to the clips with the note. */
  sendBack(id: string, note: string) {
    patch(id, (v) => ({ ...v, status: "clips", note: note.trim() || null }));
  },
  /** Gate 2 said yes: the video is ready, with a post text to start from. */
  approveVideo(id: string) {
    patch(id, (v) => ({ ...v, status: "ready", ...captionFor(v) }));
  },
  /** Posts a ready video to YouTube, now or at a time (mock: the link is made up). */
  publishYoutube(id: string, post: Omit<YoutubePost, "url">) {
    patch(id, (v) => ({ ...v, youtube: { ...post, url: `https://www.youtube.com/watch?v=mock-${v.id}` } }));
  },
  /** Pays for one thumbnail Saella makes (first try or a redo). False when short. */
  makeThumbnail(id: string) {
    const v = readVideo(id);
    if (!v) return false;
    if (!spendCredits(THUMB_CREDITS, { kind: "video", label: `Thumbnail · ${v.name}` })) return false;
    patch(id, (x) => ({ ...x, used: x.used + THUMB_CREDITS }));
    return true;
  },
  /** A failed video starts again, paid again (the first try was refunded). False when short. */
  retry(id: string) {
    const v = readVideo(id);
    if (!v) return false;
    if (!spendCredits(v.estimate, { kind: "video", label: `Video · ${v.name}` })) return false;
    patch(id, (x) => ({ ...x, status: "clips", failure: null, refunded: false, used: x.estimate, clips: clipsFor(x, "making", x.id) }));
    startTicker();
    return true;
  },
};

/** What New post starts from when a video is used in a post (`/social/new?video=`). */
export function videoForPost(id: string | null) {
  const v = readVideo(id);
  if (!v || v.status !== "ready") return null;
  const f = FORMATS.find((x) => x.id === v.format)!;
  const media: SocialMedia = { kind: "video", url: `mock:ai-video-${v.id}`, width: f.w, height: f.h, durationS: v.length };
  return { media, text: [v.caption, v.hashtags.join(" ")].filter(Boolean).join("\n\n") };
}

