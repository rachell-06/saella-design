"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BanIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CircleAlertIcon,
  CopyIcon,
  EllipsisIcon,
  FileTextIcon,
  LayersIcon,
  ListIcon,
  PencilIcon,
  PlusIcon,
  RotateCwIcon,
  SendIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { useOpenAgentTask } from "@/app/(app)/agent/_components/open-task";
import { TASK_SUGGESTIONS } from "@/app/(app)/agent/_components/tasks";
import { PageHeader } from "@/components/layout/page-header";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FilterChips, FilterMultiSelect, FilterPopover, FilterSelect, type FilterChip } from "@/components/saella/filter-popover";
import { TablePager } from "@/components/saella/table-pager";
import { Hint } from "@/components/saella/hint";
import { StatusBadge } from "@/components/saella/status-badge";
import { SUPPORTED_NETWORKS, type SocialNetwork, type SocialPost } from "@/lib/mock/social";
import { socialActions, useSocial } from "@/lib/mock/social-store";
import { cn } from "@/lib/utils";
import { DeletePostDialog } from "./delete-post-dialog";
import {
  asDayKey,
  dayKey,
  dayLabel,
  inFilter,
  NOW_MS,
  phaseOf,
  POST_FILTERS,
  postStatus,
  timeOf,
  TODAY_KEY,
  whenOf,
  type PostFilter,
} from "./model";
import { PageMarks } from "./page-marks";
import { cancelPost, postActions, publishNow, retryFailed } from "./post-ops";
import { PostViewSheet } from "./post-view-sheet";
import { ReconnectAlert } from "./reconnect-alert";
import { ScheduleView, type CalendarMode } from "./schedule-view";
import { brand, postName } from "./rules";
import { ScheduleAgainButton } from "./schedule-again";
import { MediaTile, type MediaType, mediaTypeOf, MovingMark, NetworkNumbers } from "./shared";

/** The Type filter's options (designer 2026-12-08). */
const MEDIA_TYPES: { value: MediaType; label: string }[] = [
  { value: "video", label: "Video" },
  { value: "image", label: "Image" },
  { value: "mixed", label: "Image + video" },
  { value: "text", label: "Text" },
];
/** 10 posts a page by default (designer 2026-12-08: the list read too long), more on request. */
const PAGE_SIZES = [10, 20, 50];

type View = "list" | "schedule";
/** Old links said ?tab= (before List / Schedule, 2026-12-07): each still lands on its Status filter. */
const TAB_ALIAS: Record<string, PostFilter> = { upcoming: "scheduled", drafts: "drafts", published: "published" };

// Same exclusions as DataTable's onRowClick: controls in the row keep their own click.
const ROW_CLICK_IGNORE = "button, a, input, label, textarea, [role=checkbox], [role=menuitem], [data-no-row-click]";

type Group = { key: string; label: string; posts: SocialPost[] };

/** Posts grouped by day in workspace time (Buffer's list, Competitor.md B5). One list (designer 2026-12-07): today and
 *  the days ahead first, soonest first; then drafts without a time ("No time"); then earlier days, newest first. The
 *  Published filter reads newest first throughout. */
function groupByDay(list: SocialPost[], filter: PostFilter | null, highlight: number | null): Group[] {
  const timed = list.filter((p) => whenOf(p));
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
  const loose = list.filter((p) => !whenOf(p));
  const noTime: Group[] = loose.length ? [{ key: "none", label: "No time", posts: loose }] : [];
  if (filter === "published") return [...keys.reverse().map((k) => day(k, true)), ...noTime];
  const ahead = keys.filter((k) => k >= TODAY_KEY).map((k) => day(k, false));
  const earlier = keys
    .filter((k) => k < TODAY_KEY)
    .reverse()
    .map((k) => day(k, true));
  return [...ahead, ...noTime, ...earlier];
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
  const openAgentTask = useOpenAgentTask();
  const { posts, accounts, collections } = useSocial();
  const preview = params.get("state");

  const view: View = params.get("view") === "schedule" ? "schedule" : "list";
  const statusParam = params.get("status") ?? TAB_ALIAS[params.get("tab") ?? ""] ?? null;
  const filter = POST_FILTERS.some((f) => f.value === statusParam) ? (statusParam as PostFilter) : null;
  const calMode: CalendarMode = params.get("cal") === "week" ? "week" : "month";
  const anchor = asDayKey(params.get("day")) ?? TODAY_KEY;
  const nets = (params.get("net")?.split(",").filter(Boolean) ?? []) as SocialNetwork[];
  const accs = (params.get("acc")?.split(",") ?? []).map(Number).filter(Boolean);
  // A collection that doesn't exist (an old link, a deleted one) is no filter at all (L12): it never shows "—".
  const colParam = Number(params.get("collection")) || null;
  const collection = colParam !== null && collections.some((c) => c.id === colParam) ? colParam : null;
  const highlight = Number(params.get("highlight")) || null;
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
  const unknownCollection = colParam !== null && collection === null;
  useEffect(() => {
    if (!unknownCollection) return;
    toast("That collection doesn't exist any more", { id: "soc-col-missing", description: "Showing every post." });
    const q = new URLSearchParams(window.location.search);
    q.delete("collection");
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [unknownCollection, pathname, router]);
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
    .filter((p) => p.targets.some((t) => t.status === "publishing" || (t.status === "queued" && !t.issue && p.scheduledAt && Date.parse(p.scheduledAt) <= NOW_MS)))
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
  // The list's page, kept per filter set: a new filter set reads as page 1.
  const listKey = [statusParam, nets.join(), accs.join(), collection, mediaType].join("|");
  const [page, setPage] = useState({ key: listKey, index: 0, size: PAGE_SIZES[0] });

  const matches = (p: SocialPost) =>
    (!nets.length || p.targets.some((t) => nets.includes(t.network))) &&
    (!accs.length || p.targets.some((t) => accs.includes(t.accountId))) &&
    (collection === null || p.collectionId === collection) &&
    (mediaType === null || mediaTypeOf(p.media) === mediaType);
  const shown = posts.filter(matches);
  const counts = Object.fromEntries(POST_FILTERS.map((f) => [f.value, shown.filter((p) => inFilter(p, f.value)).length])) as Record<PostFilter, number>;
  // List and Schedule both show the posts left after every filter, status included.
  const listed = filter ? shown.filter((p) => inFilter(p, filter)) : shown;
  const looseDrafts = listed.filter((p) => phaseOf(p) === "draft" && !whenOf(p)).length;
  const setView = (v: View) => setParams({ view: v === "list" ? null : v, cal: null, day: null }, true);
  const setFilter = (f: PostFilter | null) => setParams({ status: f, tab: null });

  const connectedNets = SUPPORTED_NETWORKS.filter((n) => accounts.some((a) => a.network === n));
  const postable = accounts.filter((a) => a.status !== "disabled");

  const chips: FilterChip[] = [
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
  const clearAll = () => setParams({ status: null, tab: null, net: null, acc: null, collection: null, type: null });
  const pageLabel = (id: number) => {
    const a = accounts.find((x) => x.id === id)!;
    return `${a.name} (${brand(a.network)})`;
  };

  const newPostHref = collection ? `/social/new?collection=${collection}` : "/social/new";
  const header = (
    <PageHeader
      title="Posts"
      description="Plan, publish and measure your social posts."
      actions={
        <>
          <Button variant="ai" size="sm" onClick={() => openAgentTask(TASK_SUGGESTIONS.find((t) => t.kind === "social")!.fill)}>
            <SparklesIcon data-icon="inline-start" />
            New post with agent
          </Button>
          <Button size="sm" asChild>
            <Link href={newPostHref}>
              <PlusIcon data-icon="inline-start" />
              New post
            </Link>
          </Button>
        </>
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

  const row = (p: SocialPost) => {
    const at = whenOf(p);
    const status = postStatus(p);
    // A Status filter that already says the status doesn't repeat it on every row (PATTERNS.md §9.1): under Failed
    // none shows (the note on the second line says why).
    const filterLabel = filter ? { scheduled: "Scheduled", drafts: "Draft", published: "Published", failed: "Failed" }[filter] : null;
    const can = postActions(p);
    const col = collections.find((c) => c.id === p.collectionId)?.name;
    // A TikTok draft gets no numbers (BR-RULE-SOC-27): its note says "In TikTok drafts" instead.
    // A page the network later removed keeps its numbers (EC-SOC-12).
    const live = p.targets.filter((x) => (x.status === "published" || x.status === "removed") && !x.tiktokDraft);
    const liveNets = SUPPORTED_NETWORKS.filter((n) => live.some((x) => x.network === n));
    const name = postName(p) || "Untitled post";
    const type = mediaTypeOf(p.media);
    // Second line: the numbers once out (after the Failed note, "Published 2/3"), else who and which collection, or
    // why it failed.
    // One thing on the second line (designer 2026-12-08: rows said too much): what needs a look (the note: a Failed
    // post's reason, BR-RULE-SOC-28), else a published post's numbers, else its collection. Who wrote it is in the sheet.
    const sub = status.note ? (
      <span className="truncate">{status.note}</span>
    ) : phaseOf(p) === "published" && liveNets.length ? (
      <span className="flex min-w-0 items-center gap-x-4 overflow-hidden">
        {liveNets.map((n) => (
          <NetworkNumbers key={n} network={n} targets={live.filter((x) => x.network === n)} type={type} className="shrink-0" />
        ))}
      </span>
    ) : (
      col && <span className="truncate">{col}</span>
    );
    return (
      <li
        key={p.id}
        id={`soc-post-${p.id}`}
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
        <span className="w-16 shrink-0 text-sm text-muted-foreground tabular-nums">{at ? timeOf(at) : ""}</span>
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
          <span className="flex max-w-full min-w-0 text-sm text-muted-foreground">{sub}</span>
        </div>
        {/* The post's own status, one column wide on every row so the tags line up (PATTERNS.md §9.1). */}
        <span className="flex w-40 shrink-0 items-center gap-1.5">
          {status.label !== filterLabel && <StatusBadge status={status.status} label={status.label} />}
          {status.moving && <MovingMark published={status.label === "Published"} />}
        </span>
        <PageMarks targets={p.targets} accounts={accounts} className="w-44 shrink-0 flex-nowrap" />
        {/* One action in sight, the one the row calls for; the rest in ⋯. */}
        <div className="flex w-48 shrink-0 items-center justify-end gap-1.5">
          {can.scheduleAgain && <ScheduleAgainButton post={p} />}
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
              {can.edit && (
                <DropdownMenuItem asChild>
                  <Link href={`/social/new?edit=${p.id}`}>
                    <PencilIcon />
                    Edit
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href={`/social/new?duplicate=${p.id}`}>
                  <CopyIcon />
                  Duplicate
                </Link>
              </DropdownMenuItem>
              {can.publishNow && (
                <DropdownMenuItem onSelect={() => publishNow(p)}>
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

  // Network, page or collection on (status alone keeps its own empty message).
  const filtered = chips.length > (filter ? 1 : 0);
  const EMPTY: Record<PostFilter | "all", { title: string; text: string }> = {
    all: { title: "No posts yet", text: "Write a post and it goes in the next free slot." },
    scheduled: { title: "Nothing scheduled", text: "Write a post and it goes in the next free slot." },
    drafts: { title: "No drafts", text: "A post you leave half-written is kept here." },
    published: { title: "Nothing published yet", text: "Posts show here with their numbers once they go out." },
    failed: { title: "Nothing failed", text: "A page that couldn't publish shows here with a Retry." },
  };
  const allGroups = groupByDay(listed, filter, highlight);
  // Paging (designer 2026-12-08): the day groups are cut into pages of posts, a day's header repeats on the next page;
  // the pager shows only past one page. Any filter change starts again at page 1.
  const total = allGroups.reduce((n, g) => n + g.posts.length, 0);
  const pageCount = Math.max(1, Math.ceil(total / page.size));
  const pageIndex = page.key === listKey ? Math.min(page.index, pageCount - 1) : 0;
  const from = pageIndex * page.size;
  /** Where each day starts in the whole list. */
  const starts = allGroups.map((_, i) => allGroups.slice(0, i).reduce((n, g) => n + g.posts.length, 0));
  const groups = allGroups
    .map((g, i) => ({
      ...g,
      total: g.posts.length,
      posts: g.posts.slice(Math.max(0, from - starts[i]), Math.max(0, from + page.size - starts[i])),
    }))
    .filter((g) => g.posts.length > 0);

  return (
    <>
      {header}

      <ReconnectAlert accounts={accounts} canConnect={preview !== "member"} />

      <Tabs value={view} onValueChange={(v) => setView(v as View)} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Posts">
            <TabsTrigger value="list">
              <ListIcon />
              List
            </TabsTrigger>
            <TabsTrigger value="schedule">
              <CalendarDaysIcon />
              Schedule
            </TabsTrigger>
          </TabsList>
          {/* A "look at these" shortcut as a quiet ghost button left of Filter, opening its list (designer 2026-12-08):
              drafts without a time, only on Schedule (they fit no day there; List shows them under "No time"). */}
          <div className="flex items-center gap-1">
            {view === "schedule" && looseDrafts > 0 && (
              <Button variant="ghost" onClick={() => setParams({ view: null, cal: null, day: null, status: "drafts", tab: null }, true)}>
                <FileTextIcon data-icon="inline-start" className="text-muted-foreground" />
                {looseDrafts} {looseDrafts === 1 ? "draft" : "drafts"} without a time
              </Button>
            )}
            <FilterPopover size="default" count={chips.length} onClearAll={clearAll}>
              {/* Status first, one at a time, with counts (PATTERNS.md §9.1 "Trạng thái: tab hay Filter"). */}
              <FilterSelect
                label="Status"
                allLabel="All"
                allCount={shown.length}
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
                options={collections.map((c) => ({ value: String(c.id), label: c.name, count: posts.filter((p) => p.collectionId === c.id).length }))}
                onChange={(v) => setParams({ collection: v ?? null })}
              />
              <FilterSelect
                label="Type"
                allLabel="Any type"
                value={mediaType ?? undefined}
                options={MEDIA_TYPES.map((t) => ({ value: t.value, label: t.label, count: posts.filter((p) => mediaTypeOf(p.media) === t.value).length }))}
                onChange={(v) => setParams({ type: v ?? null })}
              />
            </FilterPopover>
          </div>
        </div>
        <FilterChips chips={chips} onClearAll={clearAll} />

        <TabsContent value="list" className="mt-0 flex flex-col gap-4">
          {groups.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {filter === "drafts" || filter === "published" ? <FileTextIcon /> : <CalendarClockIcon />}
                </EmptyMedia>
                <EmptyTitle>{filtered ? "No posts match these filters" : EMPTY[filter ?? "all"].title}</EmptyTitle>
                <EmptyDescription>{filtered ? "Try other filters." :EMPTY[filter ?? "all"].text}</EmptyDescription>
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
                  <Button variant="outline" size="sm" asChild>
                    <Link href={newPostHref}>
                      <PlusIcon data-icon="inline-start" />
                      New post
                    </Link>
                  </Button>
                )}
              </EmptyContent>
            </Empty>
          ) : (
            <div data-enter-list className="overflow-hidden rounded-card border bg-card">
              {groups.map((g) => (
                <section key={g.key} aria-labelledby={`soc-day-${g.key}`} className="border-t first:border-t-0">
                  <h2 id={`soc-day-${g.key}`} className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2 text-sm font-semibold">
                    {g.label}
                    <span className="font-normal text-muted-foreground tabular-nums">{g.total}</span>
                  </h2>
                  <ul aria-label={g.label}>{g.posts.map(row)}</ul>
                </section>
              ))}
            </div>
          )}
          {total > PAGE_SIZES[0] && (
            // The pager on the right, as Leads (designer 2026-12-08: no count beside it).
            <div className="flex justify-end">
              <TablePager
              id="social-posts"
              label="Post pages"
              pageIndex={pageIndex}
              pageCount={pageCount}
              pageSize={page.size}
              sizes={PAGE_SIZES}
              onPage={(index) => setPage({ key: listKey, index, size: page.size })}
              onSize={(size) => setPage({ key: listKey, index: 0, size })}
              />
            </div>
          )}
        </TabsContent>

        <TabsContent value="schedule" className="mt-0">
          <ScheduleView
            posts={listed}
            accounts={accounts}
            mode={calMode}
            anchor={anchor}
            onNavigate={(mode, day) => setParams({ cal: mode === "month" ? null : mode, day: day === TODAY_KEY ? null : day })}
            onOpenPost={openPost}
            onNewPost={(day, time) =>
              router.push(`/social/new?date=${day}${time ? `&time=${time}` : ""}${collection ? `&collection=${collection}` : ""}`)
            }
          />
        </TabsContent>
      </Tabs>

      <PostViewSheet
        post={posts.find((p) => p.id === viewing) ?? null}
        accounts={accounts}
        collections={collections}
        onClose={closePost}
        onDelete={setDeleting}
        // Closing hands focus back to the post's row (L3), not to the page body.
        focusAfter={(id) => document.querySelector<HTMLElement>(`#soc-post-${id} button, [data-cal-post="${id}"]`)}
      />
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

