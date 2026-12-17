"use client";

import { Fragment, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CircleCheckIcon, EyeOffIcon, InboxIcon, RotateCwIcon, SparklesIcon } from "lucide-react";
import { useAgentRun } from "@/app/(app)/agent/_components/agent-run-provider";
import { canHandOver, inboxDraft } from "@/app/(app)/agent/_components/tasks/inbox-data";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FilterChips, FilterPopover, FilterSelect, type FilterChip } from "@/components/saella/filter-popover";
import { Hint } from "@/components/saella/hint";
import { ListRow } from "@/components/saella/list-row";
import { CURRENT_USER } from "@/lib/mock/constants";
import { INBOX_NETWORKS, needsReply, SUPPORTED_NETWORKS, threadKey, waitingCounts, type InboxItem, type SocialAccount, type SocialNetwork } from "@/lib/mock/social";
import { useSocial } from "@/lib/mock/social-store";
import { SCROLL_PANE, SCROLL_TWO_PANE } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { personName } from "../../_components/model";
import { NetworkIcon } from "../../_components/network-icon";
import { brand } from "../../_components/rules";
import { AccountAvatar, MediaTile } from "../../_components/shared";
import { activityOf, CommentThread, targetOf, threadTitle, type Thread } from "./comment-thread";
import { MessageView } from "./message-view";

/** The open conversation's row, neutral (designer 2026-12-08: too much orange): a grey fill and no brand bar; the
 *  focus ring only for the keyboard, in ink. The orange stays on the one thing to act on, the unanswered dot. */
const SELECTED_ROW =
  "items-start gap-3 px-4 py-3.5 aria-[current=true]:bg-muted aria-[current=true]:before:opacity-0 focus-visible:ring-foreground/30";

type Box = "comments" | "messages";
type Show = "open" | "mine";

/** One row per post and page (PRD-12 AC-SOC-I-08); a comment on a post Saella doesn't know is a thread of its own. */
function threadsOf(comments: InboxItem[]): Thread[] {
  const map = new Map<string, Thread>();
  for (const c of comments) {
    const key = threadKey(c);
    const t = map.get(key) ?? {
      key,
      network: c.network,
      accountId: c.accountId,
      postId: c.postId,
      outside: !!c.outside,
      notLoaded: !!c.notLoaded,
      mention: !!c.mention,
      items: [],
    };
    t.items.push(c);
    map.set(key, t);
  }
  return [...map.values()];
}
const threadOpen = (t: Thread) => t.items.some(needsReply);
const threadAt = (t: Thread) => Math.max(...t.items.map(activityOf));
/** Waiting for a reply first, newest activity first within each. */
const byThread = (a: Thread, b: Thread) => Number(threadOpen(b)) - Number(threadOpen(a)) || threadAt(b) - threadAt(a);
const byMessage = (a: InboxItem, b: InboxItem) => Number(needsReply(b)) - Number(needsReply(a)) || Date.parse(b.at) - Date.parse(a.at);

/**
 * Where direct messages come in (AC-SOC-I-12): each Page's Messenger, then the Instagram linked to it, then Instagram
 * accounts connected on their own.
 */
function mailboxesOf(accounts: readonly SocialAccount[]) {
  // `group`: the Page a mailbox hangs under in the picker (its own name for an Instagram connected on its own).
  const out: { id: number; label: string; network: SocialNetwork; kind: string; group: string }[] = [];
  const linked = new Set<number>();
  for (const p of accounts.filter((a) => a.network === "facebook")) {
    out.push({ id: p.id, label: p.name, network: "facebook", kind: p.kind, group: p.name });
    const ig = accounts.find((a) => a.id === p.linkedIg);
    if (ig) {
      linked.add(ig.id);
      out.push({ id: ig.id, label: ig.name, network: "instagram", kind: ig.kind, group: p.name });
    }
  }
  for (const ig of accounts.filter((a) => a.network === "instagram" && !linked.has(a.id)))
    out.push({ id: ig.id, label: ig.name, network: "instagram", kind: ig.kind, group: ig.name });
  return out;
}

/** One list row, three quiet lines as chat apps draw them (PATTERNS.md 9.24): title … time / the words … unanswered
 *  dot / where … marks. */
function Row({
  media,
  title,
  ago,
  text,
  open,
  muted,
  foot,
  marks,
}: {
  media: React.ReactNode;
  title: string;
  ago: string;
  text: string;
  open: boolean;
  muted?: boolean;
  foot?: React.ReactNode;
  marks?: React.ReactNode;
}) {
  return (
    <>
      {media}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className={cn("min-w-0 flex-1 truncate text-sm", open && "font-semibold", muted && "text-muted-foreground")}>{title}</span>
          {/* A narrow list gives the whole line to the name: the time moves down, first on the grey line. */}
          <span className={cn("shrink-0 text-xs text-muted-foreground", foot && "@max-4xl:hidden")}>{ago}</span>
        </span>
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn("min-w-0 flex-1 truncate text-sm", open ? "text-foreground" : "text-muted-foreground")}>{text}</span>
          {open && (
            <span className="size-2 shrink-0 rounded-full bg-primary">
              <span className="sr-only">Waiting for a reply</span>
            </span>
          )}
        </span>
        {(foot || marks) && (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">
              {foot && <span className="hidden @max-4xl:inline">{ago} · </span>}
              {foot}
            </span>
            {marks}
          </span>
        )}
      </span>
    </>
  );
}

/** Who holds it: a small face, the name on hover. */
function Holder({ who }: { who: string }) {
  const label = who === CURRENT_USER ? "Assigned to you" : `Assigned to ${personName(who)}`;
  return (
    <Hint label={label}>
      <span className="inline-flex">
        <AccountAvatar name={personName(who)} className="data-[size=sm]:size-5" />
        <span className="sr-only">{label}</span>
      </span>
    </Hint>
  );
}

// Social › Inbox (PRD-12 SOC-FLOW-002, Design PRD 2026-12-08): two tabs, Comments and Messages (AC-SOC-I-08/12).
// Comments lists one row per post with its newest comment; opening it shows the whole thread. Messages opens one
// mailbox at a time. Unanswered and Assigned to me sit in Filter. Nothing goes out until the user clicks Send
// (AC-SOC-I-07). The Inbox refreshes by itself; Refresh asks the networks now (AC-SOC-I-17). "Let Saella reply"
// (designer 2026-12-08) hands the open items of the tab and filters on screen to the agent in the dock: it drafts, the
// user checks and sends from the chat, and the replies land here.
export function InboxScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { inbox, accounts, posts } = useSocial();
  const agent = useAgentRun();
  // Facebook Pages with real-time updates off (AC-SOC-C-09) are told to admins in the bell, with Connect there
  // (designer 2026-12-10): no banner here, the people who reply can't fix it.

  const box: Box = params.get("box") === "messages" ? "messages" : "comments";
  const show = (["open", "mine"].includes(params.get("show") ?? "") ? params.get("show") : null) as Show | null;
  const net = (params.get("net") as SocialNetwork | null) ?? null;
  const page = Number(params.get("page")) || null;
  const type = (["comments", "mentions"].includes(params.get("type") ?? "") ? params.get("type") : null) as "comments" | "mentions" | null;
  const vis = (["visible", "hidden"].includes(params.get("vis") ?? "") ? params.get("vis") : null) as "visible" | "hidden" | null;
  const setParams = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") q.delete(k);
      else q.set(k, v);
    }
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      setRefreshing(false);
      toast.success("Up to date");
    }, 900);
  };

  const showOk = (m: InboxItem) => (show !== "open" || needsReply(m)) && (show !== "mine" || (m.assignee === CURRENT_USER && needsReply(m)));

  // ── Comments
  const comments = inbox.filter((m) => m.kind === "Comment");
  const allThreads = threadsOf(comments);
  const noApi = box === "comments" && net !== null && !INBOX_NETWORKS.includes(net);
  const matched = comments.filter(
    (m) =>
      (!net || m.network === net) &&
      (!page || m.accountId === page) &&
      (!type || (type === "mentions" ? !!m.mention : !m.mention)) &&
      (!vis || (vis === "hidden" ? !!m.hidden : !m.hidden)) &&
      showOk(m)
  );
  const matchedKeys = new Set(threadsOf(matched).map((t) => t.key));
  const threads = allThreads.filter((t) => matchedKeys.has(t.key)).sort(byThread);

  // ── Messages
  const mailboxes = mailboxesOf(accounts);
  const mbParam = Number(params.get("mb")) || null;
  const mailbox = mailboxes.find((x) => x.id === mbParam) ?? mailboxes[0] ?? null;
  const messages = inbox.filter((m) => m.kind === "Message" && m.accountId === mailbox?.id && showOk(m)).sort(byMessage);

  // A conversation answered in this view stays in the list (and open) until the view or a filter changes, so a reply
  // never makes it vanish (designer 2026-12-04); it sits apart under "Answered just now".
  const viewKey = params.toString().replace(/(^|&)(t|m)=[^&]*/g, "");
  const [kept, setKept] = useState<{ key: string; ids: string[] }>({ key: viewKey, ids: [] });
  const keptIds = kept.key === viewKey ? kept.ids : [];
  const keep = (id: string) => setKept({ key: viewKey, ids: [...keptIds, id] });

  const answeredThreads = allThreads.filter((t) => keptIds.includes(t.key) && !threads.includes(t)).sort(byThread);
  const shownThreads = [...threads, ...answeredThreads];
  const answeredMessages = inbox.filter((m) => keptIds.includes(m.id) && m.kind === "Message" && m.accountId === mailbox?.id && !messages.includes(m));
  const shownMessages = [...messages, ...answeredMessages];

  const [picked, setPicked] = useState<{ t: string | null; m: string | null }>({ t: null, m: null });
  const tParam = params.get("t");
  const mParam = params.get("m");
  const tSel = tParam ?? picked.t;
  const mSel = mParam ?? picked.m;
  // Only a link (?t= / ?m=) opens one the list doesn't show. A pick made here counts while it is in the list: another
  // mailbox or filter never keeps the old conversation open with its reply box.
  const thread = shownThreads.find((t) => t.key === tSel) ?? allThreads.find((t) => t.key === tParam) ?? shownThreads[0] ?? null;
  const message = shownMessages.find((m) => m.id === mSel) ?? inbox.find((m) => m.id === mParam && m.kind === "Message") ?? shownMessages[0] ?? null;
  const nextThread = shownThreads.find((t) => threadOpen(t) && t.key !== thread?.key);
  const nextMessage = shownMessages.find((m) => needsReply(m) && m.id !== message?.id);

  // The same counts as the sidebar badge (waitingCounts).
  const { comments: openThreads, messages: openMessages } = waitingCounts(inbox);
  const waitingIn = (mailboxId: number) => waitingCounts(inbox.filter((m) => m.accountId === mailboxId)).messages;

  const connected = SUPPORTED_NETWORKS.filter((n) => accounts.some((a) => a.network === n));
  const pages = accounts.filter((a) => INBOX_NETWORKS.includes(a.network) && (!net || a.network === net));
  const SHOW_LABEL: Record<Show, string> = { open: "Unanswered", mine: "Assigned to me" };
  const chips: FilterChip[] = [
    ...(show ? [{ key: "show", label: "Show", value: SHOW_LABEL[show], onRemove: () => setParams({ show: null }) }] : []),
    ...(box === "comments" && type
      ? [{ key: "type", label: "Type", value: type === "mentions" ? "Mentions" : "Comments", onRemove: () => setParams({ type: null }) }]
      : []),
    ...(box === "comments" && vis ? [{ key: "vis", label: "Status", value: vis === "hidden" ? "Hidden" : "Visible", onRemove: () => setParams({ vis: null }) }] : []),
    ...(box === "comments" && net ? [{ key: "net", label: "Network", value: brand(net), onRemove: () => setParams({ net: null, page: null }) }] : []),
    ...(box === "comments" && page
      ? [{ key: "page", label: "Page", value: accounts.find((a) => a.id === page)?.name ?? "—", onRemove: () => setParams({ page: null }) }]
      : []),
  ];
  const clearAll = () => setParams({ show: null, type: null, vis: null, net: null, page: null, t: null, m: null });
  const pageName = (id: number) => accounts.find((a) => a.id === id)?.name;

  // What "Let Saella reply" hands over: the open items of this tab and its filters (Messages: the mailbox on screen),
  // spam included so the agent can say it skipped it. Shown while one of them can still be answered from Saella.
  const handOver = box === "comments" ? (noApi ? [] : matched) : messages;
  const replyLabel = [
    "Reply to my unanswered",
    box === "comments" && net ? brand(net) : null,
    box === "messages" ? `${mailbox ? `${brand(mailbox.network)} ` : ""}messages` : type === "mentions" ? "mentions" : "comments",
    box === "messages" && mailbox ? `on ${mailbox.label}` : box === "comments" && page ? `on ${pageName(page) ?? "this page"}` : null,
    show === "mine" ? "assigned to me" : null,
  ]
    .filter(Boolean)
    .join(" ");

  const empty = (what: string) => (
    <Empty className="border-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">{show === "open" && chips.length === 1 ? <CircleCheckIcon /> : <InboxIcon />}</EmptyMedia>
        <EmptyTitle>{show === "open" && chips.length === 1 ? "All answered" : "Nothing here"}</EmptyTitle>
        <EmptyDescription>{chips.length ? `No ${what} match these filters.` : `New ${what} show up here.`}</EmptyDescription>
      </EmptyHeader>
      {chips.length > 0 && (
        <EmptyContent>
          <Button variant="outline" size="sm" onClick={clearAll}>
            Clear filters
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );

  return (
    <>
      <PageHeader
        title="Inbox"
        description="Every comment and message, in one place."
        actions={
          <>
            <Button variant="outline" size="sm" disabled={refreshing} aria-busy={refreshing || undefined} onClick={refresh}>
              {refreshing ? <Spinner data-icon="inline-start" /> : <RotateCwIcon data-icon="inline-start" />}
              Refresh
            </Button>
          </>
        }
      />

      {/* @container: with the agent docked beside it the list gives way first (designer 2026-12-16), so the conversation
          keeps its room. */}
      <div className="@container">
      <section aria-label="Inbox" className={cn("grid grid-cols-[clamp(15rem,34cqw,22rem)_minmax(0,1fr)] overflow-hidden rounded-card border bg-card", SCROLL_TWO_PANE)}>
        <div className="flex min-h-0 flex-col border-r">
          <div className="flex flex-col gap-2 border-b p-3 @max-4xl:p-2">
            <div className="flex items-center justify-between gap-2 @max-4xl:gap-1">
              <Tabs value={box} onValueChange={(v) => setParams({ box: v === "comments" ? null : v, t: null, m: null, type: null, vis: null, net: null, page: null })}>
                <TabsList aria-label="Inbox" className="@max-4xl:gap-0 @max-4xl:px-0">
                  <TabsTrigger value="comments" className="@max-4xl:gap-1 @max-4xl:px-1">
                    Comments
                    <span className="font-normal text-muted-foreground tabular-nums">{openThreads}</span>
                  </TabsTrigger>
                  <TabsTrigger value="messages" className="@max-4xl:gap-1 @max-4xl:px-1">
                    Messages
                    <span className="font-normal text-muted-foreground tabular-nums">{openMessages}</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <FilterPopover iconOnly count={chips.length} onClearAll={clearAll}>
                <FilterSelect
                  label="Show"
                  allLabel="All"
                  value={show ?? undefined}
                  options={[
                    { value: "open", label: "Unanswered" },
                    { value: "mine", label: "Assigned to me" },
                  ]}
                  onChange={(v) => setParams({ show: v ?? null, t: null, m: null })}
                />
                {box === "comments" && (
                  <>
                    <FilterSelect
                      label="Type"
                      allLabel="Comments and mentions"
                      value={type ?? undefined}
                      options={[
                        { value: "comments", label: "Comments" },
                        { value: "mentions", label: "Mentions" },
                      ]}
                      onChange={(v) => setParams({ type: v ?? null, t: null })}
                    />
                    <FilterSelect
                      label="Status"
                      allLabel="All"
                      value={vis ?? undefined}
                      options={[
                        { value: "visible", label: "Visible" },
                        { value: "hidden", label: "Hidden" },
                      ]}
                      onChange={(v) => setParams({ vis: v ?? null, t: null })}
                    />
                    <FilterSelect
                      label="Network"
                      allLabel="All networks"
                      value={net ?? undefined}
                      options={connected.map((n) => ({ value: n, label: brand(n) }))}
                      onChange={(v) => setParams({ net: v ?? null, page: null, t: null })}
                    />
                    <FilterSelect
                      label="Page"
                      allLabel="All pages"
                      value={page ? String(page) : undefined}
                      options={pages.map((a) => ({ value: String(a.id), label: net ? a.name : `${a.name} (${brand(a.network)})` }))}
                      onChange={(v) => setParams({ page: v ?? null, t: null })}
                    />
                  </>
                )}
              </FilterPopover>
            </div>
            {box === "messages" && mailbox && (
              // Clean (designer 2026-12-08): the page's name and its network mark, nothing else; no label, no footnote.
              <div className="flex items-center gap-2">
                <Select value={String(mailbox.id)} onValueChange={(v) => setParams({ mb: v, m: null })}>
                  <SelectTrigger aria-label="Mailbox" size="sm" className="min-w-0 flex-1">
                    {/* A Page and its Instagram often share a name: the closed box says the network too (QA 2026-12-08). */}
                    <SelectValue>
                      <NetworkIcon network={mailbox.network} size={16} />
                      <span className="truncate">
                        {mailbox.label} <span className="text-muted-foreground">· {brand(mailbox.network)}</span>
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  {/* A tree by Page (designer 2026-12-09, option B): the Page's name once as a heading, its Messenger and
                      linked Instagram under it; an Instagram connected on its own is its own branch. No collapse. */}
                  <SelectContent>
                    {[...new Set(mailboxes.map((x) => x.group))].map((g, i) => (
                      <Fragment key={g}>
                        {i > 0 && <SelectSeparator />}
                        <SelectGroup>
                          <SelectLabel className="truncate font-medium">{g}</SelectLabel>
                          {mailboxes
                            .filter((x) => x.group === g)
                            .map((x) => (
                              <SelectItem
                                key={x.id}
                                value={String(x.id)}
                                className="pl-4 *:[span]:last:flex-1"
                                aria-label={`${x.label} · ${brand(x.network)}${waitingIn(x.id) ? `, ${waitingIn(x.id)} waiting` : ""}`}
                              >
                                <NetworkIcon network={x.network} size={16} />
                                {brand(x.network)}
                                {/* Its own share of the tab's number (designer 2026-12-16). */}
                                {waitingIn(x.id) > 0 && <span className="ml-auto text-muted-foreground tabular-nums">{waitingIn(x.id)}</span>}
                              </SelectItem>
                            ))}
                        </SelectGroup>
                      </Fragment>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <FilterChips chips={chips} onClearAll={clearAll} />
          </div>
          {/* Where the eye is (designer 2026-12-09, was in the page header): one button that says Saella answers every
              one waiting, no count (designer 2026-12-10, was a tinted strip "12 comments waiting" + a button).
              Messages hand over the mailbox on screen only: its name is in the tooltip. */}
          {canHandOver(handOver) && (
            <div className="border-b p-2">
              <Hint label={box === "messages" && mailbox ? `Messages on ${mailbox.label}` : undefined}>
                <Button variant="ai" size="sm" className="w-full" onClick={() => agent.startTaskInDock(replyLabel, inboxDraft(handOver))}>
                  <SparklesIcon data-icon="inline-start" />
                  Let Saella reply to all
                </Button>
              </Hint>
            </div>
          )}

          {box === "comments" ? (
            noApi ? (
              <Empty className="border-0">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <NetworkIcon network={net!} size={24} />
                  </EmptyMedia>
                  <EmptyTitle>Not available on {brand(net!)}</EmptyTitle>
                  <EmptyDescription>Answer {brand(net!)} comments in the {brand(net!)} app.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : shownThreads.length === 0 ? (
              empty("comments")
            ) : (
              <ul aria-label="Posts with comments" className={cn("divide-y divide-border/50", SCROLL_PANE)}>
                {shownThreads.map((t, i) => {
                  const post = posts.find((p) => p.id === t.postId);
                  const newest = targetOf(t);
                  const hidden = t.items.some((c) => c.hidden);
                  const holder = t.items.find((c) => needsReply(c) && c.assignee)?.assignee;
                  const n = t.items.length;
                  return (
                    <li key={t.key}>
                      {i === threads.length && <p className="border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">Answered just now</p>}
                      <ListRow selected={thread?.key === t.key} onSelect={() => setParams({ t: t.key })} className={SELECTED_ROW}>
                        <Row
                          media={
                            <span className="relative shrink-0">
                              {post?.media[0] ? (
                                <MediaTile media={post.media[0]} className="size-8 rounded-md [&_svg]:size-3.5" />
                              ) : (
                                <AccountAvatar name={pageName(t.accountId) ?? newest.page} size="default" />
                              )}
                              <NetworkIcon network={t.network} size={14} className="absolute -right-1.5 -bottom-1 ring-2 ring-card" />
                            </span>
                          }
                          title={threadTitle(t, post)}
                          ago={newest.ago}
                          text={`${newest.who}: ${newest.text}`}
                          open={threadOpen(t)}
                          muted={t.items.every((c) => c.spam)}
                          foot={`${pageName(t.accountId) ?? newest.page} · ${n} ${n === 1 ? (t.mention ? "mention" : "comment") : "comments"}`}
                          marks={
                            <>
                              {newest.spam && (
                                <Badge variant="warning" className="h-4.5 px-1.5">
                                  Spam
                                </Badge>
                              )}
                              {hidden && (
                                <span className="inline-flex items-center gap-1">
                                  <EyeOffIcon aria-hidden className="size-3.5" />
                                  Hidden
                                </span>
                              )}
                              {holder && <Holder who={holder} />}
                            </>
                          }
                        />
                      </ListRow>
                    </li>
                  );
                })}
              </ul>
            )
          ) : !mailbox ? (
            empty("messages")
          ) : shownMessages.length === 0 ? (
            show ? (
              empty("messages")
            ) : (
              <Empty className="border-0">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <InboxIcon />
                  </EmptyMedia>
                  <EmptyTitle>No messages yet</EmptyTitle>
                  {/* An empty Instagram mailbox is often a setting in the app (AC-SOC-I-12). */}
                  {mailbox.network === "instagram" && (
                    <EmptyDescription>In the Instagram app, turn on &ldquo;Allow access to messages&rdquo;.</EmptyDescription>
                  )}
                </EmptyHeader>
              </Empty>
            )
          ) : (
            <ul aria-label="Conversations" className={cn("divide-y divide-border/50", SCROLL_PANE)}>
              {shownMessages.map((m, i) => (
                <li key={m.id}>
                  {i === messages.length && <p className="border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">Answered just now</p>}
                  <ListRow selected={message?.id === m.id} onSelect={() => setParams({ m: m.id })} className={SELECTED_ROW}>
                    <Row
                      media={<AccountAvatar name={m.who} size="default" />}
                      title={m.who}
                      ago={m.ago}
                      text={m.replies?.length ? `You: ${m.replies[m.replies.length - 1].text}` : m.text}
                      open={needsReply(m)}
                      muted={m.spam}
                      marks={m.status === "open" && m.assignee ? <Holder who={m.assignee} /> : undefined}
                    />
                  </ListRow>
                </li>
              ))}
            </ul>
          )}
        </div>

        {box === "comments" ? (
          thread && !noApi ? (
            <CommentThread
              key={thread.key}
              thread={thread}
              account={accounts.find((a) => a.id === thread.accountId)}
              post={posts.find((p) => p.id === thread.postId)}
              onSent={(key) => {
                keep(key);
                setPicked({ ...picked, t: key });
                setParams({ t: key });
              }}
              onNext={nextThread ? () => setParams({ t: nextThread.key }) : undefined}
              onPrivate={(id, mb) => setParams({ box: "messages", mb: String(mb), m: id, t: null })}
            />
          ) : (
            <div className="flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
              {noApi ? `Answer ${brand(net!)} comments in the ${brand(net!)} app.` : "Select a comment to see its post and conversation."}
            </div>
          )
        ) : message ? (
          <MessageView
            key={message.id}
            item={message}
            account={accounts.find((a) => a.id === message.accountId)}
            onSent={(id) => {
              keep(id);
              setPicked({ ...picked, m: id });
              setParams({ m: id });
            }}
            onNext={nextMessage ? () => setParams({ m: nextMessage.id }) : undefined}
          />
        ) : (
          <div className="flex items-center justify-center p-6 text-center text-sm text-muted-foreground">Select a conversation to read and reply.</div>
        )}
      </section>
      </div>
    </>
  );
}
