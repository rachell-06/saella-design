"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BanIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  CopyIcon,
  EllipsisIcon,
  FilePenLineIcon,
  FileTextIcon,
  FolderIcon,
  LayersIcon,
  PencilIcon,
  PlusIcon,
  RotateCwIcon,
  SearchIcon,
  SendIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { useAgentRun } from "@/app/(app)/agent/_components/agent-run-provider";
import { ComposeDialog } from "@/app/(app)/social/new/_components/compose-screen";
import { PageHeader } from "@/components/layout/page-header";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FilterCheckList,
  FilterChips,
  FilterField,
  FilterMultiSelect,
  FilterPopover,
  FilterSelect,
  type FilterChip,
} from "@/components/saella/filter-popover";
import { PeriodPicker } from "@/components/saella/period-picker";
import { Hint } from "@/components/saella/hint";
import { TablePager } from "@/components/saella/table-pager";
import { manyDrafts, manyScheduled, SUPPORTED_NETWORKS, type SocialNetwork, type SocialPost } from "@/lib/mock/social";
import { socialActions, socialNow, useSocial } from "@/lib/mock/social-store";
import { SCROLL_TABLE } from "@/lib/scroll";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import {
  COLLECTION_HAS,
  COLLECTION_SORTS,
  CollectionsView,
  pickCollections,
  type CollectionHas,
  type CollectionQuery,
  type CollectionSort,
} from "./collections-view";
import { DeletePostDialog } from "./delete-post-dialog";
import {
  addDays,
  agoText,
  asDayKey,
  dayKey,
  dayLabel,
  inFilter,
  laterPart,
  listRange,
  MAX_WINDOW_DAYS,
  NOW_MS,
  partKey,
  phaseOf,
  POST_FILTERS,
  postStatus,
  publishingNow,
  timeOf,
  timeParts,
  TODAY_KEY,
  whenOf,
  type PostFilter,
} from "./model";
import { PageMarks } from "./page-marks";
import { cancelPost, postActions, retryFailed } from "./post-ops";
import { PublishNowDialog } from "./publish-now-dialog";
import { PostViewSheet } from "./post-view-sheet";
import { ScheduleView, type CalendarMode } from "./schedule-view";
import { brand, isDue, postName } from "./rules";
import { ScheduleAgainButton } from "./schedule-again";
import { activeTab, MediaTile, type MediaType, mediaTypeOf, PostStatusTag } from "./shared";

/** The Type filter's options (designer 2026-12-08). */
const MEDIA_TYPES: { value: MediaType; label: string }[] = [
  { value: "video", label: "Video" },
  { value: "image", label: "Image" },
  { value: "mixed", label: "Image + video" },
  { value: "text", label: "Text" },
];
/** List's date window (designer 2026-12-08, replaces paging): presets and a custom range of up to 30 days. */
const WINDOW_PRESETS = [
  { value: "next30", label: "Next 30 days" },
  { value: "last30", label: "Last 30 days" },
];
/** List loads this many posts at a time as the user scrolls (no pager, designer 2026-12-09). */
const LIST_PAGE = 15;
/** The short wait the loader shows before the next posts come in. */
const LIST_LOAD_MS = 600;
/** List under Status › Drafts (designer 2026-12-09, back from its own tab): every draft, searched, last edited first,
 *  paged. */
const DRAFT_PAGE_SIZES = [20, 50, 100];
const editedOf = (p: SocialPost) => Date.parse(p.editedAt ?? p.createdAt);
/** Last edited first. */
const byEdited = (a: SocialPost, b: SocialPost) => editedOf(b) - editedOf(a);
/** A draft's name in the drafts list: its title, else the first line of its words (cut to one line by the row). */
function draftName(p: SocialPost) {
  const text = p.body || p.targets.find((t) => t.bodyOverride)?.bodyOverride || "";
  return p.title?.trim() || text.split("\n").map((l) => l.trim()).find(Boolean) || "Untitled post";
}

/** Posts › List or Calendar, the Collections tab (`?view=`). */
type View = "list" | "schedule" | "collections";
const VIEWS: View[] = ["schedule", "collections"];

/** The loader at the foot of List: coming into view, it waits a moment, then asks for the next posts. */
function LoadMore({ onMore }: { onMore: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);
  useEffect(() => {
    more.current = onMore;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !timer) timer = window.setTimeout(() => more.current(), LIST_LOAD_MS);
      },
      { rootMargin: "120px" }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  return (
    <div ref={ref} className="flex items-center justify-center border-t py-4 text-muted-foreground">
      <Spinner className="size-5" aria-label="Loading more posts" />
    </div>
  );
}
/** Old links said ?tab= (before List / Schedule, 2026-12-07): each still lands on its Status filter. */
const TAB_ALIAS: Record<string, PostFilter> = { upcoming: "scheduled", drafts: "drafts", published: "published" };

// Same exclusions as DataTable's onRowClick: controls in the row keep their own click.
const ROW_CLICK_IGNORE = "button, a, input, label, textarea, [role=checkbox], [role=menuitem], [data-no-row-click]";

type Group = { key: string; label: string; posts: SocialPost[] };

/** Posts grouped by day in workspace time (Buffer's list, Competitor.md B5). One list (designer 2026-12-07): today and
 *  the days ahead first, soonest first; then earlier days, newest first. The Published filter reads newest first
 *  throughout. Only posts with a time: drafts without one show under Status › Drafts. */
function groupByDay(timed: SocialPost[], filter: PostFilter | null, highlight: number | null): Group[] {
  const day = (key: string, desc: boolean): Group => {
    const posts = timed
      .filter((p) => dayKey(whenOf(p)!) === key)
      .sort((a, b) => (desc ? -1 : 1) * (Date.parse(whenOf(a)!) - Date.parse(whenOf(b)!)));
    // A post just made sits at the top of its day, highlighted, so the eye lands on it.
    const i = posts.findIndex((p) => p.id === highlight);
    if (i > 0) posts.unshift(...posts.splice(i, 1));
    return { key, label: dayLabel(key), posts };
  };
  const keys = [...new Set(timed.map((p) => dayKey(whenOf(p)!)))].sort();
  if (filter === "published") return keys.reverse().map((k) => day(k, true));
  const ahead = keys.filter((k) => k >= TODAY_KEY).map((k) => day(k, false));
  const earlier = keys
    .filter((k) => k < TODAY_KEY)
    .reverse()
    .map((k) => day(k, true));
  return [...ahead, ...earlier];
}

// Social home (designer 2026-12-04, marketing teams; List / Schedule 2026-12-07): what goes out, what needs a look,
// what came back. A health alert only when a page needs reconnecting, then two views of the same posts: List (one list
// grouped by day, a status tag and each page's mark on every row) and Schedule (a month or week calendar), both narrowed
// by one Filter (status, network, page, collection; designer 2026-12-07). Presentation: Studio Admin kanban "List"
// (group header rows, task rows below) and calendar page.
export function PostsScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const run = useAgentRun();
  const social = useSocial();
  const { accounts, collections } = social;
  const preview = params.get("state");
  // Preview ?state=many (designer 2026-12-08): 100 drafts, to see the drafts list at scale, and 60
  // scheduled posts for List's scroll loader (2026-12-09). They join the session's posts, so Edit, Duplicate and Delete work on them as on any post.
  useEffect(() => {
    if (preview === "many") socialActions.seedPosts("many", [...manyDrafts, ...manyScheduled]);
  }, [preview]);
  const posts = social.posts;

  const viewParam = params.get("view");
  // Links to the old Drafts tab (?view=drafts, ?tab=drafts) open List under Status › Drafts; the URL is tidied below.
  const oldDrafts = viewParam === "drafts" || params.get("tab") === "drafts";
  const view: View = VIEWS.includes(viewParam as View) ? (viewParam as View) : "list";
  const statusParam = params.get("status") ?? (viewParam === "drafts" ? "drafts" : TAB_ALIAS[params.get("tab") ?? ""]) ?? null;
  const filter = POST_FILTERS.some((f) => f.value === statusParam) ? (statusParam as PostFilter) : null;
  const calMode: CalendarMode = params.get("cal") === "week" ? "week" : "month";
  const anchor = asDayKey(params.get("day")) ?? TODAY_KEY;
  const nets = (params.get("net")?.split(",").filter(Boolean) ?? []) as SocialNetwork[];
  const accs = (params.get("acc")?.split(",") ?? []).map(Number).filter(Boolean);
  // A collection that doesn't exist (an old link, a deleted one) is no filter at all (L12): it never shows "—".
  const colParam = Number(params.get("collection")) || null;
  const collection = colParam !== null && collections.some((c) => c.id === colParam) ? colParam : null;
  const highlight = Number(params.get("highlight")) || null;
  // How far List has loaded, for this set of filters (`listKey`): it starts again when they change.
  const listKey = [...params.entries()].filter(([k]) => k !== "post" && k !== "highlight").map((e) => e.join("=")).join("&");
  const [loaded, setLoaded] = useState({ key: listKey, n: LIST_PAGE });
  // The List's date window: next 30 days by default, last 30, or a custom range clamped to 30 days.
  const winKey = params.get("range") === "last30" ? "last30" : params.get("range") === "custom" && params.get("from") && params.get("to") ? "custom" : "next30";
  const win =
    winKey === "last30"
      ? { from: addDays(TODAY_KEY, -(MAX_WINDOW_DAYS - 1)), to: TODAY_KEY }
      : winKey === "custom"
        ? // The picker can't pick more than 30 days; a hand-edited link keeps its first 30.
          { from: params.get("from")!, to: [params.get("to")!, addDays(params.get("from")!, MAX_WINDOW_DAYS - 1)].sort()[0] }
        : { from: TODAY_KEY, to: addDays(TODAY_KEY, MAX_WINDOW_DAYS - 1) };
  const winLabel = winKey === "custom" ? `${dayLabel(win.from)} – ${dayLabel(win.to)}` : WINDOW_PRESETS.find((w) => w.value === winKey)!.label;
  // Media type filter (designer 2026-12-08): video, photos, both, or text only.
  const typeParam = params.get("type");
  const mediaType = MEDIA_TYPES.some((t) => t.value === typeParam) ? (typeParam as MediaType) : null;
  // The open post: ?post=, or ?view=<id> from links made before ?view= meant List / Schedule.
  const viewing = Number(params.get("post")) || Number(params.get("view")) || null;

  // Filters, status among them, replace the URL (refining a list is not a place to go back to); List / Schedule and an
  // open post are places, so they push: browser Back closes the sheet, then goes back a view, before it leaves Posts.
  const setParams = (patch: Record<string, string | null>, push = false) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") q.delete(k);
      else q.set(k, v);
    }
    const s = q.toString();
    const href = s ? `${pathname}?${s}` : pathname;
    if (push) router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  };
  // An old Drafts-tab link, or a link that lights up a draft with no time (it sits on no day): List under Status ›
  // Drafts, in place.
  const looseHighlight =
    view === "list" && filter !== "drafts" && highlight !== null && posts.some((p) => p.id === highlight && phaseOf(p) === "draft" && !whenOf(p));
  useEffect(() => {
    if (!oldDrafts && !looseHighlight) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("view") === "drafts") q.delete("view");
    q.delete("tab");
    q.set("status", "drafts");
    router.replace(`${pathname}?${q}`, { scroll: false });
  }, [oldDrafts, looseHighlight, pathname, router]);
  const unknownCollection = colParam !== null && collection === null;
  useEffect(() => {
    if (!unknownCollection) return;
    // Deleted just now on the Collections tab: that toast already said so; the filter just goes.
    if (view !== "collections") toast("That collection doesn't exist any more", { id: "soc-col-missing", description: "Showing every post." });
    const q = new URLSearchParams(window.location.search);
    q.delete("collection");
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [unknownCollection, view, pathname, router]);
  // A link to a post that isn't there (deleted, mistyped) says so instead of opening nothing (QA 2026-12-08), and the
  // link drops it. Checked when the link changes only: deleting the open post must not read as a broken link.
  useEffect(() => {
    if (viewing === null || socialNow().posts.some((p) => p.id === viewing)) return;
    toast("That post doesn't exist any more", { id: "soc-post-missing" });
    const q = new URLSearchParams(window.location.search);
    q.delete("post");
    if (Number(q.get("view"))) q.delete("view");
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new link is checked (see above)
  }, [viewing]);
  // The post opened from this list (its own history entry): closing it steps back over that entry, so Back afterwards
  // doesn't reopen it. A post opened by a link from elsewhere (Inbox) closes in place.
  const pushedView = useRef<number | null>(null);
  const legacyView: Record<string, null> = Number(params.get("view")) ? { view: null } : {};
  const openPost = (id: number) => {
    pushedView.current = id;
    setParams({ post: String(id), ...legacyView }, true);
  };
  const closePost = () => {
    if (pushedView.current !== null && pushedView.current === viewing) {
      pushedView.current = null;
      router.back();
    } else setParams({ post: null, ...legacyView });
  };

  // Pages on their way out move on by themselves (the live list polls while anything is publishing).
  const movingKey = posts
    .filter(publishingNow)
    .map((p) => p.id)
    .join();
  useEffect(() => {
    if (!movingKey) return;
    const timer = window.setTimeout(() => {
      for (const id of movingKey.split(",").map(Number)) {
        socialActions.updatePost(id, (p) => {
          let stepped = false;
          return {
            ...p,
            targets: p.targets.map((t) => {
              if (stepped) return t;
              if (t.status === "publishing") {
                stepped = true;
                return { ...t, status: "published", publishedAt: new Date(NOW_MS).toISOString(), permalink: `https://www.${t.network}.com/northwind/${t.id}`, metrics: null };
              }
              if (t.status === "queued" && !t.issue) {
                stepped = true;
                return { ...t, status: "publishing" };
              }
              return t;
            }),
          };
        });
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [movingKey]);

  // The new post's row: scrolled into view once, its tint fades after a few seconds.
  const [faded, setFaded] = useState<number | null>(null);
  const lit = highlight && faded !== highlight ? highlight : null;
  useEffect(() => {
    if (!highlight) return;
    const t1 = window.setTimeout(() => document.getElementById(`soc-post-${highlight}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    const t2 = window.setTimeout(() => setFaded(highlight), 4000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [highlight]);

  const [deleting, setDeleting] = useState<SocialPost | null>(null);
  const [publishing, setPublishing] = useState<number | null>(null);
  // The search box of Status › Drafts and of the Collections tab. Search and sort are filters, so they live in the URL
  // (?q=, ?sort=; PATTERNS.md §9.1) and belong to where they were typed: switching tabs or leaving Drafts drops them.
  // The box keeps its own text and writes the URL after a short pause. A new search or page size reads from page 1.
  const qParam = params.get("q") ?? "";
  const [query, setQuery] = useState(qParam);
  const [syncedQ, setSyncedQ] = useState(qParam);
  const [writtenQ, setWrittenQ] = useState(qParam);
  if (qParam !== syncedQ) {
    // The URL changed by itself (Back, a link, another tab): the box follows it.
    setSyncedQ(qParam);
    if (qParam !== writtenQ) setQuery(qParam);
  }
  const sortParam = params.get("sort");
  useEffect(() => {
    if (query === qParam) return;
    const t = window.setTimeout(() => {
      const q = new URLSearchParams(window.location.search);
      setWrittenQ(query);
      if (query) q.set("q", query);
      else q.delete("q");
      const s = q.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    }, 300);
    return () => window.clearTimeout(t);
  }, [query, qParam, pathname, router]);
  const [draftPage, setDraftPage] = useState(0);
  const [draftPageSize, setDraftPageSize] = useState(DRAFT_PAGE_SIZES[0]);
  const draftScroll = useRef<HTMLUListElement>(null);
  // The Posts Filter, opened from "Change dates" at the foot of List too.
  const [filterOpen, setFilterOpen] = useState(false);
  // Collections tab: search (the box above), "Has" and Network in its Filter (?has=, ?cnet=), and a sort.
  const colHas = (params.get("has")?.split(",") ?? []).filter((h): h is CollectionHas => COLLECTION_HAS.some((o) => o.value === h));
  const colNets = (params.get("cnet")?.split(",").filter(Boolean) ?? []) as SocialNetwork[];
  const colSort: CollectionSort = COLLECTION_SORTS.some((o) => o.value === sortParam) ? (sortParam as CollectionSort) : "next";
  const colQuery: CollectionQuery = { text: view === "collections" ? query : "", has: colHas, networks: colNets, sort: colSort };

  const matches = (p: SocialPost) =>
    (!nets.length || p.targets.some((t) => nets.includes(t.network))) &&
    (!accs.length || p.targets.some((t) => accs.includes(t.accountId))) &&
    (collection === null || p.collectionId === collection) &&
    (mediaType === null || mediaTypeOf(p.media) === mediaType);
  const shown = posts.filter(matches);
  // A date window instead of pages (designer 2026-12-08): List shows up to 30 days. Calendar has its own month or week,
  // not this window. Posts with no time (drafts) show only on List under Status › Drafts, which has no window.
  const inWindow = (p: SocialPost) => {
    const k = dayKey(whenOf(p)!);
    return k >= win.from && k <= win.to;
  };
  const inDates = (p: SocialPost, status: PostFilter | null) =>
    (view === "list" && status === "drafts") || (!!whenOf(p) && (view !== "list" || inWindow(p)));
  // List under Status › Drafts: every draft as one list, searched and paged, not grouped by day.
  const draftsList = view === "list" && filter === "drafts";
  // Filter counts, one rule (PATTERNS.md §9.24, QA 2026-12-08): each option counts the posts it would show with every
  // other filter on as it is, dates included; its own filter is left out, so picking it shows exactly that number.
  type Facet = "status" | "collection" | "type";
  const passes = (p: SocialPost, skip: Facet, status = filter) =>
    (!nets.length || p.targets.some((t) => nets.includes(t.network))) &&
    (!accs.length || p.targets.some((t) => accs.includes(t.accountId))) &&
    (skip === "collection" || collection === null || p.collectionId === collection) &&
    (skip === "type" || mediaType === null || mediaTypeOf(p.media) === mediaType) &&
    (skip === "status" || status === null || inFilter(p, status)) &&
    inDates(p, status);
  const countBy = (skip: Facet, test: (p: SocialPost) => boolean) => posts.filter((p) => passes(p, skip) && test(p)).length;
  // Each Status counts with its own dates: Drafts on List counts every draft, as picking it shows.
  const counts = Object.fromEntries(
    POST_FILTERS.map((f) => [f.value, posts.filter((p) => passes(p, "status", f.value) && inFilter(p, f.value)).length])
  ) as Record<PostFilter, number>;
  // List and Schedule both show the posts left after every filter, status included.
  const listed = filter ? shown.filter((p) => inFilter(p, filter)) : shown;
  // Search and sort belong to their tab: switching tabs (or List / Calendar) drops them.
  const setView = (v: View, cal: CalendarMode = "month") => {
    setQuery("");
    setDraftPage(0);
    setParams({ view: v === "list" ? null : v, cal: v === "schedule" && cal === "week" ? "week" : null, day: null, open: null, q: null, sort: null, highlight: null }, true);
  };
  // List / Month / Week: between Month and Week the day shown stays, as the calendar's own switch did.
  const showAs = (v: "list" | CalendarMode) => {
    if (v === "list") return setView("list");
    if (view === "schedule") return setParams({ cal: v === "month" ? null : v, day: anchor === TODAY_KEY ? null : anchor });
    setView("schedule", v);
  };
  // The drafts search belongs to Status › Drafts: another status drops it. So does the lit-up post, so a draft with no
  // time doesn't pull the list back to Drafts.
  const setFilter = (f: PostFilter | null) => {
    setDraftPage(0);
    if (f !== "drafts") setQuery("");
    setParams({ status: f, tab: null, highlight: null, ...(f !== "drafts" ? { q: null } : {}) });
  };

  const connectedNets = SUPPORTED_NETWORKS.filter((n) => accounts.some((a) => a.network === n));
  const postable = accounts.filter((a) => a.status !== "disabled");

  // The date window is a filter of List (designer 2026-12-09): a chip, and counted, when it isn't the next 30 days.
  // Drafts have no window, so not under Status › Drafts.
  const chips: FilterChip[] = [
    ...(view === "list" && !draftsList && winKey !== "next30"
      ? [{ key: "when", label: "When", value: winLabel, onRemove: () => setParams({ range: null, from: null, to: null }) }]
      : []),
    ...(filter
      ? [{ key: "status", label: "Status", value: POST_FILTERS.find((f) => f.value === filter)!.label, onRemove: () => setFilter(null) }]
      : []),
    ...nets.map((n) => ({ key: `net-${n}`, label: "Network", value: brand(n), onRemove: () => setParams({ net: nets.filter((x) => x !== n).join() }) })),
    ...accs.map((id) => {
      const a = accounts.find((x) => x.id === id);
      return { key: `acc-${id}`, label: "Page", value: a ? `${a.name} (${brand(a.network)})` : String(id), onRemove: () => setParams({ acc: accs.filter((x) => x !== id).join() }) };
    }),
    ...(collection !== null
      ? [{ key: "col", label: "Collection", value: collections.find((c) => c.id === collection)?.name ?? "—", onRemove: () => setParams({ collection: null }) }]
      : []),
    ...(mediaType
      ? [{ key: "type", label: "Type", value: MEDIA_TYPES.find((t) => t.value === mediaType)!.label, onRemove: () => setParams({ type: null }) }]
      : []),
  ];
  const clearAll = () => {
    setQuery("");
    setDraftPage(0);
    setParams({ status: null, tab: null, net: null, acc: null, collection: null, type: null, range: null, from: null, to: null, q: null, highlight: null });
  };
  // Collections tab: one chip per "Has" and network; Clear all drops the search too, the sort stays.
  const colChips: FilterChip[] = [
    ...colHas.map((h) => ({
      key: `has-${h}`,
      label: "Has",
      value: COLLECTION_HAS.find((o) => o.value === h)!.label,
      onRemove: () => setParams({ has: colHas.filter((x) => x !== h).join() }),
    })),
    ...colNets.map((n) => ({ key: `cnet-${n}`, label: "Network", value: brand(n), onRemove: () => setParams({ cnet: colNets.filter((x) => x !== n).join() }) })),
  ];
  const clearCollections = () => {
    setQuery("");
    setParams({ has: null, cnet: null, q: null });
  };
  // Each "Has" counts the collections it would show with the search and networks as they are.
  const hasCount = (h: CollectionHas) => pickCollections(collections, posts, { ...colQuery, has: [h] }).length;
  const pageLabel = (id: number) => {
    const a = accounts.find((x) => x.id === id)!;
    return `${a.name} (${brand(a.network)})`;
  };

  // New post opens the composer in a large modal over Posts (designer 2026-12-08); `composing` holds what it starts
  // with (a collection, a day and time picked on Schedule), as /social/new would read them from its URL.
  const [composing, setComposing] = useState<string | null>(null);
  // The post whose sheet opened the composer: focus goes to its row after, the sheet's own button is gone.
  const composedFrom = useRef<number | null>(null);
  const rowOf = (id: number) => document.querySelector<HTMLElement>(`#soc-post-${id} button, [data-cal-post="${id}"]`);
  // Collections: the New collection dialog, and the one just made (its card opens).
  const [naming, setNaming] = useState(false);
  const [madeCollection, setMadeCollection] = useState<number | null>(null);
  // ?open=<id> (an old /social/campaigns/<id> link, designer 2026-12-08): that collection's card opens. One that no
  // longer exists opens nothing.
  const openParam = Number(params.get("open")) || null;
  const linkedCollection = openParam !== null && collections.some((c) => c.id === openParam) ? openParam : null;
  const newPost = (start: { collection?: number | null; date?: string; time?: string | null } = {}) => {
    const q = new URLSearchParams();
    const col = start.collection === undefined ? collection : start.collection;
    if (col) q.set("collection", String(col));
    if (start.date) q.set("date", start.date);
    if (start.time) q.set("time", start.time);
    setComposing(q.toString());
  };
  // Sent, scheduled or saved: the modal closes and the new post lights up on List, as when the page came back here.
  // Filters it wouldn't pass are cleared so the row is there to see.
  const composed = (id: number) => {
    setComposing(null);
    const p = socialNow().posts.find((x) => x.id === id);
    // Started from a collection's card: it lights up there, in its collection.
    if (view === "collections" && p) return setParams({ highlight: String(id) });
    // A saved draft comes back to plain Posts, no Status filter (designer 2026-12-10, was Status › Drafts): one with
    // a time lights up at its day like any post; one with no time has no day on List, so nothing lights up.
    const loose = p && phaseOf(p) === "draft" && !whenOf(p);
    setQuery("");
    setDraftPage(0);
    const keep = p && !loose && matches(p);
    setParams(
      {
        highlight: loose ? null : String(id),
        view: null,
        cal: null,
        day: null,
        status: null,
        tab: null,
        q: null,
        sort: null,
        // Scheduled past List's 30 days: its dates move so the new post is there to see.
        ...(listRange(p && !loose ? whenOf(p) : null) ?? { range: null, from: null, to: null }),
        ...(keep ? {} : { net: null, acc: null, collection: null, type: null }),
      },
      view !== "list"
    );
  };
  /** Scheduled again past List's 30 days: its dates move so the post stays in sight. */
  const showTime = (id: number, at: string) => {
    const range = view === "list" && listRange(at);
    if (range) setParams({ highlight: String(id), ...range });
  };
  // The agent's social task starts in the dock beside Posts, no page jump (designer 2026-12-08); Saella asks what to
  // post first, nothing runs on its own (designer 2026-12-09).
  const postWithAgent = () => run.askForPost();
  const header = (
    <PageHeader
      title="Posts"
      description="Plan, publish and measure your social posts."
      actions={
        // One split button (designer 2026-12-10): the agent writes it in one click; writing it yourself is in ▾.
        <ButtonGroup>
          <Button variant="ai" size="sm" onClick={postWithAgent}>
            <SparklesIcon data-icon="inline-start" />
            New post
          </Button>
          <ButtonGroupSeparator className="bg-primary-soft-foreground/20" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ai" size="icon-sm" aria-label="More ways to post">
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => newPost()}>
                <PencilIcon />
                Write it myself
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </ButtonGroup>
      }
    />
  );

  if (preview === "loading") {
    return (
      <>
        {header}
        <div className="flex flex-col gap-4" aria-busy>
          <Skeleton className="h-9 w-96" />
          <Skeleton className="h-96 rounded-card" />
        </div>
      </>
    );
  }
  if (preview === "error") {
    return (
      <>
        {header}
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Couldn&apos;t load your posts</AlertTitle>
          <AlertDescription>Check your connection, then try again.</AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={() => router.replace("/social")}>
              Retry
            </Button>
          </AlertAction>
        </Alert>
      </>
    );
  }

  /** `inDrafts`: a row of List under Status › Drafts, where the filter already says Draft: no tag, no page marks, and
   *  the second line says when it was last edited. `dated`: no day header above the row (drafts list, a collection's
   *  posts), so its
   *  first column says the day too. */
  const row = (p: SocialPost, { inDrafts = false, dated = inDrafts }: { inDrafts?: boolean; dated?: boolean } = {}) => {
    const at = whenOf(p);
    const status = postStatus(p);
    // A Status filter that already says the status doesn't repeat it on every row (PATTERNS.md §9.1).
    const can = postActions(p);
    const name = inDrafts ? draftName(p) : postName(p) || "Untitled post";
    const type = mediaTypeOf(p.media);
    // The second line holds the collection only (designer 2026-12-09, twice; every post has one): a folder + its name that opens it on
    // the Collections tab, left out inside a collection's own card. No numbers here; results live in the post's sheet.
    // In the drafts list it also says when the draft was last edited.
    const edited = inDrafts ? `Edited ${agoText(p.editedAt ?? p.createdAt)}` : null;
    const col = view !== "collections" ? collections.find((c) => c.id === p.collectionId) : undefined;
    const sub = col && (
      <Button
        variant="ghost"
        size="xs"
        className="-ml-1.5 h-6 max-w-[calc(100%+0.375rem)] min-w-0 shrink gap-1 px-1.5 text-sm font-normal text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
        onClick={() => setParams({ view: "collections", open: String(col.id), cal: null, day: null }, true)}
        aria-label={`Open collection ${col.name}`}
      >
        <FolderIcon data-icon="inline-start" />
        <span className="min-w-0 truncate" title={col.name}>
          {col.name}
        </span>
      </Button>
    );
    return (
      <li
        key={partKey(p)}
        id={laterPart(p) ? undefined : `soc-post-${p.id}`}
        aria-current={viewing === p.id || undefined}
        className={cn(
          "group/row flex cursor-pointer items-center gap-4 border-t px-4 py-3 transition-colors duration-500 first:border-t-0 hover:bg-muted/50 aria-[current=true]:bg-primary-subtle",
          lit === p.id && "bg-primary-subtle"
        )}
        onClick={(e) => {
          const el = e.target as HTMLElement;
          if (!e.currentTarget.contains(el) || el.closest(ROW_CLICK_IGNORE)) return;
          if (window.getSelection()?.toString()) return;
          openPost(p.id);
        }}
      >
        {dated ? (
          // No day header above the row: its day and time here, or "No time". Always in full (designer 2026-12-08: the
          // day was cut to "Thu, Oct…"): room for the longest day, and the column grows rather than cut it.
          <span className="flex w-24 min-w-max shrink-0 flex-col text-xs leading-snug whitespace-nowrap text-muted-foreground tabular-nums">
            {at ? (
              <>
                <span>{dayLabel(dayKey(at))}</span>
                <span>{timeOf(at)}</span>
              </>
            ) : (
              "No time"
            )}
          </span>
        ) : (
          <span className="w-16 shrink-0 text-sm text-muted-foreground tabular-nums">{at ? timeOf(at) : ""}</span>
        )}
        {p.media[0] ? (
          // The post's media type on its thumbnail (designer 2026-12-08): a video tile carries its play mark; photos
          // and video together get a stack mark in the corner.
          <span className="relative shrink-0">
            <MediaTile media={p.media[0]} className="size-10 rounded-md [&_svg]:size-4" />
            {type === "mixed" && (
              <Hint label="Photos and video">
                <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-sm bg-card text-muted-foreground ring-1 ring-border">
                  <LayersIcon className="size-3" aria-hidden />
                  <span className="sr-only">Photos and video</span>
                </span>
              </Hint>
            )}
          </span>
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md border text-muted-foreground">
            <FileTextIcon className="size-4" aria-hidden />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <Button
            variant="link"
            className="h-auto max-w-full justify-start border-0 p-0 font-medium text-foreground hover:no-underline"
            onClick={() => openPost(p.id)}
          >
            <span className="truncate" title={name}>
              {name}
            </span>
          </Button>
          {(sub || edited) && (
            <span className="flex max-w-full min-w-0 items-center gap-1 text-sm text-muted-foreground">
              {sub}
              {/* The collection button's own padding already spaces it: the dot pulls in to sit evenly. */}
              {sub && edited && (
                <span aria-hidden className="-ml-1.5">
                  ·
                </span>
              )}
              {edited && <span className="shrink-0 whitespace-nowrap">{edited}</span>}
            </span>
          )}
        </div>
        {/* The post's own status, one column wide on every row so the tags line up (PATTERNS.md §9.1). The drafts list
            has no tag and no marks: no empty columns there, so the name keeps its room when the agent is docked beside
            (UX pass 2026-12-08: "Kiln day behin…" beside blank space). Two tags only (designer 2026-12-08): Draft, and
            Sending while any page is still going out, beside Retry too (designer 2026-12-10, `postStatus().tag`). The outcome
            (published, failed, scheduled) reads on each page's mark beside it. */}
        {!inDrafts && (
          <span className="flex w-40 shrink-0 items-center @max-4xl/posts:w-24">
            {status.tag && <PostStatusTag label={status.tag} />}
          </span>
        )}
        {/* A draft shows its words only, no networks (designer 2026-12-08); the column keeps its width so rows line up. */}
        {inDrafts ? null : phaseOf(p) === "draft" ? (
          <span aria-hidden className="w-44 shrink-0 @max-4xl/posts:w-32" />
        ) : (
          <PageMarks targets={p.targets} accounts={accounts} due={isDue(p)} className="w-44 shrink-0 flex-nowrap @max-4xl/posts:w-32" />
        )}
        {/* One action in sight, the one the row calls for; the rest in ⋯. */}
        <div className="flex w-48 shrink-0 items-center justify-end gap-1.5 @max-4xl/posts:w-auto">
          {can.scheduleAgain && <ScheduleAgainButton post={p} onScheduled={(at) => showTime(p.id, at)} />}
          {can.retry && (
            <Button variant="outline" size="sm" onClick={() => retryFailed(p)}>
              <RotateCwIcon data-icon="inline-start" />
              Retry
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for ${name}`}
                className="opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-max max-w-80">
              {/* The same actions as the post sheet (postActions, L6). */}
              {/* Edit and Duplicate open the composer modal over Posts, as New post does (designer 2026-12-10). */}
              {can.edit && (
                <DropdownMenuItem onSelect={() => setComposing(`edit=${p.id}`)}>
                  <PencilIcon />
                  Edit
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setComposing(`duplicate=${p.id}`)}>
                <CopyIcon />
                Duplicate
              </DropdownMenuItem>
              {can.publishNow && (
                <DropdownMenuItem onSelect={() => setPublishing(p.id)}>
                  <SendIcon />
                  Publish now
                </DropdownMenuItem>
              )}
              {can.cancel && (
                <DropdownMenuItem onSelect={() => cancelPost(p)}>
                  <BanIcon />
                  Cancel post
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(p)}>
                <Trash2Icon />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </li>
    );
  };

  // Network, page, collection or type on (status and dates alone keep their own empty message).
  const filtered = chips.some((c) => c.key !== "status" && c.key !== "when");
  const EMPTY: Record<PostFilter | "all", { title: string; text: string }> = {
    all: { title: "No posts yet", text: "Write a post and pick when it goes." },
    drafts: { title: "No drafts", text: "Posts you save as drafts show here." },
    scheduled: { title: "Nothing scheduled", text: "Write a post and pick when it goes." },
    published: { title: "Nothing published yet", text: "Posts show here with their numbers once they go out." },
    failed: { title: "Nothing failed", text: "A page that couldn't publish shows here with a Retry." },
  };
  // List under Status › Drafts (designer 2026-12-09): every draft the other filters let through, no date window,
  // searched by name or words, last edited first, 20 a page. A draft just made leads so its row lights up.
  const anyDrafts = posts.some((p) => phaseOf(p) === "draft");
  const draftBase = draftsList ? listed : [];
  const draftQ = draftsList ? query.trim().toLocaleLowerCase() : "";
  const draftList = draftBase
    .filter((p) => !draftQ || `${draftName(p)}\n${postName(p)}\n${p.body}`.toLocaleLowerCase().includes(draftQ))
    .sort(byEdited);
  const lead = draftList.findIndex((p) => p.id === highlight);
  if (lead > 0) draftList.unshift(...draftList.splice(lead, 1));
  const draftPages = Math.max(1, Math.ceil(draftList.length / draftPageSize));
  const draftCurrent = Math.min(draftPage, draftPages - 1);
  const draftRows = draftList.slice(draftCurrent * draftPageSize, (draftCurrent + 1) * draftPageSize);
  const toDraftPage = (i: number) => {
    setDraftPage(i);
    draftScroll.current?.scrollTo({ top: 0 });
  };
  // List: every post with a time, drafts with a planned time included (they keep their day and a Draft tag, so a
  // draft that is due isn't forgotten; designer 2026-12-09).
  // A post whose pages go at different times shows at each time, with the pages going then (`timeParts`).
  const timeline = listed.filter((p) => whenOf(p)).flatMap(timeParts);
  const allGroups = groupByDay(timeline.filter(inWindow), filter, highlight).map((g) => ({ ...g, total: g.posts.length }));
  // Posts there are, just not in these dates: say so (not "No posts yet"), and offer the other 30 days.
  const outOfWindow = allGroups.length === 0 && timeline.length > 0;
  // No pager on List (designer 2026-12-09): the first LIST_PAGE posts, then more as the user scrolls to the end, with
  // a loader between. A day's count stays its full count. A new filter or range starts from the top again; the post
  // just made or opened is always within reach.
  const flat = allGroups.flatMap((g) => g.posts);
  const mustShow = Math.max(flat.findIndex((p) => p.id === highlight), flat.findIndex((p) => p.id === viewing)) + 1;
  const limit = Math.max(loaded.key === listKey ? loaded.n : LIST_PAGE, mustShow);
  // Where each day starts in the flat list, so a day is cut where the limit falls.
  const starts = allGroups.map((_, i) => allGroups.slice(0, i).reduce((n, g) => n + g.posts.length, 0));
  const groups = allGroups.flatMap((g, i) => (starts[i] >= limit ? [] : [{ ...g, posts: g.posts.slice(0, limit - starts[i]) }]));
  const more = flat.length > limit;
  const otherWindow = winKey === "next30" ? { label: "Show last 30 days", range: "last30" } : { label: "Show next 30 days", range: null };
  const windowText = winKey === "custom" ? winLabel : `the ${winLabel.toLowerCase()}`;
  // "Change dates" at the foot of List: back up to Filter, open on its When section.
  const openFilter = () => {
    document.getElementById("soc-toolbar")?.scrollIntoView({ block: "center" });
    setFilterOpen(true);
  };

  // One search box for Status › Drafts and the Collections tab.
  const searchBox = (label: string) => (
    <InputGroup className="w-64">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          toDraftPage(0);
        }}
      />
    </InputGroup>
  );

  return (
    <>
      {header}

      {/* @container/posts: with the agent docked beside it the list is narrower, so the fixed columns step down and the
          post's name keeps its room. */}
      {/* Tabs say what you look at, the toggle how (designer 2026-12-08): Posts and Collections are different things;
          List and Calendar are two views of the same posts, so they sit as a small toggle by Filter. Drafts are a
          Status in Filter (designer 2026-12-09, no tab of their own). The toolbar on the right holds only what works on
          the open tab. */}
      <Tabs
        value={view === "collections" ? "collections" : "posts"}
        onValueChange={(v) => setView(v === "collections" ? "collections" : "list")}
        className="@container/posts flex flex-col gap-4"
      >
        <div id="soc-toolbar" className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Posts">
            {/* Icons say the purpose (designer 2026-12-09): Posts go out (send), Collections group posts (folder, as on
                each post's row). */}
            <TabsTrigger value="posts">
              <SendIcon />
              Posts
            </TabsTrigger>
            {/* Collections (designer 2026-12-08): each collection with its posts, as Campaigns lists campaigns. */}
            <TabsTrigger value="collections">
              <FolderIcon />
              Collections
            </TabsTrigger>
          </TabsList>
          {view === "collections" ? (
            collections.length > 0 ? (
              <div className="flex items-center gap-2">
                {searchBox("Search collections")}
                {/* Sort sits inside Filter (designer 2026-12-09: too many buttons); it isn't counted as a filter. */}
                <FilterPopover size="default" count={colChips.length} onClearAll={clearCollections}>
                  <FilterCheckList
                    label="Has"
                    options={COLLECTION_HAS.map((o) => ({ ...o, count: hasCount(o.value) }))}
                    value={colHas}
                    onChange={(v) => setParams({ has: COLLECTION_HAS.filter((o) => v.includes(o.value)).map((o) => o.value).join() })}
                    inline={false}
                  />
                  <FilterMultiSelect
                    label="Network"
                    placeholder="Any network"
                    options={connectedNets.map(brand)}
                    value={colNets.map(brand)}
                    onChange={(v) => setParams({ cnet: connectedNets.filter((n) => v.includes(brand(n))).join() })}
                  />
                  <FilterSelect
                    label="Sort by"
                    allLabel={COLLECTION_SORTS.find((o) => o.value === "next")!.label}
                    value={colSort === "next" ? undefined : colSort}
                    options={COLLECTION_SORTS.filter((o) => o.value !== "next")}
                    onChange={(v) => setParams({ sort: v ?? null })}
                  />
                </FilterPopover>
              </div>
            ) : null
          ) : (
            <div className="flex items-center gap-1">
              {/* Status › Drafts on List only: search the drafts, left of the toggle. */}
              {draftsList && anyDrafts && <div className="mr-1">{searchBox("Search drafts")}</div>}
              {/* One switch for how to see the posts (designer 2026-12-10): List, Month, Week side by side; the calendar
                  card keeps only ‹ › and the title. */}
              <Tabs value={view === "schedule" ? calMode : "list"} onValueChange={(v) => showAs(v as "list" | CalendarMode)} className="mr-1">
                <TabsList variant="default" aria-label="View">
                  <TabsTrigger value="list">List</TabsTrigger>
                  <TabsTrigger value="month">Month</TabsTrigger>
                  <TabsTrigger value="week">Week</TabsTrigger>
                </TabsList>
              </Tabs>
              <FilterPopover size="default" iconOnly count={chips.length} onClearAll={clearAll} open={filterOpen} onOpenChange={setFilterOpen}>
                {/* When first (designer 2026-12-09, was its own picker in the toolbar): List only, Calendar has its own
                    month or week. Not under Status › Drafts: drafts have no window. */}
                {view === "list" && !draftsList && (
                  <FilterField label="When">
                    {(id) => (
                      <PeriodPicker
                        id={id}
                        presets={WINDOW_PRESETS}
                        value={winKey === "custom" ? "range" : winKey}
                        from={winKey === "custom" ? win.from : null}
                        to={winKey === "custom" ? win.to : null}
                        label={winLabel}
                        today={addDays(TODAY_KEY, 365)}
                        // Up to 30 days: after the first day, days further than 30 away can't be picked (designer 2026-12-08).
                        maxDays={MAX_WINDOW_DAYS}
                        openOn={TODAY_KEY}
                        className="h-8 w-full"
                        onPreset={(v) => setParams({ range: v === "next30" ? null : v, from: null, to: null })}
                        onRange={(f, t) => setParams({ range: "custom", from: f, to: t })}
                      />
                    )}
                  </FilterField>
                )}
                {/* Status, one at a time, with counts (PATTERNS.md §9.1 "Trạng thái: tab hay Filter"). */}
                <FilterSelect
                  label="Status"
                  allLabel="All"
                  allCount={posts.filter((p) => passes(p, "status", null)).length}
                  value={filter ?? undefined}
                  options={POST_FILTERS.map((f) => ({ value: f.value, label: f.label, count: counts[f.value] }))}
                  onChange={(v) => setFilter((v as PostFilter | undefined) ?? null)}
                />
                <FilterMultiSelect
                  label="Network"
                  placeholder="Any network"
                  options={connectedNets.map(brand)}
                  value={nets.map(brand)}
                  onChange={(v) => setParams({ net: connectedNets.filter((n) => v.includes(brand(n))).join() })}
                />
                <FilterMultiSelect
                  label="Page"
                  placeholder="Any page"
                  options={postable.map((a) => pageLabel(a.id))}
                  value={accs.map(pageLabel)}
                  onChange={(v) => setParams({ acc: postable.filter((a) => v.includes(pageLabel(a.id))).map((a) => a.id).join() })}
                />
                <FilterSelect
                  label="Collection"
                  allLabel="Any collection"
                  value={collection === null ? undefined : String(collection)}
                  options={collections.map((c) => ({ value: String(c.id), label: c.name, count: countBy("collection", (p) => p.collectionId === c.id) }))}
                  onChange={(v) => setParams({ collection: v ?? null })}
                />
                <FilterSelect
                  label="Type"
                  allLabel="Any type"
                  value={mediaType ?? undefined}
                  options={MEDIA_TYPES.map((t) => ({ value: t.value, label: t.label, count: countBy("type", (p) => mediaTypeOf(p.media) === t.value) }))}
                  onChange={(v) => setParams({ type: v ?? null })}
                />
              </FilterPopover>
            </div>
          )}
        </div>
        {(view === "list" || view === "schedule") && <FilterChips chips={chips} onClearAll={clearAll} />}
        {view === "collections" && <FilterChips chips={colChips} onClearAll={clearCollections} />}

        <TabsContent value="posts" className="mt-0 flex flex-col gap-4">
          {view === "schedule" ? (
            <ScheduleView
              posts={listed}
              accounts={accounts}
              mode={calMode}
              anchor={anchor}
              onNavigate={(mode, day) => setParams({ cal: mode === "month" ? null : mode, day: day === TODAY_KEY ? null : day })}
              onOpenPost={openPost}
              onNewPost={(day, time) => newPost({ date: day, time })}
            />
          ) : draftsList && !anyDrafts ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FilePenLineIcon />
                </EmptyMedia>
                <EmptyTitle>{EMPTY.drafts.title}</EmptyTitle>
                <EmptyDescription>{EMPTY.drafts.text}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" size="sm" onClick={() => newPost()}>
                  <PlusIcon data-icon="inline-start" />
                  New post
                </Button>
              </EmptyContent>
            </Empty>
          ) : draftsList && draftBase.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FilePenLineIcon />
                </EmptyMedia>
                <EmptyTitle>No posts match these filters</EmptyTitle>
                <EmptyDescription>Try other filters.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" size="sm" onClick={clearAll}>
                  Clear filters
                </Button>
              </EmptyContent>
            </Empty>
          ) : draftsList && draftList.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchIcon />
                </EmptyMedia>
                <EmptyTitle>No drafts match</EmptyTitle>
                <EmptyDescription>Try other words.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    toDraftPage(0);
                  }}
                >
                  Clear search
                </Button>
              </EmptyContent>
            </Empty>
          ) : draftsList ? (
            <div className="overflow-hidden rounded-card border bg-card">
              <ul ref={draftScroll} aria-label="Drafts" className={cn(SCROLL_TABLE, "overflow-y-auto overscroll-contain")}>
                {draftRows.map((p) => row(p, { inDrafts: true }))}
              </ul>
              {/* Paged like the other tables (PATTERNS.md §9.1): only when longer than one page. */}
              {draftList.length > DRAFT_PAGE_SIZES[0] && (
                <footer className="flex min-h-12 flex-wrap items-center justify-between gap-3 border-t px-4 py-2 text-sm">
                  <span className="text-muted-foreground tabular-nums" aria-live="polite">
                    {draftCurrent * draftPageSize + 1}–{draftCurrent * draftPageSize + draftRows.length} of {draftList.length} drafts
                  </span>
                  <TablePager
                    id="drafts-page-size"
                    label="Draft pages"
                    pageIndex={draftCurrent}
                    pageCount={draftPages}
                    pageSize={draftPageSize}
                    sizes={DRAFT_PAGE_SIZES}
                    onPage={toDraftPage}
                    onSize={(size) => {
                      setDraftPageSize(size);
                      toDraftPage(0);
                    }}
                  />
                </footer>
              )}
            </div>
          ) : outOfWindow ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CalendarDaysIcon />
                </EmptyMedia>
                <EmptyTitle>No posts in these dates</EmptyTitle>
                <EmptyDescription>Try other dates.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" size="sm" onClick={() => setParams({ range: otherWindow.range, from: null, to: null })}>
                  {otherWindow.label}
                </Button>
              </EmptyContent>
            </Empty>
          ) : groups.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">{filter === "published" ? <FileTextIcon /> : <CalendarClockIcon />}</EmptyMedia>
                <EmptyTitle>{filtered ? "No posts match these filters" : EMPTY[filter ?? "all"].title}</EmptyTitle>
                <EmptyDescription>{filtered ? "Try other filters." : EMPTY[filter ?? "all"].text}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                {filtered ? (
                  <Button variant="outline" size="sm" onClick={clearAll}>
                    Clear filters
                  </Button>
                ) : filter ? (
                  <Button variant="outline" size="sm" onClick={() => setFilter(null)}>
                    Show all posts
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => newPost()}>
                    <PlusIcon data-icon="inline-start" />
                    New post
                  </Button>
                )}
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <div data-enter-list className="overflow-hidden rounded-card border bg-card">
                {groups.map((g) => (
                  <section key={g.key} aria-labelledby={`soc-day-${g.key}`} className="border-t first:border-t-0">
                    <h2 id={`soc-day-${g.key}`} className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2 text-sm font-semibold">
                      {g.label}
                      <span className="font-normal text-muted-foreground tabular-nums">{g.total}</span>
                    </h2>
                    <ul aria-label={g.label}>{g.posts.map((p) => row(p))}</ul>
                  </section>
                ))}
                {/* Keyed by the limit: a fresh watch for each page, so a loader still in view loads the next one. */}
                {more && <LoadMore key={limit} onMore={() => setLoaded({ key: listKey, n: limit + LIST_PAGE })} />}
              </div>
              {/* List is limited to a date window (designer 2026-12-09): one quiet line at its foot says so. */}
              {!more && (
                <p className="-mt-1 flex items-center justify-center gap-1 text-sm text-muted-foreground">
                  Showing {windowText}.
                  <Button variant="ghost" size="xs" className="text-foreground" onClick={openFilter}>
                    Change dates
                  </Button>
                </p>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="collections" className="mt-0">
          <CollectionsView
            collections={collections}
            query={colQuery}
            onClearQuery={clearCollections}
            posts={posts}
            highlight={highlight}
            focus={madeCollection ?? linkedCollection}
            renderRow={(p) => row(p, { dated: true })}
            onNewPost={(id) => newPost({ collection: id })}
            naming={naming}
            onNamingChange={setNaming}
            onCreated={(id) => {
              // A new collection has no posts yet: search and Filter go so its card is there to see.
              clearCollections();
              setMadeCollection(id);
            }}
          />
        </TabsContent>
      </Tabs>

      {composing !== null && (
        <ComposeDialog
          query={composing}
          onClose={() => setComposing(null)}
          onDone={composed}
          focusAfter={() => (composedFrom.current === null ? null : rowOf(composedFrom.current)) ?? activeTab()}
        />
      )}

      <PostViewSheet
        post={posts.find((p) => p.id === viewing) ?? null}
        accounts={accounts}
        collections={collections}
        onClose={closePost}
        onDelete={setDeleting}
        onScheduled={showTime}
        canConnect={preview !== "member"}
        onCompose={(q) => {
          composedFrom.current = viewing;
          closePost();
          setComposing(q);
        }}
        // Closing hands focus back to the post's row (L3), not to the page body.
        focusAfter={(id) => rowOf(id) ?? activeTab()}
      />
      <PublishNowDialog post={posts.find((p) => p.id === publishing) ?? null} onClose={() => setPublishing(null)} />
      <DeletePostDialog
        post={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          if (deleting?.id === viewing) closePost();
        }}
      />
    </>
  );
}

