"use client";

// New post in three steps (designer 2026-12-09, approved sketch; was one page with the preview beside it since
// 2026-12-04): 1 Pages (collection, optional name, where it goes) → 2 Write (shared text, each page's own text, Saella
// writes or changes it) → 3 Review & send (each page's preview, TikTok settings per account, when). No review step
// (PRD-12 US-SOC-A dropped 2026-12-08). Saella never publishes by itself: only the user's click does. Leaving with
// something written keeps it as a draft. The step sits in the URL (?step=write|review), so reload and Back work.
// QC 2026-12-07 still holds: a page with a problem doesn't block the others (BR-RULE-SOC-05); a cut Saella made shows
// until the user keeps or edits it; a taken time is flagged; edits to a scheduled post ask before leaving; what's
// typed survives a reload (sessionStorage) and the tab warns before closing. No action is ever silently disabled: a
// click says what's missing, where.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeftIcon, FileQuestionIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { Stepper } from "@/components/saella/stepper";
import { UnsavedDialog } from "@/components/saella/unsaved-dialog";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { LockedTip } from "@/components/saella/locked-tip";
import { type LeaveTarget, requestLeave, useLeaveGuard } from "@/lib/leave-guard";
import { focusField, useFocusReturn } from "@/lib/use-focus-return";
import { addCredits, readCreditBalance, spendCredits } from "@/lib/mock/credits";
import { CURRENT_USER } from "@/lib/mock/constants";
import { localIso, type SocialMedia, type SocialNetwork, type SocialPost, type SocialTarget } from "@/lib/mock/social";
import { newId, socialActions, useSocial } from "@/lib/mock/social-store";
import { videoForPost } from "@/lib/mock/video-store";
import { cn } from "@/lib/utils";
import { adapt, blockedReason } from "../../_components/adapt";
import { studyTimes } from "../../_components/best-times";
import { mockDraft, type Tone } from "../../_components/draft";
import {
  addDays,
  asDayKey,
  bestTime,
  clashAt,
  dayKey,
  freeSlotOn,
  hhmm,
  minuteOfDay,
  nextFreeSlot,
  NOW_MS,
  phaseOf,
  postHref,
  sendStatus,
  targetAt,
  timeParts,
  TODAY_KEY,
  whenShort,
  whenOf,
  whenText,
  withTimes,
} from "../../_components/model";
import { postActions } from "../../_components/post-ops";
import { reconnectLogin } from "../../_components/reconnect";
import { brand, NETWORK_RULES, postName } from "../../_components/rules";
import {
  awayText,
  buildRows,
  isAiMedia,
  listNames,
  needsPick,
  ownFrom,
  pickedOf,
  STEP_KEYS,
  STEPS,
  type AwayPage,
  type OwnPost,
  type OwnPosts,
  type PagePosts,
  type PageRow,
  type PickedAt,
  type Step,
  type When,
} from "./compose-model";
import { CREDITS, SaellaPanel, type QuickChange } from "./saella-panel";
import { pageName } from "./page-rail";
import { StepPages } from "./step-pages";
import { StepReview } from "./step-review";
import { StepWrite, type Making, type Where } from "./step-write";
import { NEW_TIKTOK, tiktokMissing, type TiktokChoice } from "./tiktok-card";

/** What's being written, kept for the tab so a reload doesn't lose it (M10). One slot: the composer open now. */
const AUTOSAVE = "saella.post.autosave";
type Autosave = {
  key: string;
  text: string;
  /** Saella's pictures and samples only; `lost` names what the user added from the computer (gone with the page). */
  media?: SocialMedia[];
  lost?: "photo" | "photos" | "video" | "photos and videos" | null;
  aiMade?: boolean;
  own: OwnPosts;
  /** Pages with their own post, by page id. */
  pageOwn?: PagePosts;
  accepted: Partial<Record<SocialNetwork, string>>;
  picked: number[] | null;
  collection: number | null;
  title: string;
  tiktokDrafts?: number[];
  when: When;
  date: string;
  time: string;
  perNet?: boolean;
  netAt?: Partial<Record<SocialNetwork, PickedAt>>;
  timeSet?: boolean;
  brief: string;
  aiFrom: string | null;
};
/** Samples outlive a reload, files picked from the computer don't. */
const keepsOn = (m: SocialMedia) => m.url.startsWith("mock:");
const lostOf = (files: SocialMedia[]): Autosave["lost"] => {
  const videos = files.filter((m) => m.kind === "video").length;
  if (!files.length) return null;
  if (!videos) return files.length > 1 ? "photos" : "photo";
  return videos === files.length ? "video" : "photos and videos";
};
const clearAutosave = () => {
  try {
    sessionStorage.removeItem(AUTOSAVE);
  } catch {}
};

/** The toast's "left out" line, first sentence of each reason: "Instagram left out: it needs a photo or video."; several
 *  networks: "Left out: Instagram needs a photo or video; TikTok needs a video." */
const leftOut = (blocked: PageRow[]) => {
  const byNet = [...new Map(blocked.map((r) => [r.n, r])).values()];
  const why = (r: PageRow) => r.problems[0].text.split(". ")[0].replace(/\.$/, "");
  if (byNet.length > 1) return `Left out: ${byNet.map(why).join("; ")}.`;
  const [r] = byNet;
  const b = brand(r.n);
  const text = why(r);
  // "Instagram needs a photo" → "it needs a photo"; "Instagram: the text is…" → "the text is…".
  const rest = text.startsWith(`${b}: `) ? text.slice(b.length + 2) : text.startsWith(`${b} `) ? text.slice(b.length + 1) : null;
  const reason = rest === null ? text : /^(needs|takes|can't)\b/.test(rest) ? `it ${rest}` : rest;
  return `${b} left out: ${reason}.`;
};

/** Longest brief Saella takes. */
const BRIEF_MAX = 1000;
/** Saella's mock pause while it writes or changes the text, and while it makes a picture or a video. */
const AI_MS = 900;
const MEDIA_MS = 2500;
/** What a network takes, for Saella's picture and video. */
const takesKind = (n: SocialNetwork, k: SocialMedia["kind"]) => (k === "video" ? NETWORK_RULES[n].video : NETWORK_RULES[n].maxImages > 0);
/** A picture or video Saella made, in place of the last one it made there. */
const withAi = (list: SocialMedia[], item: SocialMedia) => [...list.filter((x) => !(isAiMedia(x) && x.kind === item.kind)), item];
/** "Instagram's own post", "Instagram and Threads their own posts". */
const ownPostOf = (nets: SocialNetwork[]) => `${listNames(nets.map(brand))} ${nets.length > 1 ? "their own posts" : "its own post"}`;
const DESCRIPTION = "One post, tailored for every page.";
const pages = (n: number) => `${n} ${n === 1 ? "page" : "pages"}`;

/** Reads which post to edit or copy from the URL. A post that isn't there says so instead of opening a blank "New
 *  post" (L12); each post gets its own composer, so moving from ?edit= to ?duplicate= never keeps the old one. */
export function ComposeScreen() {
  const params = useSearchParams();
  const { posts } = useSocial();
  const editId = Number(params.get("edit")) || null;
  const dupId = Number(params.get("duplicate")) || null;
  const wanted = editId ?? dupId;
  const found = wanted !== null ? posts.find((p) => p.id === wanted) : undefined;
  if (wanted !== null && !found) return <PostNotFound editing={editId !== null} />;
  // A post that already went out (or was tried) can't change: the row and the sheet offer no Edit, and an old link
  // mustn't put it back on the schedule. Duplicate makes a new one.
  if (editId !== null && found && !postActions(found).edit) return <PostLocked id={found.id} />;
  return <Composer key={editId ? `edit:${editId}` : dupId ? `dup:${dupId}` : "new"} params={params} />;
}

/** The composer over Posts (designer 2026-12-08): "New post" opens it in a large modal instead of leaving the page.
 *  `query` takes what the page would read from its URL (?collection=, ?date=, ?time=); the step lives in the modal.
 *  /social/new stays the page for links (the agent, edits, duplicates). */
type ModalHost = {
  onClose: () => void;
  onDone: (id: number) => void;
  /** Where focus goes on closing when what opened it is gone (Edit in a post's sheet). */
  focusAfter?: () => HTMLElement | null;
};
export function ComposeDialog({ query, ...modal }: { query: string } & ModalHost) {
  const params = useMemo(() => new URLSearchParams(query), [query]);
  return <Composer params={params} modal={modal} />;
}

function PostLocked({ id }: { id: number }) {
  return (
    <>
      <PageHeader title="Edit post" description={DESCRIPTION} breadcrumbs={[{ label: "Posts", href: "/social" }]} />
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileQuestionIcon />
          </EmptyMedia>
          <EmptyTitle>This post already went out</EmptyTitle>
          <EmptyDescription>It can&apos;t change now. Duplicate it to post a new version.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button variant="outline" asChild>
            <Link href={`/social?post=${id}`}>See the post</Link>
          </Button>
          <Button asChild>
            <Link href={`/social/new?duplicate=${id}`}>Duplicate</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </>
  );
}

function PostNotFound({ editing }: { editing: boolean }) {
  return (
    <>
      <PageHeader title={editing ? "Edit post" : "Duplicate post"} description={DESCRIPTION} breadcrumbs={[{ label: "Posts", href: "/social" }]} />
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileQuestionIcon />
          </EmptyMedia>
          <EmptyTitle>Post not found</EmptyTitle>
          <EmptyDescription>It may have been deleted. Find it in Posts, or write a new one.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button variant="outline" asChild>
            <Link href="/social">Back to Posts</Link>
          </Button>
          <Button asChild>
            <Link href="/social/new">New post</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </>
  );
}

/** The mock "change" Saella makes for a quick chip or the user's words (designer 2026-12-09, "Want a change?"). */
function changed(change: string, current: string, brief: string, nets: SocialNetwork[]) {
  const tones: Partial<Record<string, Tone>> = { Shorter: "concise", Friendlier: "friendly", "More excited": "excited" };
  const tone = tones[change];
  if (tone) return mockDraft(brief, tone, nets);
  if (change === ("Add a question" as QuickChange)) return `${current.trimEnd()}\n\nWhich one would you pick?`;
  // The user's own words: a few things the mock understands; anything else, a fresh friendly version.
  if (/price|cost/i.test(change)) return `${current.trimEnd()}\n\nEach mug is 350,000₫.`;
  if (/hashtag/i.test(change)) return `${current.trimEnd()} #handmade`;
  if (/emoji/i.test(change)) return `✨ ${current.trimStart()}`;
  return mockDraft(brief, "friendly", nets);
}

function Composer({ params, modal }: { params: Pick<URLSearchParams, "get" | "toString">; modal?: ModalHost }) {
  const router = useRouter();
  const { posts, accounts, collections } = useSocial();

  // ?edit= rewrites a post in place; ?duplicate= starts a new one from it; ?collection= files it from the start.
  const editId = Number(params.get("edit")) || null;
  const dupId = Number(params.get("duplicate")) || null;
  const [source] = useState(() => posts.find((p) => p.id === (editId ?? dupId)) ?? null);
  // ?video= starts a new post from a finished video (Create › Videos › Use in a post): the video and its post text.
  const [fromVideo] = useState(() => (source ? null : videoForPost(params.get("video"))));
  const editing = editId !== null && source !== null;
  const duplicating = !editing && dupId !== null && source !== null;
  /** Something was typed, picked or added since the page opened; `sent`: it went out (no draft on leaving). `touched`
   *  is the same as state, for what renders from it (the leave guard). */
  const dirty = useRef(false);
  const sent = useRef(false);
  /** The send or save under way: its button spins, and a second click does nothing. */
  const [sending, setSending] = useState<"post" | "draft" | null>(null);
  const [touched, setTouched] = useState(false);
  const touch = () => {
    dirty.current = true;
    setTouched(true);
  };
  const future = !!source?.scheduledAt && Date.parse(source.scheduledAt) > NOW_MS;
  /** Editing a post that is already on its way (scheduled): leaving asks, it never saves by itself. */
  const liveEdit = editing && phaseOf(source!) !== "draft";
  const modeKey = editing ? `edit:${editId}` : duplicating ? `dup:${dupId}` : fromVideo ? `video:${params.get("video")}` : "new";

  // ── Step 1 · Pages. Every connected page starts ticked (designer 2026-12-09); an edit or a copy starts with its own.
  const usable = (id: number) => {
    const a = accounts.find((x) => x.id === id);
    return !!a && !blockedReason(a);
  };
  const [ownPicked, setOwnPicked] = useState<number[] | null>(() => (source ? source.targets.map((t) => t.accountId) : null));
  const picked = ownPicked ?? accounts.filter((a) => !blockedReason(a)).map((a) => a.id);
  const chosen = accounts.filter((a) => picked.includes(a.id) && usable(a.id));
  const [collection, setCollection] = useState<number | null>(() => {
    if (source) return source.collectionId;
    const id = Number(params.get("collection")) || null;
    return id !== null && collections.some((c) => c.id === id) ? id : null;
  });
  /** The collection, while it still exists (one deleted meanwhile counts as none). */
  const col = collection !== null && collections.some((c) => c.id === collection) ? collection : null;
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [title, setTitle] = useState(editing ? (source?.title ?? "") : "");

  // ── Step 2 · Write. One shared post; a network may have its own (locked, designer 2026-12-09), and so may a page
  // (locked, 2026-12-17).
  const [text, setText] = useState(source?.body ?? fromVideo?.text ?? "");
  const [media, setMedia] = useState<SocialMedia[]>(source?.media ?? (fromVideo ? [fromVideo.media] : []));
  const [readBack] = useState(() => ownFrom(source));
  const [own, setOwn] = useState<OwnPosts>(readBack.own);
  const [pageOwn, setPageOwn] = useState<PagePosts>(readBack.pageOwn);
  /** Cuts the user kept, by network: the shortened text they saw (a new cut after more typing asks again). */
  const [accepted, setAccepted] = useState<Partial<Record<SocialNetwork, string>>>({});
  /** The own posts of the picked pages (a page unticked on step 1 keeps its own post, but it doesn't go). */
  const chosenOwn = () => chosen.flatMap((a) => (pageOwn[a.id] ? [pageOwn[a.id]] : []));
  /** The media is marked as made with AI (AC-SOC-P-06): Instagram carries its AI label. */
  const [aiMade, setAiMade] = useState(source?.aiMade ?? !!fromVideo);
  // The post carries the AI label when Saella made any of its media (always, designer 2026-12-10), or when the user
  // ticked Made with AI for media they brought.
  const ownMedia = [...Object.values(own), ...chosenOwn()].flatMap((o) => o?.media ?? []);
  const labelled = media.some(isAiMedia) || ownMedia.some(isAiMedia) || (aiMade && media.length + ownMedia.length > 0);
  /** TikTok pages that get the video in their TikTok drafts instead of a post (PRD-12 AC-SOC-P-09), by page id. */
  const [tiktokDrafts, setTiktokDrafts] = useState<number[]>(() => (source?.targets ?? []).filter((t) => t.tiktokDraft).map((t) => t.accountId));
  /** Each TikTok account's choices (AC-SOC-P-11): fresh every time, nothing picked for the user. */
  const [tiktok, setTiktok] = useState<Record<number, TiktokChoice>>({});
  // Pages this post was for that can't take it now (disconnected after it was scheduled): said on Review and in the
  // toast, never dropped in silence. One removed with its whole login is known by its network only.
  const away: AwayPage[] = [
    ...accounts.filter((a) => picked.includes(a.id)).flatMap((a) => {
      const why = blockedReason(a);
      return why ? [{ name: `${a.name} (${brand(a.network)})`, off: why.kind === "disconnected", fix: !!why.fix }] : [];
    }),
    ...(source?.targets ?? [])
      .filter((t) => picked.includes(t.accountId) && !accounts.some((a) => a.id === t.accountId))
      .map((t) => ({ name: `A ${brand(t.network)} page`, off: true, fix: false })),
  ];
  const pickedNets = [...new Set(chosen.map((a) => a.network))];
  const written = (p: OwnPost | undefined) => !!p && (p.text.trim().length > 0 || p.media.length > 0);
  const hasContent = text.trim().length > 0 || media.length > 0 || pickedNets.some((n) => written(own[n])) || chosenOwn().some(written);

  const rows = buildRows({ chosen, text, media, own, pageOwn, accepted, tiktokDrafts, hasContent });
  const nets = [...new Set(rows.map((r) => r.n))];
  /** Networks some page still takes the network's version from (not every page has its own post). */
  const liveNets = nets.filter((n) => rows.some((r) => r.n === n && !r.pageOwn));
  /** Networks that follow the shared post. */
  const openNets = liveNets.filter((n) => !own[n]);
  // One page's problem never blocks the others (BR-RULE-SOC-05, EC-SOC-10): the ready ones go, the rest stay out.
  const blocked = rows.filter((r) => r.problems.length);
  const going = rows.filter((r) => !r.problems.length);
  const partial = blocked.length > 0 && going.length > 0;

  // Saella writes (designer 2026-12-09: its panel beside the editor; once it wrote, the changes show there too).
  const [brief, setBrief] = useState("");
  const [briefError, setBriefError] = useState<string | null>(null);
  const [tone, setTone] = useState<Tone>("friendly");
  /** Networks turned off under "Write for" (every picked network is on until turned off). */
  const [aiSkip, setAiSkip] = useState<SocialNetwork[]>([]);
  const [forError, setForError] = useState(false);
  const [ask, setAsk] = useState<{ image: boolean; video: boolean }>({ image: false, video: false });
  /** Pictures and videos Saella is making now (a spinner tile where each will land). */
  const [making, setMaking] = useState<(Making & { item: SocialMedia })[]>([]);
  const aiSeq = useRef(0);
  const [writing, setWriting] = useState(false);
  const [aiFrom, setAiFrom] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  /** Not enough credits for the last ask: how many more. */
  const [short, setShort] = useState<number | null>(null);
  const [topUp, setTopUp] = useState(false);
  /** Why Save draft, Schedule and Publish wait: what Saella is doing was paid for, so it lands in the post first. */
  const waiting = writing
    ? "Saella is still writing your post."
    : changing
      ? "Saella is still changing your post."
      : making.length
        ? `Saella is still making your ${making.some((m) => m.kind === "video") ? "video" : "picture"}.`
        : undefined;

  // ── Step 3 · When (designer 2026-12-09): Now, or Schedule at one time for every page or a time per network (pages
  // of one network share it; PRD-12 keeps `scheduled_at` per target). "Use best times" fills each network's from its
  // pages' posting times. A duplicate never takes the original's time: both would go out at once to the same pages
  // (designer 2026-12-04).
  const keepTime = editing && !!source?.scheduledAt && future;
  const skip = editing ? source!.id : undefined;
  // ?date= (a day clicked on Posts › Schedule) and ?time= (a half hour on the Week grid): Schedule opens with that day,
  // at that time or the pages' first free slot that day. Past days and edits ignore it.
  const pickedDay = asDayKey(params.get("date"));
  const day = !editing && pickedDay && pickedDay >= TODAY_KEY ? pickedDay : null;
  const pickedTime = params.get("time");
  const dayTime =
    day && pickedTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(pickedTime) && Date.parse(localIso(day, pickedTime)) > NOW_MS ? pickedTime : null;
  const [when, setWhen] = useState<When>("schedule");
  // Otherwise the first time free on every page, so the card doesn't open on a clash; none: tomorrow 9 AM.
  const [first] = useState(() => (keepTime ? source!.scheduledAt! : day ? null : nextFreeSlot(chosen, posts, NOW_MS, skip)));
  const [date, setDate] = useState(() => (first ? dayKey(first) : (day ?? addDays(TODAY_KEY, 1))));
  const [time, setTime] = useState(() => {
    if (first) return hhmm(minuteOfDay(first));
    if (dayTime) return dayTime;
    if (day) {
      const free = freeSlotOn(day, chosen, posts);
      // Today without a free slot: the next whole hour, so the time filled in is still ahead.
      return free ? hhmm(minuteOfDay(free)) : day === TODAY_KEY ? hhmm(Math.min(23 * 60 + 30, (Math.floor(minuteOfDay(NOW_MS) / 60) + 1) * 60)) : "09:00";
    }
    return "09:00";
  });
  /** A time per network, read back from a scheduled post whose pages go at different times. */
  const [perNet, setPerNet] = useState(() => keepTime && timeParts(source!).length > 1);
  const [netAt, setNetAt] = useState<Partial<Record<SocialNetwork, PickedAt>>>(() =>
    keepTime ? Object.fromEntries(source!.targets.map((t) => [t.network, pickedOf(targetAt(source!, t)!)])) : {}
  );
  /** The time was chosen (picked, Saella's best, a calendar day, the post's own): a draft keeps it; the default doesn't. */
  const [timeSet, setTimeSet] = useState(keepTime || !!day);
  const shared: PickedAt = { date, time };
  const atOf = (n: SocialNetwork) => (perNet ? (netAt[n] ?? shared) : shared);
  const isoOf = (n: SocialNetwork) => {
    const p = atOf(n);
    return p.date && p.time ? localIso(p.date, p.time) : "";
  };
  const goingNets = [...new Set(going.map((r) => r.n))];
  const pastOf = (n: SocialNetwork) => when === "schedule" && !!isoOf(n) && Date.parse(isoOf(n)) <= NOW_MS;
  // Pages that already have another post at their network's time: said on that network's row, never blocking (M2).
  const clashOf = (n: SocialNetwork) =>
    when === "schedule" && isoOf(n)
      ? clashAt(
          going.filter((r) => r.n === n).map((r) => r.a),
          posts,
          isoOf(n),
          skip
        )
      : [];
  const tiktokPosting = going.filter((r) => r.n === "tiktok" && !r.drafts);
  const tiktokOpen = going.filter((r) => needsPick(r, tiktok));
  const allDrafts = going.length > 0 && going.every((r) => r.drafts);

  // ── Steps. The page keeps the step in the URL; the modal over Posts keeps it here.
  const urlStep = Math.max(0, STEP_KEYS.indexOf((params.get("step") ?? "pages") as (typeof STEP_KEYS)[number])) as Step;
  const [modalStep, setModalStep] = useState<Step>(0);
  const asked = modal ? modalStep : urlStep;
  // A step can't open before the ones it needs (a reload on Review with nothing written lands on Write).
  const reachable: Step = col !== null && chosen.length ? (hasContent ? 2 : 1) : 0;
  const step = Math.min(asked, reachable) as Step;
  const [visited, setVisited] = useState<Step>(() => Math.max(urlStep, editing || duplicating ? 2 : 0) as Step);
  const scroller = useRef<HTMLDivElement>(null);
  const show = (s: Step) => {
    setVisited((v) => Math.max(v, s) as Step);
    if (modal) {
      setModalStep(s);
      scroller.current?.scrollTo({ top: 0 });
      return;
    }
    const q = new URLSearchParams(params.toString());
    if (s === 0) q.delete("step");
    else q.set("step", STEP_KEYS[s]);
    router.push(`/social/new${q.size ? `?${q}` : ""}`);
  };
  /** Next was tried: what's missing shows where it goes. */
  const [pagesTried, setPagesTried] = useState(false);
  const [writeTried, setWriteTried] = useState(false);
  const [sendTried, setSendTried] = useState(false);
  const [railSel, setRailSel] = useState<Where>("all");
  // A row nobody uses any more can't open: "All networks" when every network has its own post, a network when every
  // page has, an unlocked page always. Then its network shows, else the first row that opens.
  const ownRows = rows.filter((r) => r.pageOwn);
  const fallback: Where = openNets.length || !nets.length ? "all" : (liveNets[0] ?? ownRows[0]?.a.id ?? "all");
  const pickSel = (s: Where): Where => {
    if (s === "all") return fallback;
    if (typeof s === "number") {
      if (ownRows.some((r) => r.a.id === s)) return s;
      const n = rows.find((r) => r.a.id === s)?.n;
      return n && liveNets.includes(n) ? n : fallback;
    }
    return liveNets.includes(s) ? s : fallback;
  };
  const sel: Where = pickSel(railSel);
  const [reviewSel, setReviewSel] = useState<number | null>(null);

  const pagesOk = () => {
    if (col !== null && chosen.length) return true;
    setPagesTried(true);
    if (col === null) setCollectionOpen(true);
    else document.getElementById("np-where")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return false;
  };
  const writeOk = () => {
    if (!hasContent) {
      setWriteTried(true);
      setRailSel("all");
      window.setTimeout(() => document.getElementById("np-text")?.focus(), 0);
      return false;
    }
    // A cut Saella made waits for the user (keep it or edit it) before it can go (PRD-12 AC-SOC-P-02).
    const cut = rows.find((r) => r.check && !r.problems.length);
    if (cut) {
      setRailSel(cut.n);
      return false;
    }
    return true;
  };
  /** A step from the stepper: back at once; forward only through the checks of the steps between. */
  const goTo = (i: number) => {
    if (i <= step) return show(i as Step);
    if (!pagesOk()) return step !== 0 && show(0);
    if (i === 2 && !writeOk()) return step !== 1 && show(1);
    show(i as Step);
  };
  const next = () => goTo(step + 1);

  const toggle = (id: number, on: boolean) => {
    touch();
    // From this render's pages the first time, then from the latest state, so two quick ticks both count.
    setOwnPicked((prev) => {
      const cur = prev ?? picked;
      return on ? [...cur.filter((x) => x !== id), id] : cur.filter((x) => x !== id);
    });
  };
  const toggleAll = (ids: number[], on: boolean) => {
    touch();
    setOwnPicked((prev) => {
      const cur = (prev ?? picked).filter((x) => !ids.includes(x));
      return on ? [...cur, ...ids] : cur;
    });
  };
  // Reconnect, then the page is ticked: the user reconnected it to post there (it counts once it's back).
  const fixAccount = (id: number) => {
    reconnectLogin(accounts.find((x) => x.id === id)!);
    toggle(id, true);
  };

  // One "Photo or video" button opens the computer's file picker for both (like Facebook); a fix opens it for just
  // what that network needs.
  const fileRef = useRef<HTMLInputElement>(null);
  /** Where the picked files go: the shared post or a network's own. */
  const fileTo = useRef<Where>("all");
  const pickMedia = (where: Where, kind?: SocialMedia["kind"]) => {
    const input = fileRef.current;
    if (!input) return;
    fileTo.current = where;
    input.accept = kind ? `${kind}/*` : "image/*,video/*";
    input.click();
  };
  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const added = Array.from(files).map((f): SocialMedia => ({ kind: f.type.startsWith("video/") ? "video" : "image", url: URL.createObjectURL(f) }));
    const where = fileTo.current;
    if (where === "all") {
      touch();
      setMedia((m) => [...m, ...added]);
    } else if (typeof where === "number") editPage(where, (p) => ({ ...p, media: [...p.media, ...added] }));
    else editOwn(where, (p) => ({ ...p, media: [...p.media, ...added] }));
  };

  // ── A network's own post (designer 2026-12-09, the live app's lock). Locking copies what the network shows now (the
  // shared post as Saella fits it); unlocking drops its own post and asks first. Editing a network that follows the
  // shared post asks to lock it, then applies the edit.
  const fitted = (n: SocialNetwork): OwnPost => {
    const f = adapt(n, text, media);
    return { text: f.text, media: f.media };
  };
  const editOwn = (n: SocialNetwork, edit: (p: OwnPost) => OwnPost) => {
    touch();
    setOwn((o) => (o[n] ? { ...o, [n]: edit(o[n]) } : o));
  };
  const lockNet = (n: SocialNetwork, edit?: (p: OwnPost) => OwnPost) => {
    touch();
    const base = fitted(n);
    setOwn((o) => ({ ...o, [n]: edit ? edit(base) : base }));
  };
  const unlockNet = (n: SocialNetwork) => {
    touch();
    setOwn((o) => {
      const c = { ...o };
      delete c[n];
      return c;
    });
  };
  // ── A page's own post (designer 2026-12-17, approved draft "A · Lock"): the same lock on a page row. Locking copies
  // what the page gets now (its network's own post, else the shared post fitted) and opens it; from then on edits to
  // the network or the shared post don't reach it. Unlocking asks: its own post is lost.
  const editPage = (id: number, edit: (p: OwnPost) => OwnPost) => {
    touch();
    setPageOwn((o) => (o[id] ? { ...o, [id]: edit(o[id]) } : o));
  };
  const lockPage = (id: number) => {
    const r = rows.find((x) => x.a.id === id);
    if (!r) return;
    touch();
    setPageOwn((o) => ({ ...o, [id]: { text: r.adapted.text, media: r.adapted.media } }));
    setRailSel(id);
  };
  const unlockPage = (id: number) => {
    touch();
    setPageOwn((o) => {
      const c = { ...o };
      delete c[id];
      return c;
    });
    if (railSel === id) setRailSel(rows.find((r) => r.a.id === id)?.n ?? "all");
  };
  /** The confirm open now: lock before an edit (with what to do once locked), go back to the shared post, or a page
   *  back to its network's post. */
  const [asking, setAsking] = useState<
    | { kind: "lock"; n: SocialNetwork; edit?: (p: OwnPost) => OwnPost; then?: () => void }
    | { kind: "unlock"; n: SocialNetwork }
    | { kind: "unlockPage"; id: number }
    | null
  >(null);
  const edit = (where: Where, change: (p: OwnPost) => OwnPost) => {
    if (where === "all") {
      touch();
      const p = change({ text, media });
      setText(p.text);
      setMedia(p.media);
    } else if (typeof where === "number") editPage(where, change);
    else if (own[where]) editOwn(where, change);
    else setAsking({ kind: "lock", n: where, edit: change });
  };
  const addMedia = (where: Where, kind?: SocialMedia["kind"]) => {
    if (where !== "all" && typeof where !== "number" && !own[where]) setAsking({ kind: "lock", n: where, then: () => pickMedia(where, kind) });
    else pickMedia(where, kind);
  };
  const togglePageLock = (id: number, lock: boolean) => (lock ? lockPage(id) : setAsking({ kind: "unlockPage", id }));
  const toggleLock = (n: SocialNetwork, lock: boolean) => {
    if (!lock) return setAsking({ kind: "unlock", n });
    lockNet(n);
    setRailSel(n);
  };

  /** Credits up front, all or nothing (PATTERNS 9.18); short: the note under the button offers Top up. */
  const pay = (cost: number, label: string) => {
    if (spendCredits(cost, { kind: "agent", label })) {
      setShort(null);
      return true;
    }
    setShort(Math.max(1, cost - readCreditBalance()));
    return false;
  };

  // Who Saella writes for (the live app's rule): every network that follows the shared post is picked → one shared
  // text; only some of them → those get locked, each its own text; a locked network always gets its own.
  // Networks every page of which has its own post take nothing Saella writes there: they're left out.
  const writeFor = liveNets.filter((n) => !aiSkip.includes(n));
  const plan = () => {
    const openPicked = openNets.filter((n) => writeFor.includes(n));
    const shared = openPicked.length > 0 && openPicked.length === openNets.length;
    const autoLock = shared ? [] : openPicked;
    const ownNets = [...autoLock, ...liveNets.filter((n) => own[n] && writeFor.includes(n))];
    return { shared, autoLock, ownNets };
  };
  /** Where a picture or video lands: the shared post when a network that follows it takes it, and each own post that
   *  takes it. */
  const mediaSlots = (kind: SocialMedia["kind"], p = plan()): Making["slots"] => [
    ...(p.shared && openNets.some((n) => takesKind(n, kind)) ? (["shared"] as const) : []),
    ...p.ownNets.filter((n) => takesKind(n, kind)),
  ];
  /** Where Saella's last picture or video sits now; none: where the next write puts it. */
  const aiSlots = (kind: SocialMedia["kind"]): Making["slots"] => [
    ...(media.some((m) => isAiMedia(m) && m.kind === kind) ? (["shared"] as const) : []),
    ...nets.filter((n) => own[n]?.media.some((m) => isAiMedia(m) && m.kind === kind)),
  ];
  const offer = (kind: SocialMedia["kind"]) => {
    const made = aiSlots(kind).length > 0;
    return { show: made || mediaSlots(kind).length > 0, on: ask[kind], made, busy: making.some((m) => m.kind === kind) };
  };
  const askImage = offer("image");
  const askVideo = offer("video");
  const writeCost =
    CREDITS.write + (askImage.show && !askImage.made && ask.image ? CREDITS.image : 0) + (askVideo.show && !askVideo.made && ask.video ? CREDITS.video : 0);

  // Saella's work under way and what it cost. What is dropped (Undo, Start over, Discard, leaving) never lands, so no
  // toast says it did, and its credits come back.
  const runs = useRef(new Map<number, { cost: number; media: boolean }>());
  const run = (cost: number, media: boolean, ms: number, land: () => void) => {
    const id = window.setTimeout(() => {
      runs.current.delete(id);
      land();
    }, ms);
    runs.current.set(id, { cost, media });
  };
  /** `keepMedia`: the pictures and videos under way are in the draft already, so they stay paid. */
  const stopRuns = (keepMedia = false) => {
    let back = 0;
    for (const [id, r] of runs.current) {
      window.clearTimeout(id);
      if (!(keepMedia && r.media)) back += r.cost;
    }
    runs.current.clear();
    if (back) addCredits(back, { kind: "refund", label: "Saella's post stopped", of: "agent" });
    setMaking([]);
    setWriting(false);
    setChanging(null);
  };
  // The whole post as it is now, for Undo after Saella writes over it or Start over clears it. Undo also drops a picture
  // still being made: it was for the text that goes.
  const current = useRef({ text, media, own, pageOwn, accepted, aiFrom, aiMade });
  const makingNow = useRef(making);
  useEffect(() => {
    current.current = { text, media, own, pageOwn, accepted, aiFrom, aiMade };
    makingNow.current = making;
  });
  const undoTo = (kept: typeof current.current) => ({
    label: "Undo",
    onClick: () => {
      stopRuns();
      setText(kept.text);
      setMedia(kept.media);
      setOwn(kept.own);
      setPageOwn(kept.pageOwn);
      setAccepted(kept.accepted);
      setAiFrom(kept.aiFrom);
      setAiMade(kept.aiMade);
    },
  });

  /** Saella makes a picture or video (mock: a sample file after a pause) into these posts, in place of the last one it
   *  made there. Made with AI is ticked for it (AC-SOC-P-06). */
  const makeMedia = (kind: SocialMedia["kind"], slots: Making["slots"]) => {
    if (!slots.length) return;
    const url = `mock:ai-${kind}-${++aiSeq.current}`;
    const item: SocialMedia = kind === "video" ? { kind, url, width: 1080, height: 1920, durationS: 30 } : { kind, url, width: 1080, height: 1350 };
    setMaking((m) => [...m.filter((x) => x.kind !== kind), { kind, slots, item }]);
    run(CREDITS[kind], true, MEDIA_MS, () => {
      landMedia(slots, item);
      setMaking((m) => m.filter((x) => x.kind !== kind));
      toast.success(kind === "video" ? "Saella made a video." : "Saella made a picture.");
    });
  };
  const landMedia = (slots: Making["slots"], item: SocialMedia) => {
    touch();
    if (slots.includes("shared")) setMedia((m) => withAi(m, item));
    setOwn((o) => {
      const c = { ...o };
      for (const n of slots) if (n !== "shared" && c[n]) c[n] = { ...c[n], media: withAi(c[n].media, item) };
      return c;
    });
    setAiMade(true);
  };

  const write = () => {
    const words = brief.trim().split(/\s+/).filter(Boolean).length;
    if (Array.from(brief).length > BRIEF_MAX) {
      setBriefError(`Keep it under ${BRIEF_MAX.toLocaleString("en-US")} characters.`);
      document.getElementById("np-brief")?.focus();
      return;
    }
    if (words < 3) {
      setBriefError(words ? "Add a few more words: what you're selling and any offer." : "Say what it's about, or tap Suggest an idea.");
      document.getElementById("np-brief")?.focus();
      return;
    }
    setBriefError(null);
    if (!writeFor.length) {
      setForError(true);
      document.querySelector<HTMLElement>("[aria-labelledby=np-for] button")?.focus();
      return;
    }
    const p = plan();
    const image = askImage.show && !askImage.made && ask.image ? mediaSlots("image", p) : [];
    const video = askVideo.show && !askVideo.made && ask.video ? mediaSlots("video", p) : [];
    if (!pay(writeCost, "Saella wrote a post")) return;
    // What each network locked now starts from: what it shows before Saella writes.
    const bases = Object.fromEntries(p.autoLock.map((n) => [n, fitted(n)])) as OwnPosts;
    setWriting(true);
    run(writeCost, false, AI_MS, () => {
      touch();
      const kept = current.current;
      if (p.shared) {
        setText(mockDraft(brief, tone, openNets));
        setAccepted({});
      }
      setOwn((o) => {
        const c = { ...o };
        // Each in its network's style (TikTok short, LinkedIn plainer, hashtags where they work: draft.ts).
        for (const n of p.ownNets) c[n] = { text: mockDraft(brief, tone, [n]), media: (c[n] ?? bases[n])?.media ?? [] };
        return c;
      });
      setAiFrom(brief.trim());
      setWriting(false);
      setAsk({ image: false, video: false });
      toast.success(p.autoLock.length ? `Saella wrote ${ownPostOf(p.autoLock)}.` : "Saella wrote your post.", { action: undoTo(kept) });
      makeMedia("image", image);
      makeMedia("video", video);
    });
  };
  /** Make another picture or video, where the last one sits (same cost). */
  const another = (kind: SocialMedia["kind"]) => {
    const slots = aiSlots(kind);
    if (!slots.length || !pay(CREDITS[kind], kind === "video" ? "Saella made a video" : "Saella made a picture")) return;
    makeMedia(kind, slots);
  };
  /** "Suggest an idea" (free): the brief from the post's collection and the best recent post. */
  const suggest = () => {
    const name = collections.find((c) => c.id === col)?.name ?? "Our new collection";
    const best = posts
      .filter((p) => p.targets.some((t) => t.metrics))
      .map((p) => ({ p, score: p.targets.reduce((sum, t) => sum + (t.metrics?.likes ?? 0) + (t.metrics?.comments ?? 0) + (t.metrics?.shares ?? 0), 0) }))
      .sort((x, y) => y.score - x.score)[0]?.p;
    setBrief(`${name}. Close-up photos, like your best recent post${best ? ` “${postName(best)}”` : ""}. 15% off this week.`);
    setBriefError(null);
  };
  /** Changes go to what the rail shows: a page's or a network's own post, else the shared one. */
  const changeTo = (s: Where): Where => (typeof s === "number" || (s !== "all" && own[s]) ? s : "all");
  const changeName = (s: Where) => {
    const to = changeTo(s);
    if (to === "all") return "the shared post";
    if (typeof to === "number") {
      const a = rows.find((r) => r.a.id === to)?.a;
      return a ? `${pageName(a)}'s own post` : "its own post";
    }
    return `${brand(to)}'s own post`;
  };
  const change = (c: string) => {
    if (!aiFrom || changing || !pay(CREDITS.write, "Saella changed a post")) return;
    const to = changeTo(sel);
    setChanging(c);
    run(CREDITS.write, false, AI_MS, () => {
      touch();
      const textNow = () => (to === "all" ? current.current.text : typeof to === "number" ? current.current.pageOwn[to]?.text : current.current.own[to]?.text);
      const put = (t: string) =>
        to === "all" ? setText(t) : typeof to === "number" ? editPage(to, (p) => ({ ...p, text: t })) : editOwn(to, (p) => ({ ...p, text: t }));
      const before = textNow() ?? "";
      const pageNet = typeof to === "number" ? rows.find((r) => r.a.id === to)?.n : undefined;
      const after = changed(c, before, aiFrom, pageNet ? [pageNet] : to !== "all" && typeof to !== "number" ? [to] : openNets.length ? openNets : ["facebook"]);
      put(after);
      toast.success(to === "all" ? "Saella changed the shared post" : `Saella changed ${changeName(to)}`, {
        action: {
          label: "Undo",
          // Typed since: the user's words stay.
          onClick: () => (textNow() === after ? put(before) : void toast("Not undone, so your edits stay.")),
        },
      });
      setChanging(null);
    });
  };
  const startOver = () => {
    const action = undoTo({ text, media, own, pageOwn, accepted, aiFrom, aiMade });
    touch();
    stopRuns();
    setText("");
    setMedia([]);
    setOwn({});
    setPageOwn({});
    setAccepted({});
    setAiMade(false);
    setBrief(aiFrom ?? brief);
    setAiFrom(null);
    setRailSel("all");
    toast("Post cleared", { action });
  };

  // Leaving with something written keeps it as a draft (marketers get interrupted). Only after a real change, so an
  // opened Edit or Duplicate that was left untouched makes nothing. A draft needs a collection too (designer
  // 2026-12-09): without one it isn't listed in Drafts; the tab's autosave keeps the words and New post brings them back.
  const latest = useRef<() => SocialPost | null>(() => null);
  const keptOnly = useRef<"post" | "idea" | null>(null);
  /** An idea typed for Saella and not written yet: no post to save, but not to lose either. */
  const ideaOnly = !hasContent && !!brief.trim() && brief.trim() !== aiFrom;
  useEffect(() => {
    keptOnly.current = liveEdit ? null : ideaOnly ? "idea" : hasContent && col === null ? "post" : null;
    latest.current = () => {
      if (!hasContent || liveEdit || col === null) return null;
      const id = editing ? source!.id : newId();
      // A chosen time stays with the draft, each network's own too (a day started from the calendar as well, so the
      // draft sits on that day); the time the card opened on is no choice yet.
      const kept = when === "schedule" && timeSet;
      // Left while Saella makes a picture: it's paid for, so it goes into the draft.
      const withMaking = (slot: Making["slots"][number], list: SocialMedia[]) =>
        making.reduce((l, m) => (m.slots.includes(slot) ? withAi(l, m.item) : l), list);
      const draft: SocialPost = {
        id,
        collectionId: col,
        title: title.trim() || null,
        createdBy: editing ? source!.createdBy : CURRENT_USER,
        createdAt: editing ? source!.createdAt : new Date(NOW_MS).toISOString(),
        editedAt: new Date(NOW_MS).toISOString(),
        scheduledAt: null,
        body: text,
        media: withMaking("shared", media),
        aiMade: labelled || making.length > 0 || undefined,
        targets: accounts
          .filter((a) => picked.includes(a.id))
          .map((a, i): SocialTarget => ({
            id: id * 10 + i,
            accountId: a.id,
            network: a.network,
            status: "draft",
            tiktokDraft: (a.network === "tiktok" && tiktokDrafts.includes(a.id)) || undefined,
            // A page's own post wins over its network's; Saella's media under way never goes into a page's own post.
            bodyOverride: pageOwn[a.id]?.text ?? own[a.network]?.text ?? null,
            mediaOverride: pageOwn[a.id] ? pageOwn[a.id].media : own[a.network] ? withMaking(a.network, own[a.network]!.media) : null,
            pageOwn: !!pageOwn[a.id] || undefined,
            permalink: null,
            metrics: null,
          })),
      };
      // A page left out on Review (not on the card) waits at the earliest time shown.
      const shown = goingNets.map(isoOf).filter(Boolean).sort((x, y) => Date.parse(x) - Date.parse(y));
      const draftAt = (n: SocialNetwork) => (goingNets.includes(n) || !perNet ? isoOf(n) : shown[0]) || null;
      return withTimes(draft, (t) => (kept ? draftAt(t.network) : null));
    };
  });
  useEffect(
    () => () => {
      const draft = sent.current || !dirty.current ? null : latest.current();
      if (draft) makingNow.current.forEach((m) => landMedia(m.slots, m.item));
      stopRuns(!!draft);
      if (sent.current || !dirty.current) return;
      if (!draft) {
        if (keptOnly.current === "post") toast("Not saved to Drafts", { description: "Pick a collection first. New post kept your text." });
        if (keptOnly.current === "idea") toast("New post kept your idea");
        return;
      }
      socialActions.savePost(draft);
      clearAutosave();
      toast("Saved as a draft", { description: "In Posts, filter by Drafts." });
    },
    // On leaving only; everything it reads is a ref or a setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // What's typed is kept for the tab (M10): a reload brings it back; closing the tab asks first.
  useEffect(() => {
    // After the first paint (the server has no sessionStorage, so the first render must match it).
    const t = window.setTimeout(() => {
      let v: Autosave | null = null;
      try {
        v = JSON.parse(sessionStorage.getItem(AUTOSAVE) ?? "null") as Autosave | null;
      } catch {}
      if (!v || v.key !== modeKey) return;
      const written = !!v.text?.trim() || !!v.media?.length || !!Object.keys(v.own ?? {}).length || !!Object.keys(v.pageOwn ?? {}).length || !!v.brief?.trim();
      if (!written && !v.collection && !v.lost) return;
      setText(v.text);
      if (v.media) {
        setMedia(v.media);
        setAiMade(!!v.aiMade);
        // The next picture gets its own name, not one already in the post.
        aiSeq.current = v.media.length + Object.keys(v.own ?? {}).length + 100;
      }
      setOwn(v.own ?? {});
      setPageOwn(v.pageOwn ?? {});
      setAccepted(v.accepted ?? {});
      if (v.picked) setOwnPicked(v.picked);
      // A collection kept from before wins, unless it's gone; none kept leaves the one this page started with.
      if (v.collection !== null && collections.some((c) => c.id === v.collection)) setCollection(v.collection);
      setTitle(v.title ?? "");
      if (v.tiktokDrafts) setTiktokDrafts(v.tiktokDrafts);
      setBrief(v.brief ?? "");
      setAiFrom(v.aiFrom ?? null);
      // A day picked on the calendar wins over the time kept from before.
      if (!day) {
        // An old autosave may say "slot" (Next free slot, gone 2026-12-09): it opens on Schedule.
        setWhen(v.when === "now" ? "now" : "schedule");
        setDate(v.date);
        setTime(v.time);
        setPerNet(!!v.perNet);
        setNetAt(v.netAt ?? {});
        setTimeSet(!!v.timeSet);
      }
      touch();
      if (written || v.lost) toast("Picked up where you left off", v.lost ? { description: `Add your ${v.lost} again.` } : undefined);
    }, 0);
    return () => window.clearTimeout(t);
    // On arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!touched || sent.current) return;
    // A file picked from the computer doesn't outlive the page, Saella's samples do.
    const kept = Object.fromEntries(Object.entries(own).map(([n, p]) => [n, { text: p!.text, media: p!.media.filter(keepsOn) }]));
    const keptPages: PagePosts = Object.fromEntries(Object.entries(pageOwn).map(([id, p]) => [id, { text: p.text, media: p.media.filter(keepsOn) }]));
    // A photo copied into a network's or a page's own post is the same file, counted once.
    const files = [...media, ...Object.values(own).flatMap((p) => p!.media), ...Object.values(pageOwn).flatMap((p) => p.media)].filter((m) => !keepsOn(m));
    const lost = lostOf([...new Map(files.map((m) => [m.url, m])).values()]);
    const v: Autosave = { key: modeKey, text, media: media.filter(keepsOn), lost, aiMade, own: kept, pageOwn: keptPages, accepted, picked: ownPicked, collection, title, tiktokDrafts, when, date, time, perNet, netAt, timeSet, brief, aiFrom };
    try {
      sessionStorage.setItem(AUTOSAVE, JSON.stringify(v));
    } catch {}
  }, [touched, modeKey, text, media, aiMade, own, pageOwn, accepted, ownPicked, collection, title, tiktokDrafts, when, date, time, perNet, netAt, timeSet, brief, aiFrom]);
  const unsaved = touched && (hasContent || ideaOnly);
  const unsavedRef = useRef(unsaved);
  useEffect(() => {
    unsavedRef.current = unsaved || !!waiting;
  });
  useEffect(() => {
    if (liveEdit) return; // the leave guard asks instead
    const onUnload = (e: BeforeUnloadEvent) => {
      if (unsavedRef.current && !sent.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [liveEdit]);

  // Editing a scheduled post: leaving with changes asks Save / Discard / Keep editing (PATTERNS 9.10), never silent.
  const [leaveTo, setLeaveTo] = useState<LeaveTarget | null>(null);
  const [closing, setClosing] = useState(false);
  const modalFocus = useFocusReturn(modal?.focusAfter);
  // In the modal, Back only closes it, so it asks as × does.
  const leave = useLeaveGuard(liveEdit && (touched || !!waiting), (to) => (modal && to.kind === "back" ? setClosing(true) : setLeaveTo(to)));

  /** What stops a send, shown where it is; false when something is missing. Never a disabled button. */
  const ready = () => {
    setSendTried(true);
    if (col === null || !chosen.length) {
      setPagesTried(true);
      show(0);
      return false;
    }
    if (!hasContent) {
      setWriteTried(true);
      show(1);
      focusField("np-text");
      return false;
    }
    // Every page has a problem: nothing can go yet; show the first.
    if (!going.length) {
      setReviewSel(blocked[0].a.id);
      return false;
    }
    // A TikTok account without its picks: open it, its fields say what's missing.
    if (tiktokOpen.length) {
      const id = tiktokOpen[0].a.id;
      setReviewSel(id);
      focusField(`tt-${id}-${tiktokMissing(tiktok[id] ?? NEW_TIKTOK) === "disclose" ? "brand" : "privacy"}`);
      return false;
    }
    const late = when === "schedule" ? goingNets.find((n) => !isoOf(n) || pastOf(n)) : undefined;
    if (late) {
      focusField(`np-at${perNet ? `-${late}` : ""}${atOf(late).date ? "" : "-date"}`);
      return false;
    }
    return true;
  };

  /** Back to Posts with the new post highlighted: the modal closes over it, the page goes there. */
  const done = (id: number, at: string) => (modal ? modal.onDone(id) : router.push(postHref(id, at)));

  /** Saves the post as it will go out. A time per network: each page at its network's time (`SocialTarget.scheduledAt`),
   *  the post at the earliest (`withTimes`). */
  const send = (after?: LeaveTarget) => {
    // Out already (a double click): never twice.
    if (col === null || sent.current) return;
    sent.current = true;
    setSending("post");
    const now = new Date(NOW_MS).toISOString();
    const id = editing ? source!.id : newId();
    const post = withTimes({
      id,
      collectionId: col,
      title: title.trim() || null,
      createdBy: editing ? source!.createdBy : CURRENT_USER,
      createdAt: editing ? source!.createdAt : now,
      editedAt: now,
      scheduledAt: null,
      sentNow: when === "now" || undefined,
      body: text,
      media,
      aiMade: labelled || undefined,
      targets: going.map(
        (r, i): SocialTarget => ({
          id: id * 10 + i,
          accountId: r.a.id,
          network: r.n,
          status: sendStatus(when === "now"),
          // A TikTok draft carries the video only (AC-SOC-P-09).
          tiktokDraft: r.drafts || undefined,
          // A page's own post always keeps its text: reading it back mustn't fall to the network's fit.
          bodyOverride: !r.drafts && (r.pageOwn || r.final !== text) ? r.final : null,
          mediaOverride: r.own ? r.adapted.media : null,
          pageOwn: r.pageOwn || undefined,
          permalink: null,
          metrics: null,
        })
      ),
    }, (t) => (when === "now" ? now : isoOf(t.network)));
    const at = post.scheduledAt!;
    const several = timeParts(post).length > 1;
    socialActions.savePost(post);
    clearAutosave();
    const headline =
      allDrafts && when === "now"
        ? "Sent to TikTok drafts"
        : when === "now"
          ? `Publishing to ${pages(going.length)}`
          : several
            ? `${pages(going.length)} scheduled`
            : `Scheduled for ${whenText(at)}`;
    // What TikTok needs the person to know next (Design PRD: drafts are finished in the app; posts take a moment).
    const notes = [
      several ? `First one: ${whenText(at)}.` : "",
      allDrafts ? (when === "now" ? "Open the notification in your TikTok inbox to finish and post it." : "") : going.some((r) => r.drafts) ? "TikTok goes to drafts." : "",
      when === "now" && tiktokPosting.length ? "TikTok may take a few minutes to process." : "",
      partial ? leftOut(blocked) : "",
      away.length ? awayText(away) : "",
    ].filter(Boolean);
    toast.success(headline, notes.length ? { description: notes.join(" ") } : undefined);
    if (after) leave(after);
    else if (liveEdit && !modal) leave({ kind: "href", href: postHref(id, at) });
    else done(id, at);
  };
  const attempt = () => !waiting && ready() && send();

  /** Save draft (PRD-12 AC-SOC-P-14): the whole post, kept in Drafts; nothing goes to a network. */
  const saveDraft = () => {
    if (sent.current || waiting) return;
    if (col === null) {
      setPagesTried(true);
      setCollectionOpen(step === 0);
      return show(0);
    }
    if (!hasContent) {
      setWriteTried(true);
      show(1);
      return focusField("np-text");
    }
    const draft = latest.current();
    if (!draft) return;
    sent.current = true;
    setSending("draft");
    socialActions.savePost(draft);
    clearAutosave();
    toast.success("Saved as a draft");
    // Back on Posts with no Status filter put on (designer 2026-12-10): a draft with a time lights up at its day;
    // one with no time leaves the page as it is.
    if (modal) modal.onDone(draft.id);
    else router.push(whenOf(draft) ? postHref(draft.id, whenOf(draft)) : "/social");
  };

  // In the modal, closing with words written asks first (Save draft · Discard · Keep editing), never drops them.
  const requestClose = () => {
    if ((unsaved || waiting) && !sent.current) setClosing(true);
    else modal?.onClose();
  };
  const cancel = () => (modal ? requestClose() : requestLeave("/social") && router.push("/social"));

  const n = going.length;
  // Nothing can go as it is: the button leads to what to fix (designer 2026-12-16, was "Schedule 0 pages").
  const stuck = n === 0 && blocked.length > 0;
  const fixInWrite = (id: number) => {
    const r = rows.find((x) => x.a.id === id);
    setRailSel(r?.pageOwn ? id : (r?.n ?? "all"));
    show(1);
  };
  const primary = stuck ? "Fix in Write" : when === "now" ? (allDrafts ? "Send to TikTok drafts" : `Post to ${pages(n)}`) : `Schedule ${pages(n)}`;
  // The preview's time is its network's.
  const previewWhen = (r: PageRow) => {
    if (when === "now") return "Just now";
    const at = isoOf(r.n);
    return at ? whenShort(at) : "No time yet";
  };
  /** What's wrong with a network's time, on its row: none picked (once send was tried), or already past. */
  const timeError = (x: SocialNetwork) => (when !== "schedule" ? null : !isoOf(x) ? (sendTried ? "Pick a date and a time." : null) : pastOf(x) ? "Pick a time in the future." : null);
  /** "Use best times" (free, Saella's help): every network at its best time, or only `one` (a clash's fix); either way
   *  a time per network. Pages without posting times take the network's best hour from public studies, said in the toast. */
  const pickBest = (one?: SocialNetwork) => {
    const nets = one ? [one] : goingNets;
    const best = nets.map((x) => ({ x, b: bestTime(going.filter((r) => r.n === x).map((r) => r.a), posts, studyTimes(x), skip) }));
    if (one && !best[0].b) return void toast(`No free time for ${brand(one)} in the next 4 weeks.`);
    const base = perNet ? netAt : Object.fromEntries(goingNets.map((x) => [x, shared]));
    const next = { ...base };
    for (const { x, b } of best) if (b) next[x] = pickedOf(b.at);
    touch();
    setTimeSet(true);
    setNetAt(next);
    setPerNet(true);
    setWhen("schedule");
    const guessed = best.filter(({ b }) => b?.guessed).map(({ x }) => brand(x));
    const none = best.filter(({ b }) => !b).map(({ x }) => brand(x));
    const why = [
      guessed.length ? `${listNames(guessed)} ${guessed.length > 1 ? "have" : "has"} no posting times yet. Saella used the best hour from public studies.` : "",
      none.length ? `No free time for ${listNames(none)} in the next 4 weeks.` : "",
    ].filter(Boolean);
    const title = one ? `${brand(one)} moved to ${whenShort(best[0].b!.at)}` : "Saella picked the best time for each network.";
    toast.success(title, why.length ? { description: why.join(" ") } : undefined);
  };

  /** The Best time heatmap (designer 2026-12-17; both ways of scheduling 2026-12-18): "Use for all" sets the one time for
   *  every page; "Use these times" sets a time per network, each network at its tab's pick. */
  const applyBestAll = (at: PickedAt) => {
    touch();
    setTimeSet(true);
    setDate(at.date);
    setTime(at.time);
    setPerNet(false);
    setWhen("schedule");
  };
  const applyBestPerNet = (times: Partial<Record<SocialNetwork, PickedAt>>) => {
    touch();
    setTimeSet(true);
    setNetAt({ ...(perNet ? netAt : Object.fromEntries(goingNets.map((x) => [x, shared]))), ...times });
    setPerNet(true);
    setWhen("schedule");
  };

  const heading = editing ? "Edit post" : duplicating ? "Duplicate post" : "New post";
  const description = duplicating ? `From “${postName(source!) || "Untitled post"}”. The original isn't changed.` : DESCRIPTION;
  const saveButton = !liveEdit && (
    <LockedTip reason={waiting}>
      <Button variant="outline" disabled={sending !== null || !!waiting} aria-busy={sending === "draft" || !!waiting || undefined} onClick={saveDraft}>
        {(sending === "draft" || waiting) && <Spinner data-icon="inline-start" />}
        Save draft
      </Button>
    </LockedTip>
  );

  const body = (
    <>
      <Stepper steps={STEPS} current={step} maxReachable={Math.max(visited, step)} onStepClick={goTo} className="mx-auto w-full max-w-xl" />
      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {step === 0 && (
        <StepPages
          accounts={accounts}
          picked={picked}
          onToggle={toggle}
          onToggleAll={toggleAll}
          onFix={fixAccount}
          collections={collections}
          collection={col}
          onCollection={(id) => {
            touch();
            setCollection(id);
          }}
          onCreateCollection={(name) => {
            const id = socialActions.addCollection(name);
            toast.success(`Collection “${name}” created`);
            return id;
          }}
          collectionOpen={collectionOpen}
          onCollectionOpen={setCollectionOpen}
          title={title}
          onTitle={(t) => {
            touch();
            setTitle(t);
          }}
          errors={{ collection: pagesTried && col === null, pages: pagesTried && !chosen.length }}
        />
      )}
      {step === 1 && (
        <StepWrite
          rows={rows}
          sel={sel}
          onSel={setRailSel}
          text={text}
          media={media}
          own={own}
          pageOwn={pageOwn}
          onEdit={edit}
          onAddMedia={addMedia}
          onLock={toggleLock}
          onPageLock={togglePageLock}
          making={making}
          aiMade={aiMade}
          onAiMade={(on) => {
            touch();
            setAiMade(on);
          }}
          onAccept={(net, t) => {
            touch();
            setAccepted((a) => ({ ...a, [net]: t }));
          }}
          error={writeTried}
          aside={
            <SaellaPanel
              ai={{
                brief,
                onBrief: (b) => {
                  touch();
                  setBrief(b);
                  setBriefError(null);
                },
                briefError,
                onSuggest: suggest,
                tone,
                onTone: setTone,
                nets: liveNets.map((n) => ({ n, on: writeFor.includes(n), locked: !!own[n] })),
                onFor: (on) => {
                  setAiSkip(liveNets.filter((n) => !on.includes(n)));
                  setForError(false);
                },
                forError,
                image: askImage,
                video: askVideo,
                onMedia: (kind, on) => setAsk((a) => ({ ...a, [kind]: on })),
                onAnother: another,
                cost: writeCost,
                writing,
                onWrite: write,
                written: aiFrom !== null,
                changeTo: changeName(sel),
                changing,
                onChange: change,
                changeCost: CREDITS.write,
                onStartOver: startOver,
                short,
                onTopUp: () => setTopUp(true),
              }}
            />
          }
        />
      )}
      {step === 2 && (
        <StepReview
          rows={rows}
          sel={reviewSel}
          onSel={setReviewSel}
          choices={tiktok}
          onChoice={(id, c) => {
            touch();
            setTiktok((all) => ({ ...all, [id]: c }));
          }}
          onDrafts={(id, on) => {
            touch();
            setTiktokDrafts((d) => (on ? [...d.filter((x) => x !== id), id] : d.filter((x) => x !== id)));
          }}
          tried={sendTried}
          aiMade={labelled}
          previewWhen={previewWhen}
          onFix={fixInWrite}
          away={away}
          onFixAway={() => show(0)}
          when={{
            when,
            onWhen: (w) => {
              touch();
              setWhen(w);
            },
            perNet,
            onPerNet: (on) => {
              touch();
              setTimeSet(true);
              // Each network starts from the one time.
              if (on) setNetAt(Object.fromEntries(goingNets.map((x) => [x, shared])));
              setPerNet(on);
            },
            shared,
            onShared: (at) => {
              touch();
              setTimeSet(true);
              setDate(at.date);
              setTime(at.time);
            },
            sharedError: timeError(goingNets[0] ?? "facebook"),
            nets: goingNets.map((x) => ({ n: x, pages: going.filter((r) => r.n === x).length, at: atOf(x), error: timeError(x), clash: clashOf(x) })),
            onNet: (x, at) => {
              touch();
              setTimeSet(true);
              setNetAt((all) => ({ ...all, [x]: at }));
            },
            onBestAll: applyBestAll,
            onBestPerNet: applyBestPerNet,
            onBestOne: pickBest,
            minDate: TODAY_KEY,
            label: primary,
            onSend: stuck ? () => fixInWrite(blocked[0].a.id) : attempt,
            sending: sending === "post",
            waiting,
            stuck,
            partial,
            consent: tiktokPosting.length ? { branded: tiktokPosting.some((r) => tiktok[r.a.id]?.disclose && tiktok[r.a.id]?.branded) } : null,
          }}
        />
      )}

      {/* The step's way forward and back, stuck to the bottom (Send itself sits in the When card). */}
      <div
        data-sticky-actions=""
        className={cn("sticky bottom-0 z-10 mt-auto flex items-center gap-3 border-t py-4", modal ? "bg-popover" : "bg-background")}
      >
        {step === 0 ? (
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        ) : (
          <Button variant="outline" onClick={() => show((step - 1) as Step)}>
            <ArrowLeftIcon data-icon="inline-start" />
            Back
          </Button>
        )}
        {step < 2 && (
          <Button className="ml-auto" onClick={next}>
            Next
          </Button>
        )}
      </div>
    </>
  );

  const askPage = asking?.kind === "unlockPage" ? rows.find((r) => r.a.id === asking.id) : undefined;
  const askNet = asking ? brand(asking.kind === "unlockPage" ? (askPage?.n ?? "facebook") : asking.n) : "";
  const dropsEdits = source?.scheduledAt ? `It's scheduled for ${whenText(source.scheduledAt)}. Leaving now drops your edits.` : "Leaving now drops your edits.";
  /** Save from a dialog: when it can't go as it is, stay and show what's missing. */
  const readyOrShow = () => {
    if (ready()) return true;
    if (step !== 2 && col !== null && chosen.length && hasContent) show(2);
    return false;
  };
  const dialogs = (
    <>
      {/* A network's own post: asked before an edit locks it, and before going back to the shared post drops it. A
          page's own post: asked before going back to its network's post drops it (designer 2026-12-17). */}
      <AlertDialog open={asking !== null} onOpenChange={(o) => !o && setAsking(null)}>
        {/* Plain and left-aligned, as the old app asked it (designer 2026-12-09): Lock / Unlock in the title, Cancel and
            the same verb on the buttons; a page is "this page" (it was just clicked), no long name (designer 2026-12-17). */}
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {asking?.kind === "unlockPage"
                ? "Unlock this page?"
                : asking?.kind === "unlock"
                  ? `Unlock ${askNet}?`
                  : `Lock ${askNet}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {asking?.kind === "unlockPage"
                ? `This page will post the same as ${askNet}. What you wrote just for it will be deleted.`
                : asking?.kind === "unlock"
                  ? `${askNet} will post the same as All networks. What you wrote just for it will be deleted.`
                  : "It gets its own text, photos and videos. The shared post won't change it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={asking?.kind === "lock" ? "default" : "destructive"}
              onClick={() => {
                const a = asking;
                setAsking(null);
                if (!a) return;
                if (a.kind === "unlockPage") return unlockPage(a.id);
                if (a.kind === "unlock") return unlockNet(a.n);
                lockNet(a.n, a.edit);
                setRailSel(a.n);
                a.then?.();
              }}
            >
              {asking?.kind === "lock" ? "Lock" : "Unlock"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TopUpDialog
        open={topUp}
        onOpenChange={setTopUp}
        need={short ?? 1}
        onPaid={() => {
          setShort(null);
        }}
      />

      <UnsavedDialog
        open={leaveTo !== null}
        title="Save your changes?"
        description={dropsEdits}
        saveLocked={waiting}
        onKeepEditing={() => setLeaveTo(null)}
        onDiscard={() => {
          const to = leaveTo;
          setLeaveTo(null);
          sent.current = true;
          clearAutosave();
          if (to) leave(to);
        }}
        onSave={() => {
          const to = leaveTo;
          setLeaveTo(null);
          if (to && readyOrShow()) send(to);
        }}
      />

      {modal && (
        <UnsavedDialog
          open={closing}
          {...(liveEdit
            ? { title: "Save your changes?", description: dropsEdits }
            : waiting
              ? { title: "Keep this post?", description: waiting, saveLabel: "Save draft" }
              : ideaOnly
                ? { title: "Keep your idea?", description: "Saella hasn't written the post yet.", saveLabel: "Keep for later" }
                : { title: "Keep this post?", description: "It hasn't been posted or saved yet.", saveLabel: "Save draft" })}
          saveLocked={waiting}
          onKeepEditing={() => setClosing(false)}
          onDiscard={() => {
            setClosing(false);
            sent.current = true;
            clearAutosave();
            modal.onClose();
          }}
          onSave={() => {
            setClosing(false);
            if (liveEdit) {
              if (readyOrShow()) send();
            } else if (ideaOnly) modal.onClose();
            else saveDraft();
          }}
        />
      )}
    </>
  );

  if (modal)
    return (
      // Over Posts (designer 2026-12-08): the same three steps, in a large modal. Esc, × or a click outside asks first
      // when something is written.
      <Dialog open onOpenChange={(o) => !o && requestClose()}>
        {/* A set height on Write, so its columns fill down to the footer and scroll inside (designer 2026-12-10). */}
        <DialogContent
          {...modalFocus}
          className={cn("flex max-h-[min(100dvh-2rem,60rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-7xl", step === 1 && "h-[min(100dvh-2rem,60rem)]")}
        >
          <DialogHeader className="flex-row items-start justify-between gap-4 border-b px-6 py-4 pr-14">
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle className="text-lg">{heading}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </div>
            {saveButton}
          </DialogHeader>
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6">
            <div className={cn("flex flex-col gap-6 pt-6", step === 1 ? "h-full" : "min-h-full")}>{body}</div>
          </div>
          {dialogs}
        </DialogContent>
      </Dialog>
    );
  return (
    <>
      <PageHeader title={heading} description={description} breadcrumbs={[{ label: "Posts", href: "/social" }]} actions={saveButton || undefined} />
      <div className={cn("flex flex-col gap-6", step === 1 ? "h-[calc(100svh-12rem)] min-h-[36rem]" : "min-h-[calc(100svh-12rem)]")}>{body}</div>
      {dialogs}
    </>
  );
}
