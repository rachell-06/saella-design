"use client";

import { useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRightIcon,
  CheckIcon,
  CircleCheckIcon,
  EllipsisIcon,
  EyeIcon,
  EyeOffIcon,
  ExternalLinkIcon,
  InboxIcon,
  LockIcon,
  MailIcon,
  MessageCircleIcon,
  MessageSquareReplyIcon,
  RotateCcwIcon,
  SendIcon,
  ShieldAlertIcon,
  SparklesIcon,
  Trash2Icon,
  UserIcon,
  UsersIcon,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Hint } from "@/components/saella/hint";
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
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { FilterChips, FilterPopover, FilterSelect, type FilterChip } from "@/components/saella/filter-popover";
import { ListRow } from "@/components/saella/list-row";
import { CURRENT_USER } from "@/lib/mock/constants";
import {
  INBOX_NETWORKS,
  moderation,
  needsReply,
  replyWindowClosed,
  savedReplies,
  SUPPORTED_NETWORKS,
  type InboxItem,
  type SocialNetwork,
  type SocialPost,
} from "@/lib/mock/social";
import { DeletePostDialog } from "../../_components/delete-post-dialog";
import { PostViewSheet } from "../../_components/post-view-sheet";
import { socialActions, useSocial } from "@/lib/mock/social-store";
import { SCROLL_PANE, SCROLL_TWO_PANE } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { NOW_MS, personName, TEAM, timeOf, whenShort } from "../../_components/model";
import { NetworkIcon } from "../../_components/network-icon";
import { brand, postName } from "../../_components/rules";
import { AccountAvatar } from "../../_components/shared";

/** Waiting for a reply first, newest first within each. */
const order = (a: InboxItem, b: InboxItem) => Number(!needsReply(a)) - Number(!needsReply(b)) || Date.parse(b.at) - Date.parse(a.at);
const firstName = (who: string) => who.split(/[ .]/)[0];
type Account = ReturnType<typeof useSocial>["accounts"][number];
/** The receiving page by its name, as in the Page filter and New post (the item's `page` is the fallback). */
const pageName = (m: InboxItem, accounts: readonly Account[]) => accounts.find((a) => a.id === m.accountId)?.name ?? m.page;

/** A message's time: there, but only seen on the message's hover or focus (group/msg). */
const MSG_TIME = "opacity-0 transition-opacity duration-150 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100 motion-reduce:transition-none";

/** What each kind is called on screen: a message is a private one, so it says so (designer 2026-12-07). */
const KIND_LABEL: Record<string, string> = { Comment: "Comment", Message: "Direct message" };

/** The kind's mark beside its name: a speech bubble for a public comment, an envelope for a private message. */
function KindIcon({ kind, className }: { kind: string; className?: string }) {
  const Icon = kind === "Message" ? MailIcon : MessageCircleIcon;
  return <Icon aria-hidden className={cn("size-3.5 shrink-0", className)} />;
}

/** A page is never shown without its network mark: Facebook and LinkedIn can both have a "Northwind Ceramics". */
function PageAvatar({ name, network, kind }: { name: string; network: SocialNetwork; kind?: string }) {
  return (
    <span className="relative inline-flex shrink-0">
      <AccountAvatar name={name} kind={kind} size="sm" />
      <NetworkIcon network={network} size={12} className="absolute -right-1.5 -bottom-1 ring-2 ring-card" />
    </span>
  );
}

/** One conversation in the list, three quiet lines as chat apps draw them (PATTERNS.md 9.24, designer 2026-12-08):
 *  name … time / the message … unanswered dot / kind icon + page … spam, hidden, assignee. No line fights for width. */
function InboxRow({ item: m, page }: { item: InboxItem; page: string }) {
  const open = needsReply(m);
  const holder = m.status === "open" && m.assignee ? m.assignee : null;
  const holderLabel = holder ? (holder === CURRENT_USER ? "Assigned to you" : `Assigned to ${personName(holder)}`) : "";
  const kindLabel = KIND_LABEL[m.kind] ?? m.kind;
  return (
    <>
      {/* The network rides on the avatar; line 3 names the receiving page (PRD-12 AC-SOC-I-08: each row shows network
          and account; two pages can share a name across networks). */}
      <span className="relative shrink-0">
        <AccountAvatar name={m.who} size="default" />
        <NetworkIcon network={m.network} size={14} className="absolute -right-1.5 -bottom-1 ring-2 ring-card" />
        <span className="sr-only">{brand(m.network)}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-baseline gap-2">
          {/* Waiting for a reply, as chat apps show unread: bold name, the message in full ink, one brand dot. */}
          <span className={cn("min-w-0 flex-1 truncate text-sm", open && "font-semibold", m.spam && "text-muted-foreground")}>{m.who}</span>
          {/* The time stays grey; only the dot carries the brand colour. */}
          <span className="shrink-0 text-xs text-muted-foreground">{m.ago}</span>
        </span>
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn("min-w-0 flex-1 truncate text-sm", open ? "text-foreground" : "text-muted-foreground")}>{m.text}</span>
          {open && (
            <span className="size-2 shrink-0 rounded-full bg-primary">
              <span className="sr-only">Waiting for a reply</span>
            </span>
          )}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {/* Public comment or private message: its icon beside the page it came to, its name on hover. */}
          <Hint label={kindLabel}>
            <span className="inline-flex">
              <KindIcon kind={m.kind} className="size-3" />
              <span className="sr-only">{kindLabel} on</span>
            </span>
          </Hint>
          <span className="min-w-0 flex-1 truncate">{page}</span>
          {m.spam && (
            <Badge variant="warning" className="h-4.5 px-1.5">
              Spam
            </Badge>
          )}
          {m.hidden && (
            <Hint label={`Hidden on ${brand(m.network)}`}>
              <span className="inline-flex text-muted-foreground">
                <EyeOffIcon aria-hidden className="size-3.5" />
                <span className="sr-only">Hidden on {brand(m.network)}</span>
              </span>
            </Hint>
          )}
          {/* Who holds it, as shared inboxes show it: a small face, the name on hover. */}
          {holder && (
            <Hint label={holderLabel}>
              <span className="inline-flex">
                <AccountAvatar name={personName(holder)} className="data-[size=sm]:size-5" />
                <span className="sr-only">{holderLabel}</span>
              </span>
            </Hint>
          )}
          {!open && !m.spam && <span className="sr-only">{m.status === "done" ? "Closed" : "Replied"}</span>}
        </span>
      </span>
    </>
  );
}

// Social › Inbox (PRD-12 SOC-FLOW-002; live /api/social/inbox, status open | replied | archived): every comment and
// message on the workspace's pages in one list, unanswered first; assign to a teammate, mark done, answer with a saved
// reply or a reply Saella drafts. Nothing goes out until the user clicks Send (AC-SOC-I-07). Presentation: Studio
// Admin mail (list | conversation).
export function InboxScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { inbox, accounts, posts } = useSocial();

  const net = (params.get("net") as SocialNetwork | null) ?? null;
  const page = Number(params.get("page")) || null;
  // Comments or direct messages (PRD-12 AC-SOC-I-12 has them as tabs; a filter here, the list already has view tabs).
  const type = (["Comment", "Message"].includes(params.get("type") ?? "") ? params.get("type") : null) as "Comment" | "Message" | null;
  // Views as tabs, not toggle buttons (designer 2026-12-04: toggles read as action buttons). One view at a time.
  const view = (["open", "mine"].includes(params.get("view") ?? "") ? params.get("view") : "all") as "all" | "open" | "mine";
  const setParams = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") q.delete(k);
      else q.set(k, v);
    }
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const noApi = net !== null && !INBOX_NETWORKS.includes(net);
  const list = inbox
    .filter(
      (m) =>
        (!net || m.network === net) &&
        (!page || m.accountId === page) &&
        (!type || m.kind === type) &&
        (view !== "open" || needsReply(m)) &&
        (view !== "mine" || (m.assignee === CURRENT_USER && needsReply(m)))
    )
    .sort(order);
  // A conversation answered in this view stays in the list (and open) until the view or a filter changes, so a reply
  // never makes it vanish (designer 2026-12-04).
  const viewKey = `${view}|${net ?? ""}|${page ?? ""}|${type ?? ""}`;
  const [kept, setKept] = useState<{ key: string; ids: string[] }>({ key: viewKey, ids: [] });
  const keptIds = kept.key === viewKey ? kept.ids : [];
  // Kept rows sit apart under "Answered just now", so the tab's count (what still waits) matches the rows above it.
  const answered = inbox.filter((m) => keptIds.includes(m.id) && !list.includes(m)).sort(order);
  const shown = [...list, ...answered];
  // One definition for every count (needsReply, also the sidebar badge).
  const open = inbox.filter(needsReply).length;
  const mine = inbox.filter((m) => needsReply(m) && m.assignee === CURRENT_USER).length;

  // The URL (?m=) can arrive a render after a status change; the id picked here bridges that render.
  const [picked, setPicked] = useState<string | null>(null);
  const selectedId = params.get("m") ?? picked;
  // The picked conversation is looked up in the whole inbox, so a status change never swaps it for another one.
  const current = shown.find((m) => m.id === selectedId) ?? inbox.find((m) => m.id === selectedId) ?? shown[0] ?? null;
  const nextOpen = shown.find((m) => needsReply(m) && m.id !== current?.id && !replyWindowClosed(m));
  const onSent = (id: string) => {
    setKept({ key: viewKey, ids: [...keptIds, id] });
    setPicked(id);
    setParams({ m: id });
  };

  const connected = SUPPORTED_NETWORKS.filter((n) => accounts.some((a) => a.network === n));
  const pages = accounts.filter((a) => INBOX_NETWORKS.includes(a.network) && (!net || a.network === net));
  const chips: FilterChip[] = [
    ...(type ? [{ key: "type", label: "Type", value: KIND_LABEL[type], onRemove: () => setParams({ type: null }) }] : []),
    ...(net ? [{ key: "net", label: "Network", value: brand(net), onRemove: () => setParams({ net: null, page: null }) }] : []),
    ...(page
      ? [{ key: "page", label: "Page", value: accounts.find((a) => a.id === page)?.name ?? "—", onRemove: () => setParams({ page: null }) }]
      : []),
  ];
  const clearAll = () => setParams({ net: null, page: null, type: null, view: null });

  return (
    <>
      <PageHeader title="Inbox" description="Answer comments and messages from your pages." />

      <section aria-label="Inbox" className={cn("grid grid-cols-[22rem_minmax(0,1fr)] overflow-hidden rounded-card border bg-card", SCROLL_TWO_PANE)}>
        {/* The list */}
        <div className="flex min-h-0 flex-col border-r">
          <div className="flex flex-col gap-2 border-b p-3">
            <div className="flex items-center justify-between gap-2">
              <Tabs value={view} onValueChange={(v) => setParams({ view: v === "all" ? null : v, m: null })}>
                <TabsList aria-label="Show">
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="open">
                    Unanswered
                    <span className="font-normal text-muted-foreground tabular-nums">{open}</span>
                  </TabsTrigger>
                  <TabsTrigger value="mine">
                    Mine
                    <span className="font-normal text-muted-foreground tabular-nums">{mine}</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {/* Icon-only: the 22rem list pane can't fit two labelled toggles and a labelled Filter (designer 2026-12-04). */}
              <FilterPopover iconOnly count={chips.length} onClearAll={() => setParams({ net: null, page: null, type: null })}>
                <FilterSelect
                  label="Type"
                  allLabel="Comments and messages"
                  value={type ?? undefined}
                  options={[
                    { value: "Comment", label: "Comments" },
                    { value: "Message", label: "Direct messages" },
                  ]}
                  onChange={(v) => setParams({ type: v ?? null, m: null })}
                />
                <FilterSelect
                  label="Network"
                  allLabel="Any network"
                  value={net ?? undefined}
                  options={connected.map((n) => ({ value: n, label: brand(n) }))}
                  onChange={(v) => setParams({ net: v ?? null, page: null, m: null })}
                />
                <FilterSelect
                  label="Page"
                  allLabel="Any page"
                  value={page ? String(page) : undefined}
                  options={pages.map((a) => ({ value: String(a.id), label: net ? a.name : `${a.name} (${brand(a.network)})` }))}
                  onChange={(v) => setParams({ page: v ?? null, m: null })}
                />
              </FilterPopover>
            </div>
            <FilterChips chips={chips} onClearAll={() => setParams({ net: null, page: null, type: null })} />
          </div>
          {noApi ? (
            <Empty className="border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <NetworkIcon network={net!} size={24} />
                </EmptyMedia>
                <EmptyTitle>Not available on {brand(net!)}</EmptyTitle>
                <EmptyDescription>{brand(net!)} doesn&apos;t let Saella read comments or messages yet.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : shown.length === 0 ? (
            <Empty className="border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">{view === "open" && !chips.length ? <CircleCheckIcon /> : <InboxIcon />}</EmptyMedia>
                <EmptyTitle>{view === "open" && !chips.length ? "All answered" : "Nothing here"}</EmptyTitle>
                <EmptyDescription>
                  {view === "open" && !chips.length ? "New comments and messages show up here." : "No comments or messages match these filters."}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" size="sm" onClick={clearAll}>
                  Clear filters
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <ul aria-label="Conversations" className={cn("divide-y divide-border/50", SCROLL_PANE)}>
              {shown.map((m, i) => (
                <li key={m.id}>
                  {i === list.length && (
                    <p className="border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">Answered just now</p>
                  )}
                  <ListRow selected={current?.id === m.id} onSelect={() => setParams({ m: m.id })} className="items-start gap-3 px-4 py-3.5">
                    <InboxRow item={m} page={pageName(m, accounts)} />
                  </ListRow>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* The conversation */}
        {current && !noApi ? (
          <Conversation
            key={current.id}
            item={current}
            account={accounts.find((a) => a.id === current.accountId)}
            post={posts.find((p) => p.id === current.postId)}
            onSent={onSent}
            onNext={nextOpen ? () => setParams({ m: nextOpen.id }) : undefined}
            onDeleted={() => {
              setPicked(null);
              setParams({ m: null });
            }}
          />
        ) : (
          // Nothing to pick (L14): the list pane says why; this side says what to do, never "Pick a conversation".
          <div className="flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
            {noApi ? `Answer ${brand(net!)} comments in the ${brand(net!)} app.` : "No conversation to show."}
          </div>
        )}
      </section>
    </>
  );
}

function Conversation({
  item: m,
  account,
  post,
  onSent,
  onNext,
  onDeleted,
}: {
  item: InboxItem;
  /** The page that received it, which is also the page every reply goes out as (PRD-12 AC-SOC-I-03, SOC-REPLY-001). */
  account?: Account;
  post?: ReturnType<typeof useSocial>["posts"][number];
  onSent: (id: string) => void;
  /** Opens the next unanswered conversation; absent when there is none. */
  onNext?: () => void;
  onDeleted: () => void;
}) {
  const [text, setText] = useState("");
  const [justSent, setJustSent] = useState(false);
  const [bySaella, setBySaella] = useState(false);
  /** What the user had typed before Saella's draft replaced it, so it can come back (Undo). */
  const [before, setBefore] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // The post opens in the same sheet as Posts, over the inbox (designer 2026-12-07: no jump to another page).
  const [viewPost, setViewPost] = useState(false);
  const [deletingPost, setDeletingPost] = useState<SocialPost | null>(null);
  const { accounts: allAccounts, collections } = useSocial();
  const box = useRef<HTMLTextAreaElement>(null);
  // Counted from the customer's last message only (BR-RULE-SOC-20): Mark done or Reopen never unlock it.
  const locked = replyWindowClosed(m);
  const mod = moderation(m);
  const link = `https://www.${m.network}.com/northwind/${m.id}`;
  const page = account?.name ?? m.page;
  const otherHas = m.status === "open" && !!m.assignee && m.assignee !== CURRENT_USER;

  // Saella's draft replaces only Saella's own words; the user's typing is kept for Undo (never lost silently).
  const draft = () => {
    setDrafting(true);
    window.setTimeout(() => {
      if (text.trim() && !bySaella) setBefore(text);
      setText(m.draft ?? `Thank you, ${firstName(m.who)}! That means a lot to the studio.`);
      setBySaella(true);
      setDrafting(false);
    }, 700);
  };
  /** A saved reply goes in where the cursor is, beside what is already typed. */
  const insert = (words: string) => {
    const el = box.current;
    const a = el?.selectionStart ?? text.length;
    const b = el?.selectionEnd ?? text.length;
    const head = text.slice(0, a);
    const pad = head && !/\s$/.test(head) ? " " : "";
    setText(`${head}${pad}${words}${text.slice(b)}`);
    setBefore(null);
    window.requestAnimationFrame(() => {
      el?.focus();
      const at = head.length + pad.length + words.length;
      el?.setSelectionRange(at, at);
    });
  };
  const hide = (on: boolean) => {
    socialActions.updateInbox(m.id, (x) => ({ ...x, hidden: on }));
    toast.success(on ? `Hidden on ${brand(m.network)}` : `Shown again on ${brand(m.network)}`);
  };
  const remove = () => {
    socialActions.removeInbox(m.id);
    setDeleting(false);
    toast.success(`Comment deleted from ${brand(m.network)}`);
    onDeleted();
  };
  const send = () => {
    if (!text.trim()) return;
    setSending(true);
    window.setTimeout(() => {
      const reply = { text: text.trim(), by: CURRENT_USER, at: new Date(NOW_MS).toISOString() };
      // Keep it in this view first, then mark it replied: in Unanswered it would otherwise drop out for one render
      // and the conversation would remount (losing "Sent just now" and Next unanswered).
      onSent(m.id);
      window.setTimeout(() => socialActions.updateInbox(m.id, (x) => ({ ...x, status: "replied", replies: [...(x.replies ?? []), reply] })), 0);
      // Mock: the customer reads a direct message a few seconds later, so "Sent" turns into "Seen".
      if (m.kind === "Message")
        window.setTimeout(
          () =>
            socialActions.updateInbox(m.id, (x) => ({
              ...x,
              replies: (x.replies ?? []).map((r) => (r.at === reply.at && r.text === reply.text ? { ...r, seenAt: new Date(NOW_MS + 2 * 60_000).toISOString() } : r)),
            })),
          5000
        );
      setText("");
      setBySaella(false);
      setBefore(null);
      setSending(false);
      setJustSent(true);
    }, 600);
  };
  const assign = (who: string) => {
    socialActions.updateInbox(m.id, (x) => ({ ...x, assignee: who || null }));
    toast.success(who ? `Assigned to ${who === CURRENT_USER ? "you" : personName(who)}` : "Unassigned");
  };
  const setDone = (done: boolean) => {
    socialActions.updateInbox(m.id, (x) => ({ ...x, status: done ? "done" : "open" }));
    toast.success(done ? "Closed, no reply needed" : "Moved back to unanswered");
  };

  return (
    <div className="flex min-h-0 flex-col">
      {/* Who wrote, on what, when: one line under the name (designer 2026-12-07, PATTERNS.md 9.24). The page shows once,
          on the reply line. No button here: sending a reply already closes it (status "replied"); closing without one
          ("No reply needed") and Reopen sit in ⋯ with Assign and Open on {network} (designer 2026-12-07). */}
      {/* Hierarchy (designer 2026-12-08): the person first (their face with the network, name a step up), then one
          small grey line of context. */}
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <span className="relative shrink-0">
          <AccountAvatar name={m.who} size="default" />
          <NetworkIcon network={m.network} size={14} className="absolute -right-1.5 -bottom-1 ring-2 ring-card" />
          <span className="sr-only">{brand(m.network)}</span>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-base leading-tight font-medium">{m.who}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <KindIcon kind={m.kind} className="size-3" />
            <span className="truncate">
            {post ? (
              <>
                {KIND_LABEL[m.kind] ?? m.kind} on{" "}
                {/* Reads as something to open (designer 2026-12-08): the post's name in ink, semibold, underlined;
                    the rest of the line stays grey. No quotes: the link style already sets it apart. */}
                <Button
                  variant="link"
                  onClick={() => setViewPost(true)}
                  className="h-auto border-0 p-0 align-baseline text-xs font-semibold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
                >
                  {postName(post)}
                </Button>
              </>
            ) : (
              (KIND_LABEL[m.kind] ?? m.kind)
            )}{" "}
            · {m.ago}
            {/* Someone else has it: a quiet note, never a block (L5). Taking it over is in ⋯ › Assign to me. */}
            {otherHas && ` · ${personName(m.assignee!)} is on this one`}
            </span>
          </span>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="More actions">
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-max min-w-52 max-w-80">
            {m.status === "open" ? (
              <DropdownMenuItem onSelect={() => setDone(true)}>
                <CheckIcon />
                No reply needed
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => setDone(false)}>
                <RotateCcwIcon />
                Reopen
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {otherHas && (
              <DropdownMenuItem onSelect={() => assign(CURRENT_USER)}>
                <UserIcon />
                Assign to me
              </DropdownMenuItem>
            )}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <UsersIcon />
                {m.assignee ? `Assigned to ${m.assignee === CURRENT_USER ? "you" : personName(m.assignee)}` : "Assign to…"}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-48">
                <DropdownMenuRadioGroup value={m.assignee ?? ""} onValueChange={assign}>
                  {TEAM.map((t) => (
                    <DropdownMenuRadioItem key={t.email} value={t.email}>
                      {t.email === CURRENT_USER ? `${t.name} (you)` : t.name}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                {m.assignee && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => assign("")}>Unassign</DropdownMenuItem>
                  </>
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem asChild>
              <a href={link} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon />
                Open on {brand(m.network)}
              </a>
            </DropdownMenuItem>
            {mod && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => hide(!m.hidden)}>
                  {m.hidden ? <EyeIcon /> : <EyeOffIcon />}
                  {m.hidden ? "Unhide comment" : "Hide comment"}
                </DropdownMenuItem>
                {mod.del && (
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                    <Trash2Icon />
                    Delete comment
                  </DropdownMenuItem>
                )}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className={cn("flex flex-col gap-4 p-4", SCROLL_PANE)}>
        {/* A message's time shows on hover or focus, under it (designer 2026-12-07: quieter thread; was always shown since
            2026-12-04, when a tooltip hid it too well). The space stays, so nothing jumps; "Hidden on…" always shows.
            No face beside the bubble: one customer per conversation, and the header already shows them (designer
            2026-12-08: the face showed three times). */}
        <div tabIndex={0} className="group/msg flex rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <Bubble variant="muted" className={cn(m.hidden && "opacity-60")}>
            <BubbleContent>{m.text}</BubbleContent>
          </Bubble>
          <span className="flex min-h-4 items-center gap-1 text-xs text-muted-foreground tabular-nums">
            <span className={MSG_TIME}>{whenShort(m.at)}</span>
            {m.hidden && (
              <>
                <span aria-hidden>·</span>
                <EyeOffIcon className="size-3" aria-hidden />
                Hidden on {brand(m.network)}
              </>
            )}
          </span>
          </div>
        </div>
        {/* The whole conversation stays: the customer's message, then every reply sent from here. */}
        {(m.replies ?? []).map((r, i, all) => {
          // As a shared team inbox reads (designer 2026-12-07): no "as {page}" (the reply line says it, every reply goes
          // out as that page); a teammate's name only (AC-SOC-I-03 records who answered; your own need no "You");
          // Sent / Seen only under the last reply, as chat apps do; the time on hover.
          const mate = r.by !== CURRENT_USER ? personName(r.by) : null;
          const last = i === all.length - 1;
          const status = last ? (
            r.seenAt ? (
              <Hint label={`Seen ${timeOf(r.seenAt)}`}>
                <span tabIndex={0} className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Seen
                </span>
              </Hint>
            ) : (
              <span>Sent</span>
            )
          ) : null;
          return (
            <div key={r.at + i} className="group/msg flex flex-col items-end gap-1">
              <Bubble variant="tinted" align="end">
                <BubbleContent>{r.text}</BubbleContent>
              </Bubble>
              {/* The time leads the right-aligned line, so while hidden its room sits at the far left, never a gap
                  inside the words. */}
              <span className="flex min-h-4 items-center gap-1 text-xs text-muted-foreground tabular-nums">
                <span className={MSG_TIME}>
                  {whenShort(r.at)}
                  {(mate || status) && " ·"}
                </span>
                {mate && <span>{mate}</span>}
                {mate && status && <span aria-hidden>·</span>}
                {status}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 border-t p-3">
        {m.spam && (
          // Spam gets no Saella draft; the way out is to hide or delete it (AC-SOC-I-11), or mark it done.
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning-soft bg-warning-soft/40 px-3 py-2 text-sm">
            <ShieldAlertIcon className="size-4 shrink-0 text-warning-soft-foreground" aria-hidden />
            <span className="mr-auto">Looks like spam.</span>
            {mod && (
              <Button variant="outline" size="sm" onClick={() => hide(!m.hidden)}>
                {m.hidden ? <EyeIcon data-icon="inline-start" /> : <EyeOffIcon data-icon="inline-start" />}
                {m.hidden ? "Unhide" : "Hide"}
              </Button>
            )}
            {mod?.del && (
              <Button variant="outline" size="sm" onClick={() => setDeleting(true)}>
                <Trash2Icon data-icon="inline-start" />
                Delete
              </Button>
            )}
          </div>
        )}
        {locked ? (
          // Closed by the network, said with the reason and the way out (PRD-12 AC-SOC-I-05).
          <div className="flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm">
            <LockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 text-muted-foreground">
              {brand(m.network)} closes replies 24 hours after a message. Answer in the {brand(m.network)} app.
            </span>
            <Button variant="outline" size="sm" asChild>
              <a href={link} target="_blank" rel="noopener noreferrer">
                Open {brand(m.network)}
                <ExternalLinkIcon data-icon="inline-end" />
              </a>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {/* The one place the page shows: the page the reply goes out as, fixed above the box so it stays while
                typing and after a Saella draft. PRD-12 AC-SOC-I-10 says "Replying to {name} as {account}"; the name is
                dropped because the header already names the person (designer 2026-12-07). No page picker: a reply
                always goes out from the page that received it (AC-SOC-I-03). It is also the box's label. */}
            <Label htmlFor="ib-reply" className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 font-normal text-muted-foreground">
              Replying as
              <span className="flex min-w-0 items-center gap-1.5">
                <PageAvatar name={page} network={m.network} kind={account?.kind} />
                <span className="truncate text-foreground">{page}</span>
                <span aria-hidden>·</span>
                {brand(m.network)}
              </span>
            </Label>
            <Textarea
              ref={box}
              id="ib-reply"
              value={text}
              placeholder={m.status === "open" ? "Write a reply" : "Write another reply"}
              className="min-h-20"
              onChange={(e) => {
                setText(e.target.value);
                setBefore(null);
                if (!e.target.value.trim()) setBySaella(false);
              }}
              onKeyDown={(e) => {
                // PRD-12 AC-SOC-I-10: Enter sends, Shift+Enter starts a new line. Never while an IME is composing
                // (Vietnamese, Chinese): there Enter confirms the word.
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
                e.preventDefault();
                send();
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              {!m.spam && (
                <Button variant="ai" size="sm" disabled={drafting} aria-busy={drafting || undefined} onClick={draft}>
                  {drafting ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
                  {bySaella ? "Draft again" : "Draft with Saella"}
                </Button>
              )}
              {/* Named, not an icon alone, and each reply shows its words (designer 2026-12-07: "what is this?"). A quiet
                  ghost so Draft with Saella and Send keep the weight. */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="text-muted-foreground">
                    <MessageSquareReplyIcon data-icon="inline-start" />
                    Saved replies
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-80">
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Insert a reply you saved</DropdownMenuLabel>
                  {savedReplies.map((r) => (
                    <DropdownMenuItem key={r.id} onSelect={() => insert(r.text)} className="flex-col items-start gap-0.5">
                      <span className="font-medium">{r.title}</span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{r.text}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {before !== null ? (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  Replaced your text ·
                  <Button
                    variant="link"
                    className="h-auto border-0 p-0 text-sm"
                    onClick={() => {
                      setText(before);
                      setBefore(null);
                      setBySaella(false);
                    }}
                  >
                    Undo
                  </Button>
                </span>
              ) : null}
              {/* No "Check it, then send" note (designer 2026-12-07): Saella's words sit in the box and go only on Send
                  (AC-SOC-I-07), which says enough. */}
              {/* After a reply: go straight to the next one (marketing teams answer in a row). */}
              {justSent && !text.trim() && onNext && (
                <Button variant="outline" size="sm" className="ml-auto" onClick={onNext}>
                  Next unanswered
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              )}
              <Button
                size="sm"
                className={cn(!(justSent && !text.trim() && onNext) && "ml-auto")}
                disabled={!text.trim() || sending}
                aria-busy={sending || undefined}
                onClick={send}
              >
                {sending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
                Send
              </Button>
            </div>
          </div>
        )}
      </div>
      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
            <AlertDialogDescription>
              It&apos;s removed from {brand(m.network)} for everyone. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {post && (
        <>
          <PostViewSheet
            modal
            post={viewPost ? post : null}
            accounts={allAccounts}
            collections={collections}
            onClose={() => setViewPost(false)}
            onDelete={setDeletingPost}
          />
          <DeletePostDialog post={deletingPost} onClose={() => setDeletingPost(null)} onDeleted={() => setViewPost(false)} />
        </>
      )}
    </div>
  );
}
