import { NOW } from "./constants";

// Create › Videos (mock): data and pure helpers, safe for server pages; the live store is video-store.ts.
// Short AI clips for social posts. One video is one job: describe → Saella makes the clips
// (paid up front, the price shown on the button) → the seller approves each clip (gate 1) → Saella puts them together
// (free) → the seller checks the video (gate 2) → ready to use in a post. Approved clips are never made again; a redo
// costs one clip. Progress is simulated with a timer that starts the first time a video screen opens, so other screens
// never get a toast out of nowhere. Module state: survives moving between screens, resets on reload.
// Backend: real generation runs on a worker; prices, clip count and the providers are open (decisions.md "Chưa chốt").

export type VideoStatus = "draft" | "clips" | "making" | "review" | "ready" | "failed";
export type TemplateId = "showcase" | "promo" | "behind" | "tips";
export type VideoFormat = "9:16" | "1:1" | "16:9";
export type VideoLength = 10 | 15 | 30;
export type Quality = "standard" | "high";
export type Mood = "upbeat" | "calm" | "warm" | "none";

export type Clip = {
  id: string;
  /** What the shot shows, in plain words. */
  shot: string;
  seconds: number;
  state: "making" | "ready" | "approved";
  /** 0–1 while making. */
  progress: number;
  /** How long the clip takes to make (ms, simulated). */
  takes: number;
  redos: number;
  /** Which still stands in for it (mock: no real footage). */
  look: number;
};

export type Track = { id: string; name: string };

export type VideoSettings = {
  name: string;
  template: TemplateId;
  idea: string;
  photos: number;
  format: VideoFormat;
  length: VideoLength;
  mood: Mood;
  text: boolean;
  quality: Quality;
};

/** Posted to YouTube from the Publish step (T2V-06 in the internal PRD: private first, AI disclosure, made for kids,
 *  then a time). YouTube in Accounts is phase 2 (PRD-12 AC-SOC-N-01): the channel is a mock (decisions.md). */
export type YoutubeVisibility = "private" | "unlisted" | "public";
export type YoutubePost = {
  channel: string;
  title: string;
  visibility: YoutubeVisibility;
  /** When it goes live (ISO); null = posted at once. */
  at: string | null;
  ai: boolean;
  kids: boolean;
  url: string;
};
export const YOUTUBE_CHANNEL = { id: "yt1", name: "Northwind Ceramics", handle: "@northwindceramics" };
export const VISIBILITY: { id: YoutubeVisibility; label: string; note: string }[] = [
  { id: "private", label: "Private", note: "Only you" },
  { id: "unlisted", label: "Unlisted", note: "Anyone with the link" },
  { id: "public", label: "Public", note: "Everyone" },
];

export type Video = VideoSettings & {
  id: string;
  status: VideoStatus;
  createdAt: string;
  clips: Clip[];
  tracks: Track[];
  trackId: string | null;
  /** Credits quoted on the Create button. */
  estimate: number;
  /** Credits actually spent: the estimate plus redos. */
  used: number;
  /** Putting it together: 0–1 and how long it takes (ms). */
  making: { progress: number; takes: number } | null;
  /** What the seller asked to change when sending the video back. */
  note: string | null;
  failure: string | null;
  refunded: boolean;
  caption: string | null;
  hashtags: string[];
  youtube: YoutubePost | null;
};

export const TEMPLATES: Record<TemplateId, { label: string; blurb: string; sample: string; defaults: Pick<VideoSettings, "format" | "length" | "mood" | "text"> }> = {
  showcase: {
    label: "Product showcase",
    blurb: "One product, up close.",
    sample: "Our speckled mug in sage green, on a wooden table in morning light.",
    defaults: { format: "9:16", length: 15, mood: "upbeat", text: true },
  },
  promo: {
    label: "Sale or promo",
    blurb: "An offer or a price.",
    sample: "20% off all vases this weekend, bright and quick.",
    defaults: { format: "9:16", length: 10, mood: "upbeat", text: true },
  },
  behind: {
    label: "Behind the scenes",
    blurb: "How you make it.",
    sample: "A morning in the studio: shaping clay, glazing, opening the kiln.",
    defaults: { format: "9:16", length: 30, mood: "warm", text: false },
  },
  tips: {
    label: "Tips",
    blurb: "A quick how-to.",
    sample: "Three ways to keep glazed bowls looking new.",
    defaults: { format: "1:1", length: 30, mood: "calm", text: true },
  },
};
export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];

export const FORMATS: { id: VideoFormat; fits: string; w: number; h: number }[] = [
  { id: "9:16", fits: "Reels, TikTok, Shorts", w: 1080, h: 1920 },
  { id: "1:1", fits: "Feed posts", w: 1080, h: 1080 },
  { id: "16:9", fits: "YouTube, website", w: 1920, h: 1080 },
];
export const LENGTHS: VideoLength[] = [10, 15, 30];
export const MOODS: { id: Mood; label: string }[] = [
  { id: "upbeat", label: "Upbeat" },
  { id: "calm", label: "Calm" },
  { id: "warm", label: "Warm" },
  { id: "none", label: "No music" },
];
export const moodLabel = (m: Mood) => MOODS.find((x) => x.id === m)!.label;

/** Credits per clip by quality (mock prices, decisions.md "Chưa chốt"). One clip covers 5 seconds. */
export const PER_CLIP: Record<Quality, number> = { standard: 3, high: 6 };
export const QUALITY_LABEL: Record<Quality, string> = { standard: "Standard", high: "High" };
export const clipCount = (length: VideoLength) => length / 5;
export const estimateOf = (s: Pick<VideoSettings, "length" | "quality">) => clipCount(s.length) * PER_CLIP[s.quality];
export const perClip = (v: Pick<VideoSettings, "quality">) => PER_CLIP[v.quality];
/** A thumbnail Saella makes with the title on it, each try (mock price, decisions.md "Chưa chốt"). */
export const THUMB_CREDITS = 2;

const SHOTS: Record<TemplateId, string[]> = {
  showcase: ["The mug on a wooden table", "Close-up of the speckles", "A hand lifts it", "Coffee poured in", "Next to its box", "Name and price"],
  promo: ["Vases with the sale price", "Quick cuts of best sellers", "Close-up of the deal", "The shop, busy", "A customer unboxing", "Offer ends Sunday"],
  behind: ["The studio in the morning", "Hands shaping clay", "Glazing up close", "Opening the kiln", "Packing an order", "The team waves"],
  tips: ["A dull, stained bowl", "Tip 1: warm water", "Tip 2: no steel wool", "Tip 3: dry it upright", "The bowl like new", "Save this for later"],
};
const TRACKS: Record<Exclude<Mood, "none">, string[]> = {
  upbeat: ["Bright Market", "Quick Steps", "Sunny Shelf"],
  calm: ["Slow Morning", "Soft Glaze", "Quiet Table"],
  warm: ["Kiln Glow", "Clay Hands", "Home Light"],
};

export const NOW_MS = Date.parse(NOW);
const ago = (min: number) => new Date(NOW_MS - min * 60_000).toISOString();

export function clipsFor(s: Pick<VideoSettings, "template" | "length">, state: Clip["state"] = "making", vid = "x"): Clip[] {
  return SHOTS[s.template].slice(0, clipCount(s.length)).map((shot, i) => ({
    id: `${vid}-c${i + 1}`,
    shot,
    seconds: 5,
    state,
    progress: state === "making" ? 0 : 1,
    // Staggered so they finish one by one (demo speed: 7–13 s each).
    takes: 7_000 + i * 2_000,
    redos: 0,
    look: i,
  }));
}
export function tracksFor(mood: Mood, vid: string): Track[] {
  return mood === "none" ? [] : TRACKS[mood].map((name, i) => ({ id: `${vid}-t${i + 1}`, name }));
}
export function captionFor(v: VideoSettings): { caption: string; hashtags: string[] } {
  const tags: Record<TemplateId, string[]> = {
    showcase: ["#handmade", "#ceramics", "#newarrivals"],
    promo: ["#sale", "#weekenddeal", "#ceramics"],
    behind: ["#behindthescenes", "#pottery", "#madebyhand"],
    tips: ["#tips", "#homecare", "#ceramics"],
  };
  const lead: Record<TemplateId, string> = {
    showcase: "Meet our newest piece, made by hand in small batches.",
    promo: "This weekend only: our favourites at a better price.",
    behind: "From clay to kiln: a morning in our studio.",
    tips: "Keep your bowls looking new with three simple habits.",
  };
  const ask: Record<TemplateId, string> = {
    showcase: "Shop it through the link in our bio.",
    promo: "Tap the link before Sunday night.",
    behind: "Which step surprised you?",
    tips: "Save this for your next wash.",
  };
  return { caption: `${lead[v.template]} ${ask[v.template]}`, hashtags: tags[v.template] };
}

type Seed = VideoSettings & Partial<Omit<Video, keyof VideoSettings>> & { id: string; status: VideoStatus; createdAt: string };
export function seed(s: Seed): Video {
  const estimate = estimateOf(s);
  const done = s.status !== "draft" && s.status !== "clips" && s.status !== "failed";
  const tracks = s.status === "draft" ? [] : tracksFor(s.mood, s.id);
  const cap = s.status === "ready" ? captionFor(s) : { caption: null, hashtags: [] };
  return {
    clips: s.status === "draft" ? [] : clipsFor(s, done ? "approved" : "ready", s.id),
    tracks,
    trackId: tracks[0]?.id ?? null,
    estimate,
    used: s.status === "draft" ? 0 : estimate,
    making: null,
    note: null,
    failure: null,
    refunded: false,
    youtube: null,
    ...cap,
    ...s,
  };
}

const v1 = seed({
  id: "v101",
  name: "Speckled mug, new colours",
  template: "showcase",
  idea: "Our speckled mug in sage green and sand, on a wooden table in morning light.",
  photos: 3,
  format: "9:16",
  length: 15,
  mood: "upbeat",
  text: true,
  quality: "standard",
  status: "clips",
  createdAt: ago(25),
});
// Gate 1 half done: one approved, one waiting, one still being made.
v1.clips[0].state = "approved";
v1.clips[2] = { ...v1.clips[2], state: "making", progress: 0.62, takes: 16_000 };

const v2 = seed({
  id: "v102",
  name: "Kiln day, behind the scenes",
  template: "behind",
  idea: "A morning in the studio: shaping clay, glazing, opening the kiln.",
  photos: 0,
  format: "9:16",
  length: 30,
  mood: "warm",
  text: false,
  quality: "high",
  status: "making",
  createdAt: ago(70),
  making: { progress: 0.47, takes: 40_000 },
});
v2.clips[3].redos = 1;
v2.used = v2.estimate + PER_CLIP.high;

export const SEED: Video[] = [
  v1,
  v2,
  seed({
    id: "v103",
    name: "Weekend sale, 20% off vases",
    template: "promo",
    idea: "20% off all vases this weekend, bright and quick.",
    photos: 2,
    format: "1:1",
    length: 10,
    mood: "upbeat",
    text: true,
    quality: "standard",
    status: "review",
    createdAt: ago(60 * 5),
  }),
  (() => {
    const v = seed({
      id: "v104",
      name: "How to care for glazed bowls",
      template: "tips",
      idea: "Three ways to keep glazed bowls looking new.",
      photos: 1,
      format: "16:9",
      length: 30,
      mood: "calm",
      text: true,
      quality: "standard",
      status: "ready",
      createdAt: ago(60 * 26),
    });
    v.clips[1].redos = 1;
    v.used = v.estimate + PER_CLIP.standard;
    return v;
  })(),
  seed({
    id: "v105",
    name: "Autumn collection teaser",
    template: "showcase",
    idea: "The autumn range in rust and cream, slow turns on a linen cloth.",
    photos: 4,
    format: "9:16",
    length: 15,
    mood: "warm",
    text: true,
    quality: "high",
    status: "ready",
    createdAt: ago(60 * 24 * 3),
    youtube: {
      channel: YOUTUBE_CHANNEL.name,
      title: "Autumn collection teaser",
      visibility: "public",
      at: null,
      ai: true,
      kids: false,
      url: "https://www.youtube.com/watch?v=mock-v105",
    },
  }),
  seed({
    id: "v106",
    name: "Gift sets for Tết",
    template: "promo",
    idea: "Red and gold gift sets for Tết, wrapped and ready to send.",
    photos: 2,
    format: "9:16",
    length: 15,
    mood: "upbeat",
    text: true,
    quality: "standard",
    status: "failed",
    createdAt: ago(60 * 24 * 4),
    failure: "Clip 2 didn't come out right.",
    refunded: true,
    used: 0,
  }),
  seed({
    id: "v107",
    name: "Studio tour",
    template: "behind",
    idea: "",
    photos: 0,
    format: "9:16",
    length: 30,
    mood: "warm",
    text: false,
    quality: "standard",
    status: "draft",
    createdAt: ago(60 * 24 * 6),
  }),
];

/** Time left for something being made (ms). */
export function msLeft(c: Pick<Clip, "progress" | "takes">) {
  return Math.max(0, (1 - c.progress) * c.takes);
}

/** A name from the first words of the idea, else the template. */
export function nameFrom(s: Pick<VideoSettings, "idea" | "template">) {
  const words = s.idea.trim().replace(/[.!?][\s\S]*$/, "").split(/\s+/).filter(Boolean);
  if (!words.length) return TEMPLATES[s.template].label;
  const short = words.slice(0, 6).join(" ").replace(/[,:;]$/, "");
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** A file name for the download (mock). */
export const fileName = (v: Pick<Video, "name">) =>
  `${v.name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}.mp4`;

/** Seeded ids, prerendered so the shared sidebar knows the route at build time. */
export const SEEDED_VIDEOS = SEED.map((v) => ({ id: v.id, name: v.name }));
