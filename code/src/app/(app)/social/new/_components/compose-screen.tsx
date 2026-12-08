"use client";

// New post (designer 2026-12-03, made the real composer 2026-12-04). One content + pick pages → Saella fits it to each
// network → one check where only networks with a problem open → the next free slot, now, or a picked time. No review
// step (PRD-12 US-SOC-A dropped 2026-12-08). Saella never publishes by itself: only the user's click does. Leaving with
// something written keeps it as a draft. No "Save & write another" (designer 2026-12-07: "Save" read as a draft but it
// scheduled or published, a third button beside When and the main one).
// QC 2026-12-07: a network with a problem doesn't block the others ("Schedule the rest", BR-RULE-SOC-05); a
// cut Saella made shows until the user keeps or edits it; a taken time is flagged; edits to a scheduled post ask before
// leaving; what's typed survives a reload (sessionStorage) and the tab warns before closing.
// Order as marketers work (designer 2026-12-04): who ("To:" chips, the last post's pages already there) → what → how it
// looks (preview on the right) → when. No action is ever silently disabled: a click says what's missing, where.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Hint } from "@/components/saella/hint";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { toast } from "sonner";
import {
  CalendarClockIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  FileQuestionIcon,
  ImageIcon,
  SparklesIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker, TimePicker } from "@/components/saella/date-picker";
import { UnsavedDialog } from "@/components/saella/unsaved-dialog";
import { type LeaveTarget, useLeaveGuard } from "@/lib/leave-guard";
import { CURRENT_USER, TODAY } from "@/lib/mock/constants";
import {
  ACCOUNT_TZ,
  localIso,
  NO_SCHEDULE,
  SUPPORTED_NETWORKS,
  tiktokCreators,
  type SocialMedia,
  type SocialNetwork,
  type SocialPost,
  type SocialTarget,
} from "@/lib/mock/social";
import { newId, socialActions, useSocial } from "@/lib/mock/social-store";
import { cn } from "@/lib/utils";
import { adapt, blockedReason, problemsOf, STORE_TARGETS, type Problem } from "../../_components/adapt";
import { mockDraft } from "../../_components/draft";
import { asDayKey, dayKey, dayLabel, freeSlotOn, nextFreeSlot, NOW_MS, phaseOf, sendStatus, whenShort, whenText } from "../../_components/model";
import { reconnectLogin } from "../../_components/reconnect";
import { brand, postName, textLength } from "../../_components/rules";
import { MediaTile } from "../../_components/shared";
import { CollectionPicker } from "./collection-picker";
import { PagePicker } from "./page-picker";
import { PreviewPanel, type NetworkRow } from "./preview-panel";
import { NEW_TIKTOK, TIKTOK_BRANDED, TIKTOK_MUSIC, tiktokMissing, type TiktokChoice } from "./tiktok-card";

// The pages of the last post, remembered for the tab (sessionStorage); a memory copy keeps it working when storage is
// blocked. Nothing remembered yet: the usual pair, so the composer never opens with nowhere to post.
const DEFAULT_PAGES = [11, 21]; // Facebook Northwind Ceramics + Instagram @northwindceramics
const listeners = new Set<() => void>();
let memory = "[]";
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const readPicked = () => {
  try {
    return sessionStorage.getItem(STORE_TARGETS) ?? memory;
  } catch {
    return memory;
  }
};
function writePicked(ids: number[]) {
  memory = JSON.stringify(ids);
  try {
    sessionStorage.setItem(STORE_TARGETS, memory);
  } catch {}
  listeners.forEach((l) => l());
}

/** What's being written, kept for the tab so a reload doesn't lose it (M10). One slot: the composer open now. */
/** A fix link inside a note beside the buttons: neutral, underlined (only the note's icon is coloured). */
const NOTE_LINK = "h-auto border-0 p-0 text-sm text-foreground underline underline-offset-4";
/** A policy link in TikTok's agreement line: ink with a faint underline (DESIGN.md §2 "Context links stay ink"). */
const POLICY_LINK = "underline decoration-border underline-offset-4 hover:decoration-foreground";
const AUTOSAVE = "saella.post.autosave";
type Autosave = {
  key: string;
  text: string;
  overrides: Partial<Record<SocialNetwork, string>>;
  accepted: Partial<Record<SocialNetwork, string>>;
  picked: number[] | null;
  collection: number | null;
  tiktokDrafts?: number[];
  when: When;
  date: string;
  time: string;
};
const clearAutosave = () => {
  try {
    sessionStorage.removeItem(AUTOSAVE);
  } catch {}
};
/** "Instagram", "Instagram and TikTok". */
const netNames = (ns: SocialNetwork[]) => {
  const b = ns.map(brand);
  return b.length < 2 ? (b[0] ?? "") : `${b.slice(0, -1).join(", ")} and ${b.at(-1)}`;
};

const SAMPLE_BRIEF = "Launch of the Ember mug collection: four new glazes. Offer: 15% off this week with code EMBER. northwind.vn/ember";
/** Longest brief Saella takes for Write with Saella. */
const BRIEF_MAX = 1000;

type When = "slot" | "now" | "pick";

/** Reads which post to edit or copy from the URL. A post that isn't there says so instead of opening a blank "New
 *  post" (L12); each post gets its own composer, so moving from ?edit= to ?duplicate= never keeps the old one. */
export function ComposeScreen() {
  const params = useSearchParams();
  const { posts } = useSocial();
  const editId = Number(params.get("edit")) || null;
  const dupId = Number(params.get("duplicate")) || null;
  const wanted = editId ?? dupId;
  if (wanted !== null && !posts.some((p) => p.id === wanted)) return <PostNotFound editing={editId !== null} />;
  return <Composer key={editId ? `edit:${editId}` : dupId ? `dup:${dupId}` : "new"} />;
}

function PostNotFound({ editing }: { editing: boolean }) {
  return (
    <>
      <PageHeader
        title={editing ? "Edit post" : "Duplicate post"}
        description="Write once. Saella fits it to each network."
        breadcrumbs={[{ label: "Posts", href: "/social" }]}
      />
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

function Composer() {
  const params = useSearchParams();
  const router = useRouter();
  const { posts, accounts, collections } = useSocial();

  // ?edit= rewrites a post in place; ?duplicate= starts a new one from it; ?collection= tags it from the start.
  const editId = Number(params.get("edit")) || null;
  const dupId = Number(params.get("duplicate")) || null;
  const [source] = useState(() => posts.find((p) => p.id === (editId ?? dupId)) ?? null);
  const editing = editId !== null && source !== null;
  const duplicating = !editing && dupId !== null && source !== null;
  /** Something was typed, picked or added since the page opened; `sent`: it went out (no draft on leaving). `touched`
   *  is the same as state, for what renders from it (the leave guard). */
  const dirty = useRef(false);
  const sent = useRef(false);
  const [touched, setTouched] = useState(false);
  const touch = () => {
    dirty.current = true;
    setTouched(true);
  };
  const future = !!source?.scheduledAt && Date.parse(source.scheduledAt) > NOW_MS;
  /** Editing a post that is already on its way (scheduled): leaving asks, it never saves by itself. */
  const liveEdit = editing && phaseOf(source!) !== "draft";
  const modeKey = editing ? `edit:${editId}` : duplicating ? `dup:${dupId}` : "new";

  const remembered = useSyncExternalStore(subscribe, readPicked, () => "[]");
  // Until the user changes them, the pages come from the post being edited, the last post, or the usual pair.
  const [ownPicked, setOwnPicked] = useState<number[] | null>(() => (source ? source.targets.map((t) => t.accountId) : null));
  const picked = useMemo<number[]>(() => {
    if (ownPicked) return ownPicked;
    try {
      const last: number[] = JSON.parse(remembered);
      if (last.length) return last;
    } catch {}
    return DEFAULT_PAGES;
  }, [ownPicked, remembered]);

  const [text, setText] = useState(source?.body ?? "");
  const [media, setMedia] = useState<SocialMedia[]>(source?.media ?? []);
  const [overrides, setOverrides] = useState<Partial<Record<SocialNetwork, string>>>(() =>
    Object.fromEntries((source?.targets ?? []).filter((t) => t.bodyOverride).map((t) => [t.network, t.bodyOverride!]))
  );
  const [opened, setOpened] = useState<Partial<Record<SocialNetwork, boolean>>>({});
  /** TikTok pages that get the video in their TikTok drafts instead of a post (PRD-12 AC-SOC-P-09), by account id. */
  const [tiktokDrafts, setTiktokDrafts] = useState<number[]>(() => (source?.targets ?? []).filter((t) => t.tiktokDraft).map((t) => t.accountId));
  const isDraftPage = (a: { id: number; network: SocialNetwork }) => a.network === "tiktok" && tiktokDrafts.includes(a.id);
  /** Each TikTok page's choices on its TikTok card (AC-SOC-P-11): fresh every time, nothing picked for the user. */
  const [tiktok, setTiktok] = useState<Record<number, TiktokChoice>>({});
  /** The media is marked as made with AI (AC-SOC-P-06): Instagram carries its AI label. */
  const [aiMade, setAiMade] = useState(source?.aiMade ?? false);
  /** Cuts the user kept, by network: the shortened text they saw (a new cut after more typing asks again). */
  const [accepted, setAccepted] = useState<Partial<Record<SocialNetwork, string>>>({});
  const [collection, setCollection] = useState<number | null>(() => {
    if (source) return source.collectionId;
    const id = Number(params.get("collection")) || null;
    return id !== null && collections.some((c) => c.id === id) ? id : null;
  });
  const [aiOpen, setAiOpen] = useState(false);
  const [brief, setBrief] = useState("");
  const [writing, setWriting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  /** The network the preview shows. */
  const [activeNet, setActiveNet] = useState<SocialNetwork | null>(null);
  /** A send was tried: what's missing (pages, words) now shows where it goes. */
  const [tried, setTried] = useState(false);
  /** Too little to write from ("jj"): Saella asks for more instead of writing an empty post. */
  const thinBrief = brief.trim().split(/\s+/).filter(Boolean).length < 3;
  const briefLen = Array.from(brief).length;
  const longBrief = briefLen > BRIEF_MAX;
  const [briefError, setBriefError] = useState(false);

  // When it goes out: the next free slot by default (PRD-12 AC-SOC-S-01), now, or a picked time.
  // A duplicate never takes the original's time: both would go out at once to the same pages (designer 2026-12-04).
  const keepTime = editing && !!source?.scheduledAt && future;
  // ?date= (a day clicked on Posts › Schedule, designer 2026-12-07): "Next free slot" means the pages' first free slot
  // on that day; a day without one opens Pick a time with the date filled. Past days and edits ignore it.
  const pickedDay = asDayKey(params.get("date"));
  const day = !editing && pickedDay && pickedDay >= TODAY ? pickedDay : null;
  // ?time= with it (a half hour clicked on the Week grid): Pick a time opens filled with that date and time, when it is
  // still ahead.
  const pickedTime = params.get("time");
  const dayTime =
    day && pickedTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(pickedTime) && Date.parse(localIso(day, pickedTime)) > NOW_MS ? pickedTime : null;
  const [when, setWhen] = useState<When>(keepTime || dayTime ? "pick" : "slot");
  const [schedOpen, setSchedOpen] = useState(false);
  const whenRef = useRef<HTMLButtonElement>(null);
  const [date, setDate] = useState(keepTime ? dayKey(source!.scheduledAt!) : (day ?? "2026-10-28"));
  const [time, setTime] = useState(
    keepTime
      ? new Date(source!.scheduledAt!).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" })
      : (dayTime ??
          (day === TODAY
            ? // Today: the next whole hour, so the time filled in is still ahead.
              `${String(new Date(NOW_MS + 3_600_000 + 7 * 3_600_000).getUTCHours()).padStart(2, "0")}:00`
            : "09:00"))
  );

  const usable = (id: number) => {
    const a = accounts.find((x) => x.id === id);
    return !!a && !blockedReason(a);
  };
  const chosen = accounts.filter((a) => picked.includes(a.id) && usable(a.id));
  const nets = SUPPORTED_NETWORKS.filter((n) => chosen.some((a) => a.network === n));
  const hasContent = text.trim().length > 0 || media.length > 0;

  const rows: NetworkRow[] = nets.map((n) => {
    const a = adapt(n, text, media);
    const pages = chosen.filter((x) => x.network === n);
    // Every page of it goes to TikTok drafts: the video alone, so no caption to check or cut (AC-SOC-P-09).
    const drafts = pages.every(isDraftPage);
    const final = drafts ? "" : (overrides[n] ?? a.text);
    // TikTok checks against the creator's own settings, read when the card opens (AC-SOC-P-11).
    const creatorProblems: Problem[] = [];
    if (n === "tiktok" && hasContent)
      for (const pg of pages) {
        const c = tiktokCreators[pg.id];
        if (!c || isDraftPage(pg)) continue;
        if (!c.canPost) creatorProblems.push({ text: "TikTok can't take a post right now. Try again later.", fix: "try later" });
        else if (a.media.some((m) => m.kind === "video" && (m.durationS ?? 0) > c.maxVideoSec))
          creatorProblems.push({ text: `${pg.name} takes videos up to ${Math.round(c.maxVideoSec / 60)} min`, fix: "change the media" });
      }
    const problems = hasContent ? [...problemsOf(n, final, a.media), ...creatorProblems] : [];
    // A cut Saella made waits for the user (keep it or edit it) before it can go (PRD-12 AC-SOC-P-02).
    const check = hasContent && !drafts && overrides[n] === undefined && !!a.cut && accepted[n] !== a.text;
    return { n, adapted: a, final, problems, check, pages, drafts };
  });
  // One network's problem never blocks the others (BR-RULE-SOC-05, EC-SOC-10): the ready ones go, the rest stay out.
  const blocked = rows.filter((r) => r.problems.length);
  const toCheck = rows.filter((r) => !r.problems.length && r.check);
  const going = chosen.filter((a) => !blocked.some((r) => r.n === a.network));
  const partial = blocked.length > 0 && going.length > 0;

  // Every page that goes is a TikTok draft: the button says where it goes (AC-SOC-P-10).
  const allDrafts = going.length > 0 && going.every(isDraftPage);
  // TikTok pages that post (not drafts): their card must be filled in first, and the agreement line shows.
  const tiktokPosting = going.filter((a) => a.network === "tiktok" && !isDraftPage(a));
  const tiktokOpen = tiktokPosting.filter((a) => tiktokMissing(tiktok[a.id] ?? NEW_TIKTOK));
  const branded = tiktokPosting.some((a) => tiktok[a.id]?.disclose && tiktok[a.id]?.branded);
  // Douyin publishes at once only (PRD-12 EC-SOC-13); dormant while Douyin is hidden (SUPPORTED_NETWORKS).
  const nowOnly = chosen.find((a) => NO_SCHEDULE.includes(a.network));
  const how: When = nowOnly ? "now" : when;
  const slot = !going.length
    ? null
    : day
      ? freeSlotOn(day, going, posts)
      : nextFreeSlot(going, posts, NOW_MS, editing ? source!.id : undefined);
  // Arriving on a day that has no free slot left: Pick a time opens with that date (once, after the pages are known).
  const slotRef = useRef(slot);
  useEffect(() => {
    slotRef.current = slot;
  });
  useEffect(() => {
    if (!day || dayTime) return;
    const t = window.setTimeout(() => {
      if (!slotRef.current) setSchedOpen(true);
    }, 0);
    return () => window.clearTimeout(t);
    // On arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pickIso = localIso(date, time);
  const goAt = how === "now" ? new Date(NOW_MS).toISOString() : how === "slot" ? slot : pickIso;
  // A picked time another post already has on one of these pages: said by the buttons, never blocking (M2).
  const clash =
    how === "pick"
      ? going.filter((a) =>
          posts.some(
            (p) =>
              p.id !== (editing ? source!.id : -1) &&
              !!p.scheduledAt &&
              Date.parse(p.scheduledAt) === Date.parse(pickIso) &&
              p.targets.some((t) => t.accountId === a.id && t.status === "queued")
          )
        )
      : [];

  // A time that can't work: said beside the buttons, and a click opens the time picker.
  const noTime =
    how === "slot" && !slot
      ? day
        ? `No free posting slot ${day === TODAY ? "left today" : `on ${dayLabel(day)}`}. Pick a time.`
        : "No posting slots on these pages. Pick a time."
      : how === "pick" && Date.parse(pickIso) <= NOW_MS ? "Pick a date and a time in the future" : null;

  const toggle = (id: number, on: boolean) => {
    touch();
    const flip = (cur: number[]) => (on ? [...cur.filter((x) => x !== id), id] : cur.filter((x) => x !== id));
    // From this render's pages the first time, then from the latest state, so two quick ticks both count.
    setOwnPicked((prev) => flip(prev ?? picked));
  };

  const fixAccount = (id: number) => {
    const a = accounts.find((x) => x.id === id)!;
    if (blockedReason(a)?.fix === "Turn on") {
      socialActions.updateAccount(id, (x) => ({ ...x, status: "active" }));
      toast.success(`${a.name} is on again`);
    } else reconnectLogin(a);
  };

  // One "Photo/video" button opens the computer's file picker for both (like Facebook); a fix in a network's row opens
  // it for just what that network needs.
  const fileRef = useRef<HTMLInputElement>(null);
  const fixFor = useRef<SocialNetwork | null>(null);
  const pickMedia = (kind?: "image" | "video", n?: SocialNetwork) => {
    const input = fileRef.current;
    if (!input) return;
    input.accept = kind ? `${kind}/*` : "image/*,video/*";
    fixFor.current = n ?? null;
    input.click();
  };
  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    touch();
    const added = Array.from(files).map((f): SocialMedia => ({ kind: f.type.startsWith("video/") ? "video" : "image", url: URL.createObjectURL(f) }));
    setMedia((m) => [...m, ...added]);
    const n = fixFor.current;
    if (n) setOpened((o) => ({ ...o, [n]: undefined }));
  };

  const write = () => {
    if (thinBrief || longBrief) {
      setBriefError(true);
      document.getElementById("np-brief")?.focus();
      return;
    }
    setWriting(true);
    window.setTimeout(() => {
      touch();
      setText(mockDraft(brief, "professional", chosen.length ? [...new Set(chosen.map((a) => a.network))] : ["facebook"]));
      setOverrides({});
      setWriting(false);
      setAiOpen(false);
      if (chosen.length) toast.success("Saella wrote the post and fitted it to each network.");
      else {
        toast.success("Saella wrote the post. Now add pages.");
        setPickerOpen(true);
      }
    }, 900);
  };

  // Leaving with something written keeps it as a draft (marketers get interrupted). Only after a real change, so an
  // opened Edit or Duplicate that was left untouched makes nothing.
  const latest = useRef<() => SocialPost | null>(() => null);
  useEffect(() => {
    latest.current = () => {
      if (!hasContent || liveEdit) return null;
      const id = editing ? source!.id : newId();
      return {
        id,
        collectionId: collection,
        title: editing ? source!.title : null,
        createdBy: editing ? source!.createdBy : CURRENT_USER,
        createdAt: editing ? source!.createdAt : new Date(NOW_MS).toISOString(),
        scheduledAt: when === "pick" ? pickIso : null,
        body: text,
        media,
        aiMade: (aiMade && media.length > 0) || undefined,
        targets: accounts
          .filter((a) => picked.includes(a.id))
          .map((a, i): SocialTarget => ({
            id: id * 10 + i,
            accountId: a.id,
            network: a.network,
            status: "draft",
            tiktokDraft: isDraftPage(a) || undefined,
            bodyOverride: overrides[a.network] ?? null,
            permalink: null,
            metrics: null,
          })),
      };
    };
  });
  useEffect(
    () => () => {
      if (sent.current || !dirty.current) return;
      const draft = latest.current();
      if (!draft) return;
      socialActions.savePost(draft);
      clearAutosave();
      toast("Saved as a draft", { description: "It's in Posts › Drafts." });
    },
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
      if (!v || v.key !== modeKey || !v.text.trim()) return;
      setText(v.text);
      setOverrides(v.overrides);
      setAccepted(v.accepted);
      if (v.picked) setOwnPicked(v.picked);
      setCollection(v.collection);
      if (v.tiktokDrafts) setTiktokDrafts(v.tiktokDrafts);
      // A day picked on the calendar wins over the time kept from before.
      if (!day) {
        setWhen(v.when);
        setDate(v.date);
        setTime(v.time);
      }
      touch();
      toast("Picked up where you left off");
    }, 0);
    return () => window.clearTimeout(t);
    // On arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!touched || sent.current) return;
    const v: Autosave = { key: modeKey, text, overrides, accepted, picked: ownPicked, collection, tiktokDrafts, when, date, time };
    try {
      sessionStorage.setItem(AUTOSAVE, JSON.stringify(v));
    } catch {}
  }, [touched, modeKey, text, overrides, accepted, ownPicked, collection, tiktokDrafts, when, date, time]);
  const unsaved = touched && hasContent;
  const unsavedRef = useRef(unsaved);
  useEffect(() => {
    unsavedRef.current = unsaved;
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
  const leave = useLeaveGuard(liveEdit && touched, setLeaveTo);

  /** Shows one network in the Preview, scrolled into view. */
  const show = (n: SocialNetwork) => {
    setActiveNet(n);
    document.getElementById("np-preview")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  /** What stops a send, shown where it is; null when it can go. Never a disabled button. */
  const stopper = (): (() => void) | null => {
    if (!chosen.length) return () => setPickerOpen(true);
    if (!hasContent) return () => document.getElementById("np-text")?.focus();
    // Every network has a problem: nothing can go yet.
    if (!going.length) return () => show(blocked[0].n);
    if (toCheck.length) return () => show(toCheck[0].n);
    if (tiktokOpen.length) return () => show("tiktok");
    if (noTime || !goAt) return () => setSchedOpen(true);
    return null;
  };
  const attempt = () => {
    setTried(true);
    const stop = stopper();
    if (stop) return stop();
    send();
  };

  /** Saves the post as it will go out; false when it can't go yet. */
  const send = (after?: LeaveTarget) => {
    if (!goAt) return false;
    // The next new post starts from these pages.
    writePicked(chosen.map((a) => a.id));
    const id = editing ? source!.id : newId();
    const post: SocialPost = {
      id,
      collectionId: collection,
      title: editing ? source!.title : null,
      createdBy: editing ? source!.createdBy : CURRENT_USER,
      createdAt: editing ? source!.createdAt : new Date(NOW_MS).toISOString(),
      scheduledAt: goAt,
      body: text,
      media,
      aiMade: (aiMade && media.length > 0) || undefined,
      targets: going.map((a, i): SocialTarget => {
        const final = rows.find((r) => r.n === a.network)?.final ?? text;
        const draft = isDraftPage(a);
        return {
          id: id * 10 + i,
          accountId: a.id,
          network: a.network,
          status: sendStatus(how === "now"),
          // A TikTok draft carries the video only (AC-SOC-P-09).
          tiktokDraft: draft || undefined,
          bodyOverride: !draft && final !== text ? final : null,
          permalink: null,
          metrics: null,
        };
      }),
    };
    socialActions.savePost(post);
    clearAutosave();
    const title =
      allDrafts && how === "now"
        ? "Sent to TikTok drafts"
        : how === "now"
          ? `Publishing to ${going.length} ${going.length === 1 ? "page" : "pages"}`
          : `Scheduled for ${whenText(goAt)}`;
    const out = partial ? `${netNames(blocked.map((r) => r.n))} left out.` : "";
    // What TikTok needs the person to know next (Design PRD: drafts are finished in the app; posts take a moment).
    const drafts = allDrafts
      ? how === "now"
        ? "Open the notification in your TikTok inbox to finish and post it."
        : ""
      : going.some(isDraftPage)
        ? "TikTok goes to drafts."
        : "";
    const slow = how === "now" && tiktokPosting.length ? "TikTok may take a few minutes to process." : "";
    sent.current = true;
    const description = [drafts, slow, out].filter(Boolean).join(" ");
    toast.success(title, description ? { description } : undefined);
    // Posts is one list now (designer 2026-12-07): the new post sits on its day there, highlighted.
    const href = `/social?highlight=${id}`;
    if (after) leave(after);
    else if (liveEdit) leave({ kind: "href", href });
    else router.push(href);
    return true;
  };

  /** Save draft (PRD-12 AC-SOC-P-14): the whole post, kept in Drafts; nothing goes to a network. */
  const saveDraft = () => {
    if (!hasContent) {
      setTried(true);
      document.getElementById("np-text")?.focus();
      return;
    }
    const draft = latest.current();
    if (!draft) return;
    socialActions.savePost(draft);
    clearAutosave();
    sent.current = true;
    toast.success("Saved as a draft");
    router.push(`/social?highlight=${draft.id}`);
  };

  const len = textLength(text);
  const base = how === "now" ? (allDrafts ? "Send to TikTok drafts" : "Publish now") : "Schedule";
  // Some networks can't take it: the button says only the rest go (M1). It doesn't list them (designer 2026-12-07:
  // "Schedule without Instagram and TikTok" grew with every network); the line beside it names the problem and its fix.
  const primary = !partial ? base : how === "now" ? "Publish the rest now" : "Schedule the rest";
  const fixFirst = blocked[0];
  const fixProblem = fixFirst?.problems[0];
  // The button shows only when it goes (designer 2026-12-04: "Next free slot · Today, 12:00 PM GMT+7" was too long);
  // how that time was chosen and the zone sit in its tooltip and in the menu.
  const whenLabel = how === "now" ? "Now" : how === "slot" ? (slot ? whenShort(slot) : "Next free slot") : whenShort(pickIso);
  const whenHint =
    how === "now"
      ? "Goes out right away"
      : how === "slot"
        ? `${day ? "First free slot that day" : "Next free posting slot"} · ${WORKSPACE_TZ_LABEL}`
        : `Your time · ${WORKSPACE_TZ_LABEL}`;

  return (
    <>
      <PageHeader
        title={editing ? "Edit post" : duplicating ? "Duplicate post" : "New post"}
        description={
          duplicating
            ? `From “${postName(source!) || "Untitled post"}”. The original isn't changed.`
            : "Write once. Saella fits it to each network."
        }
        breadcrumbs={[{ label: "Posts", href: "/social" }]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Who, then what: the pages, one text, optional media, an optional collection tag. */}
          <section aria-label="Post" className="rounded-card border bg-card">
            <PagePicker
              accounts={accounts}
              picked={chosen}
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              onToggle={toggle}
              onFix={fixAccount}
              invalid={tried && !chosen.length}
            />
            <div className={cn(tried && !hasContent && "ring-1 ring-destructive ring-inset dark:ring-destructive/50")}>
              <Textarea
                id="np-text"
                aria-label="Post text"
                aria-invalid={(tried && !hasContent) || undefined}
                aria-describedby={tried && !hasContent ? "np-text-error" : undefined}
                value={text}
                placeholder="What do you want to share?"
                className="min-h-36 resize-none border-0 bg-transparent focus-visible:ring-0 dark:bg-transparent"
                onChange={(e) => {
                  touch();
                  setText(e.target.value);
                }}
              />
              {tried && !hasContent && (
                <p id="np-text-error" className="px-3 pb-2 text-sm text-destructive-soft-foreground">
                  Write something or use Write with Saella.
                </p>
              )}
            </div>
            {media.length > 0 && (
              <ul className="flex flex-wrap gap-2 px-3 pb-3">
                {media.map((m, i) => (
                  <li key={m.url} className="relative size-20 overflow-hidden rounded-md border">
                    <MediaTile media={m} className="size-full" />
                    <Button
                      variant="secondary"
                      size="icon-xs"
                      aria-label="Remove"
                      className="absolute top-1 right-1 rounded-full"
                      onClick={() => {
                        touch();
                        setMedia((all) => all.filter((_, j) => j !== i));
                      }}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between gap-3 border-t px-2 py-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="ai" size="sm" onClick={() => setAiOpen(true)}>
                  <SparklesIcon data-icon="inline-start" />
                  Write with Saella
                </Button>
                <Button variant="ghost" size="sm" onClick={() => pickMedia()}>
                  <ImageIcon data-icon="inline-start" />
                  Photo/video
                </Button>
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
                {/* Only when there is media to mark; Instagram is the one network that shows it. */}
                {media.length > 0 && (
                  <Hint label="Instagram shows an AI label">
                    <span className="flex items-center gap-2 px-2">
                      <Checkbox
                        id="np-ai"
                        checked={aiMade}
                        onCheckedChange={(v) => {
                          touch();
                          setAiMade(v === true);
                        }}
                      />
                      <Label htmlFor="np-ai" className="font-normal">
                        Made with AI
                      </Label>
                    </span>
                  </Hint>
                )}
                <CollectionPicker
                  collections={collections}
                  value={collection}
                  onChange={(id) => {
                    touch();
                    setCollection(id);
                  }}
                  onCreate={(name) => {
                    const id = socialActions.addCollection(name);
                    toast.success(`Collection “${name}” created`);
                    return id;
                  }}
                />
              </div>
              <span className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums">{len.toLocaleString("en-US")} characters</span>
            </div>
          </section>

          {/* Only the user's click publishes; Saella never sends on its own. */}
          <div data-sticky-actions="" className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-x-3 gap-y-2 border-t bg-background py-3">
            {/* What the main button does differently, beside it (QC 2026-12-07): a network left out and its fix, a cut
                to check, a taken time. Each is also on its Preview tab. Only the icon carries
                the level (red / amber); words, buttons and links stay neutral (designer 2026-12-07: too many colours). */}
            <div className="mr-auto flex min-w-0 flex-col gap-1 text-sm" data-reason>
              {hasContent && fixProblem && (
                <p className="flex flex-wrap items-center gap-x-1.5">
                  <CircleAlertIcon className="size-4 shrink-0 text-destructive-soft-foreground" aria-hidden />
                  <span>
                    {fixProblem.text}
                    {blocked.length > 1 && ` · ${blocked.length - 1} more in Preview`}
                  </span>
                  {/* The fix is a link like the other notes' (designer 2026-12-07: an outline button made this line taller,
                      so the notes didn't line up). */}
                  {fixProblem.add ? (
                    <Button variant="link" className={NOTE_LINK} onClick={() => pickMedia(fixProblem.add, fixFirst.n)}>
                      {fixProblem.add === "video" ? "Add video" : "Add photo"}
                    </Button>
                  ) : (
                    <Button
                      variant="link"
                      className={NOTE_LINK}
                      onClick={() => {
                        setOpened((o) => ({ ...o, [fixFirst.n]: true }));
                        show(fixFirst.n);
                      }}
                    >
                      Edit {brand(fixFirst.n)} text
                    </Button>
                  )}
                </p>
              )}
              {toCheck.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-1.5">
                  <TriangleAlertIcon className="size-4 shrink-0 text-warning-soft-foreground" aria-hidden />
                  Saella shortened the {netNames(toCheck.map((r) => r.n))} text.
                  <Button variant="link" className={NOTE_LINK} onClick={() => show(toCheck[0].n)}>
                    Check it
                  </Button>
                </p>
              )}
              {tried && hasContent && tiktokOpen.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-1.5">
                  <CircleAlertIcon className="size-4 shrink-0 text-destructive-soft-foreground" aria-hidden />
                  Finish the TikTok settings.
                  <Button variant="link" className={NOTE_LINK} onClick={() => show("tiktok")}>
                    Show me
                  </Button>
                </p>
              )}
              {going.length > 0 && hasContent && noTime && <p className="text-muted-foreground">{noTime}</p>}
              {clash.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-1.5">
                  <TriangleAlertIcon className="size-4 shrink-0 text-warning-soft-foreground" aria-hidden />
                  {clash.length === 1 ? clash[0].name : `${clash.length} pages`} already {clash.length === 1 ? "has" : "have"} a post then.
                  <Button variant="link" className={NOTE_LINK} onClick={() => setWhen("slot")}>
                    Use next free slot
                  </Button>
                </p>
              )}
              {/* TikTok asks for this line above the button whenever a page posts to it (Content Sharing Guidelines). */}
              {hasContent && tiktokPosting.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  By posting, you agree to TikTok&apos;s{" "}
                  {branded && (
                    <>
                      <a href={TIKTOK_BRANDED} target="_blank" rel="noopener noreferrer" className={POLICY_LINK}>
                        Branded Content Policy
                      </a>{" "}
                      and{" "}
                    </>
                  )}
                  <a href={TIKTOK_MUSIC} target="_blank" rel="noopener noreferrer" className={POLICY_LINK}>
                    Music Usage Confirmation
                  </a>
                </p>
              )}
            </div>
            {/* The buttons stay together; a long note above wraps on its own line. */}
            <div className="ml-auto flex items-center gap-3">
              {/* Keeps the whole post in Drafts (AC-SOC-P-14). A scheduled post never goes back to Draft, so not when
                  editing one. */}
              {!liveEdit && (
                <Button variant="outline" onClick={saveDraft}>
                  Save draft
                </Button>
              )}
              <DropdownMenu>
                <Hint label={whenHint}>
                  <DropdownMenuTrigger asChild>
                    <Button ref={whenRef} variant="outline" className="max-w-96" aria-label={`When: ${whenLabel}. ${whenHint}`}>
                      <CalendarClockIcon data-icon="inline-start" />
                      <span className="truncate">{whenLabel}</span>
                      <ChevronDownIcon data-icon="inline-end" />
                    </Button>
                  </DropdownMenuTrigger>
                </Hint>
                <DropdownMenuContent align="end" className="w-max max-w-80">
                  <DropdownMenuRadioGroup
                    value={how}
                    onValueChange={(v) => {
                      if (v === "pick") setSchedOpen(true);
                      else setWhen(v as When);
                    }}
                  >
                    <DropdownMenuRadioItem value="slot" disabled={!!nowOnly} className="items-start">
                      <span className="flex flex-col">
                        {day ? `First free slot, ${dayLabel(day)}` : "Next free slot"}
                        <span className="text-sm text-muted-foreground">
                          {nowOnly
                            ? `${brand(nowOnly.network)} can't schedule`
                            : slot
                              ? `${whenShort(slot)} · from posting times`
                              : going.length
                                ? day
                                  ? "No free slots that day"
                                  : "No slots on these pages"
                                : "Pick pages first"}
                        </span>
                      </span>
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="now" className="items-start">
                      <span className="flex flex-col">
                        Publish now
                        <span className="text-sm text-muted-foreground">Goes out right away</span>
                      </span>
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="pick" disabled={!!nowOnly} className="items-start">
                      <span className="flex flex-col">
                        Pick a time…
                        <span className="text-sm text-muted-foreground">{when === "pick" ? whenShort(pickIso) : "Any date and time"}</span>
                      </span>
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  {/* Where "free slots" come from: each page's weekly posting times in Accounts. */}
                  <DropdownMenuItem asChild className="text-muted-foreground">
                    <Link href="/social/accounts">Edit posting times</Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {partial ? (
                <Hint label="Pages with a problem are left out">
                  <Button onClick={() => attempt()}>{primary}</Button>
                </Hint>
              ) : (
                <Button onClick={() => attempt()}>{primary}</Button>
              )}
            </div>
          </div>
        </div>

        {/* How it looks: each picked network's version, beside the words. */}
        <PreviewPanel
          rows={rows}
          hasContent={hasContent}
          active={activeNet}
          onActive={setActiveNet}
          overrides={overrides}
          onOverride={(n, t) => {
            touch();
            setOverrides((o) => {
              const next = { ...o };
              if (t === null) delete next[n];
              else next[n] = t;
              return next;
            });
          }}
          opened={opened}
          onOpened={(n, open) => setOpened((o) => ({ ...o, [n]: open }))}
          onAccept={(n, t) => {
            touch();
            setAccepted((a) => ({ ...a, [n]: t }));
          }}
          onPickMedia={(kind, n) => pickMedia(kind, n)}
          tiktokDrafts={tiktokDrafts}
          tiktok={tiktok}
          onTiktok={(id, c) => {
            touch();
            setTiktok((all) => ({ ...all, [id]: c }));
          }}
          tried={tried}
          aiMade={aiMade}
          onTiktokDraft={(id, on) => {
            touch();
            setTiktokDrafts((d) => (on ? [...d.filter((x) => x !== id), id] : d.filter((x) => x !== id)));
          }}
          onAddPages={() => setPickerOpen(true)}
          when={how === "now" || !goAt ? "Just now" : whenShort(goAt)}
        />
      </div>

      {/* A centred modal (designer 2026-12-03), so the brief has room and focus. */}
      <Dialog
        open={aiOpen}
        onOpenChange={(o) => {
          setAiOpen(o);
          if (!o) setBriefError(false);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>What should Saella post?</DialogTitle>
            <DialogDescription className="sr-only">Saella writes one version, then fits it to each network.</DialogDescription>
          </DialogHeader>
          <Field data-invalid={(briefError && thinBrief) || longBrief ? true : undefined}>
            <FieldLabel htmlFor="np-brief" className="sr-only">
              What is the post about?
            </FieldLabel>
            <Textarea
              id="np-brief"
              value={brief}
              placeholder={SAMPLE_BRIEF}
              className="min-h-32"
              aria-invalid={(briefError && thinBrief) || longBrief ? true : undefined}
              onChange={(e) => setBrief(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) write();
              }}
            />
            <div className="flex items-start justify-between gap-4">
              {longBrief ? (
                <FieldError>Keep it under {BRIEF_MAX.toLocaleString("en-US")} characters.</FieldError>
              ) : briefError && thinBrief ? (
                <FieldError>Add a few more words: what you&apos;re sharing and for whom.</FieldError>
              ) : (
                <span />
              )}
              <span className={cn("shrink-0 text-xs tabular-nums", longBrief ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
                {briefLen.toLocaleString("en-US")} / {BRIEF_MAX.toLocaleString("en-US")}
              </span>
            </div>
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAiOpen(false)}>
              Cancel
            </Button>
            <Button disabled={writing || !brief.trim()} aria-busy={writing || undefined} onClick={write}>
              {writing ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
              {text.trim() ? "Rewrite" : "Write"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedDialog
        open={leaveTo !== null}
        title="Save changes to this post?"
        description={source?.scheduledAt ? `It's scheduled for ${whenText(source.scheduledAt)}. Leaving now drops your edits.` : "Leaving now drops your edits."}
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
          setTried(true);
          const stop = stopper();
          // Can't go as it is: stay and show what's missing.
          if (stop) return stop();
          if (to) send(to);
        }}
      />

      <Dialog open={schedOpen} onOpenChange={setSchedOpen}>
        <DialogContent
          className="sm:max-w-sm"
          // Opened from a menu item that is gone by now: focus goes back to the When button, not the page body (L3).
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            whenRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Pick a time</DialogTitle>
            <DialogDescription>{ACCOUNT_TZ}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
            <DatePicker aria-label="Date" value={date} min={TODAY} onChange={setDate} />
            <Label htmlFor="np-time" className="sr-only">
              Time
            </Label>
            <TimePicker id="np-time" value={time} onChange={setTime} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSchedOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!date || !time}
              onClick={() => {
                setWhen("pick");
                setSchedOpen(false);
              }}
            >
              Use this time
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
