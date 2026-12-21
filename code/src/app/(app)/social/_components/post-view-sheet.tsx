"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BanIcon, Clock3Icon, CopyIcon, EllipsisIcon, ExternalLinkIcon, PencilIcon, RotateCwIcon, SendIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Hint } from "@/components/saella/hint";
import { StatusBadge } from "@/components/saella/status-badge";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { INBOX_NETWORKS, threadKey, type InboxItem, type SocialAccount, type SocialCollection, type SocialPost, type SocialTarget } from "@/lib/mock/social";
import { commentsOf, likersOf } from "@/lib/mock/social-people";
import { useSocial } from "@/lib/mock/social-store";
import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { useFocusReturn } from "@/lib/use-focus-return";
import { cn } from "@/lib/utils";
import { dayKey, dayLabel, NOW_MS, phaseOf, postStatus, targetAt, timeOf, timeParts, whenOf, whenShort, whenText } from "./model";
import { adapt, pageOff } from "./adapt";
import { PublishNowDialog } from "./publish-now-dialog";
import { PageMark } from "./page-marks";
import { ago, PostPreview } from "./post-preview";
import { cancelPost, postActions, retryableOf, retryFailed } from "./post-ops";
import { PreviewSwitcher, type SwitchItem } from "./preview-switcher";
import { brand, isDue, issueText, kindLabel, NET_LABEL, postName } from "./rules";
import { accountProblem, reconnectLogin } from "./reconnect";
import { ScheduleAgainButton } from "./schedule-again";
import { MetricList, mediaTypeOf, MovingMark, PageStats } from "./shared";

// One post read back (live PostView.tsx, refined 2026-12-04): each page's status with its reason, Retry for the failed
// pages only, each page's numbers (never added across networks), the live link; Edit, Duplicate; Delete (asks first,
// DeletePostDialog). No review step (PRD-12 US-SOC-A dropped 2026-12-08).
export function PostViewSheet({
  post,
  accounts,
  collections,
  onClose,
  onDelete,
  focusAfter,
  modal = false,
  canConnect = true,
  onCompose,
  onScheduled,
}: {
  post: SocialPost | null;
  accounts: readonly SocialAccount[];
  collections: readonly SocialCollection[];
  onClose: () => void;
  onDelete: (p: SocialPost) => void;
  /** Where focus goes when the sheet closes (the row that opened it); the default when it returns nothing. */
  focusAfter?: (postId: number) => HTMLElement | null;
  /** A centred modal instead of the side sheet (Inbox: a quick look at the post a comment is on, designer 2026-12-07).
   *  Same body; both are Radix Dialogs, so the sheet's title and description parts work in it. */
  modal?: boolean;
  /** A member can't reconnect a page (PRD-12 BR-RULE-SOC-16): the page shows its reason only, no Reconnect. */
  canConnect?: boolean;
  /** Posts opens Edit and Duplicate in its composer modal (designer 2026-12-10); elsewhere they go to /social/new. */
  onCompose?: (query: string) => void;
  /** "Schedule again" saved a new time. */
  onScheduled?: (postId: number, at: string) => void;
}) {
  // The post shown last: on close the prop is already null, but focus still goes back to its row.
  const last = useRef<number | null>(null);
  const focus = useFocusReturn();
  useEffect(() => {
    if (post) last.current = post.id;
  }, [post]);
  if (modal)
    return (
      <Dialog open={post !== null} onOpenChange={(o) => !o && onClose()}>
        <DialogContent {...focus} className="flex max-h-[min(90vh,52rem)] w-full flex-col gap-0 p-0 sm:max-w-4xl">
          {post && <Body key={post.id} post={post} accounts={accounts} collections={collections} onDelete={() => onDelete(post)} canConnect={canConnect} inInbox />}
        </DialogContent>
      </Dialog>
    );
  return (
    <Sheet open={post !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        className="w-full gap-0 data-[side=right]:sm:max-w-4xl"
        onCloseAutoFocus={(e) => {
          const to = last.current !== null ? focusAfter?.(last.current) : null;
          if (!to) return;
          e.preventDefault();
          to.focus();
        }}
      >
        {post && <Body key={post.id} post={post} accounts={accounts} collections={collections} onDelete={() => onDelete(post)} canConnect={canConnect} onCompose={onCompose} onScheduled={onScheduled} />}
      </SheetContent>
    </Sheet>
  );
}

function Body({
  post,
  accounts,
  collections,
  onDelete,
  canConnect,
  inInbox = false,
  onCompose,
  onScheduled,
}: {
  post: SocialPost;
  accounts: readonly SocialAccount[];
  collections: readonly SocialCollection[];
  onDelete: () => void;
  canConnect: boolean;
  /** Opened from the Inbox: the previews' comments don't point back to it. */
  inInbox?: boolean;
  onCompose?: (query: string) => void;
  onScheduled?: (postId: number, at: string) => void;
}) {
  const { inbox } = useSocial();
  const [publishing, setPublishing] = useState(false);
  const st = postStatus(post);
  const at = whenOf(post);
  const multi = timeParts(post).length > 1;
  const phase = phaseOf(post);
  const can = postActions(post);
  const failed = retryableOf(post);
  const collection = collections.find((c) => c.id === post.collectionId)?.name;
  const accountOf = (t: SocialTarget) => accounts.find((a) => a.id === t.accountId);

  return (
    <>
      <SheetHeader className="gap-2 border-b p-6 pr-12">
        <SheetTitle className="truncate text-lg">{postName(post) || "Untitled post"}</SheetTitle>
        <SheetDescription asChild>
          {/* Lean (designer 2026-12-04): status, when, collection. The time zone sits in a tooltip. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            {/* The note ("Published 1/3 · Instagram needs reconnecting") leaves the header (designer 2026-12-08: too much
                on one line): each page below says its own reason; the badge keeps the summary on hover. */}
            {st.note ? (
              <Hint label={st.note}>
                <span className="inline-flex">
                  <StatusBadge status={st.status} label={st.label} />
                  <span className="sr-only">{st.note}</span>
                </span>
              </Hint>
            ) : (
              <StatusBadge status={st.status} label={st.label} />
            )}
            {/* Only beside Sending, only while a page really moves (`postStatus`): never for a page the network holds back. */}
            {st.moving && <MovingMark />}
            {/* No "1 of 3 pages" (designer 2026-12-09): the rail's marks show which pages failed. */}
            {at ? (
              <Hint label={WORKSPACE_TZ_LABEL}>
                {/* Hover only: focusable, it took the sheet's first focus and opened by itself. */}
                <span>
                  {/* Pages at different times: the first one here, each page's own below. */}
                  {multi && "From "}
                  {dayLabel(dayKey(at))}, {timeOf(at)}
                </span>
              </Hint>
            ) : (
              <span>No time yet</span>
            )}
            {collection && (
              <>
                <span aria-hidden>·</span>
                <span>{collection}</span>
              </>
            )}
          </div>
        </SheetDescription>
      </SheetHeader>

      <div className={cn("flex flex-col gap-5 p-6", SCROLL_SHEET_BODY)}>
        <PreviewSwitcher
          key={post.id}
          label="Pages in this post"
          items={items(post, accountOf, inbox, inInbox, canConnect)}
          groupByNetwork
          // Open on what needs a look: a failed page.
          initialKey={failed[0] ? String(failed[0].id) : undefined}
        />
      </div>

      <SheetFooter className="flex-row items-center justify-end gap-2 border-t p-4">
        {/* The post's main step stays a button (Edit, Retry); the rest sit in ⋯ (designer 2026-12-07: five buttons in a
            row). Same actions as the row's ⋯ menu (postActions, L6). */}
        <DropdownMenu>
          <Hint label="More actions">
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label="More actions" className="mr-auto">
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="start" side="top">
            {can.publishNow && (
              <DropdownMenuItem onSelect={() => setPublishing(true)}>
                <SendIcon />
                Publish now
              </DropdownMenuItem>
            )}
            {can.cancel && (
              <DropdownMenuItem onSelect={() => cancelPost(post)}>
                <BanIcon />
                Cancel post
              </DropdownMenuItem>
            )}
            {onCompose ? (
              <DropdownMenuItem onSelect={() => onCompose(`duplicate=${post.id}`)}>
                <CopyIcon />
                Duplicate
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                <Link href={`/social/new?duplicate=${post.id}`}>
                  <CopyIcon />
                  Duplicate
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {can.edit &&
          (onCompose ? (
            <Button variant={phase === "draft" ? "default" : "outline"} size="sm" onClick={() => onCompose(`edit=${post.id}`)}>
              <PencilIcon data-icon="inline-start" />
              Edit
            </Button>
          ) : (
            <Button variant={phase === "draft" ? "default" : "outline"} size="sm" asChild>
              <Link href={`/social/new?edit=${post.id}`}>
                <PencilIcon data-icon="inline-start" />
                Edit
              </Link>
            </Button>
          ))}
        {can.scheduleAgain && <ScheduleAgainButton post={post} primary onScheduled={(at) => onScheduled?.(post.id, at)} />}
        {/* One failed page: its own Retry in the rail is enough (designer 2026-12-08: Retry shown twice). */}
        {failed.length > 1 && (
          <Button size="sm" onClick={() => retryFailed(post)}>
            <RotateCwIcon data-icon="inline-start" />
            Retry {failed.length} failed pages
          </Button>
        )}
      </SheetFooter>
      <PublishNowDialog post={publishing ? post : null} onClose={() => setPublishing(false)} />
    </>
  );
}

/** The time in a page's preview (L7): "2h" the network's way once it went out; otherwise the real time it goes, went or
 *  was tried ("Tomorrow, 9:00 AM"), never "Just now" for a post that isn't live. */
function previewTime(t: SocialTarget, post: SocialPost) {
  if ((t.status === "published" || t.status === "removed") && t.publishedAt) return ago(t.publishedAt, NOW_MS) ?? "Just now";
  if (t.status === "publishing") return "Just now";
  // A page with its own time (New post › A time per network) shows that time.
  const at = targetAt(post, t);
  return at ? whenShort(at) : "No time yet";
}

/** Where "Reply in Inbox" goes: this post's thread on that page, or that page's comments when the Inbox has none yet. */
function inboxHrefOf(post: SocialPost, t: SocialTarget, inbox: readonly InboxItem[]) {
  if (!INBOX_NETWORKS.includes(t.network)) return null;
  const has = inbox.some((m) => m.kind === "Comment" && m.postId === post.id && m.accountId === t.accountId);
  return has ? `/social/inbox?t=${threadKey({ id: "", postId: post.id, accountId: t.accountId })}` : `/social/inbox?page=${t.accountId}`;
}

function items(
  post: SocialPost,
  accountOf: (t: SocialTarget) => SocialAccount | undefined,
  inbox: readonly InboxItem[],
  inInbox: boolean,
  canConnect: boolean
): SwitchItem[] {
  // Pages at different times (New post › A time per network): each page says its own, while it hasn't gone out.
  const times = timeParts(post).length > 1;
  return post.targets.map((t) => {
    const due = isDue(post, t);
    const at = targetAt(post, t);
    const a = accountOf(t);
    const name = a?.name ?? NET_LABEL[t.network];
    // Reconnected from here or elsewhere: the reason moves on to the step left (UX pass 2026-12-08).
    const fixed = t.status === "failed" && t.issue === "reconnect" && a && !accountProblem(a);
    const broken = t.status === "failed" && t.issue === "reconnect" && !!a && !!accountProblem(a);
    // A member can't reconnect: the reason says who can (as Posts' alert does), no button.
    const off = pageOff(t, a);
    const why = off
      ? // Disconnected while the post waited: it won't go out here unless the page comes back first.
        `Disconnected. ${!a ? "It won't go out here." : canConnect ? "Connect it to post here." : "Ask a workspace admin."}`
      : fixed
      ? `${brand(t.network)} is connected again. Retry to send it.`
      : broken
        ? // One button for a page that failed on a lost login (designer 2026-12-09): Reconnect, then Saella sends it again.
          `${brand(t.network)} is disconnected. ${canConnect ? "Reconnect to send it." : "Ask a workspace admin."}`
        : // Held back by the network (limit, down) says nothing more than its Sending tag (designer 2026-12-09):
          // the page still goes out by itself, so no warning line. A failed page keeps its reason and fix.
          t.status !== "failed" && t.issue
          ? null
          : issueText(t);
    const out = t.status === "published" || t.status === "removed";
    // What this network actually took (Facebook can't mix photos and video, TikTok takes the video only).
    const media = t.mediaOverride ?? adapt(t.network, "", post.media).media;
    // A page that went out shows, in the rail, the post's picture and its Likes and Comments (designer 2026-12-08), so
    // the networks compare at a glance. A TikTok draft isn't live: no numbers (BR-RULE-SOC-27).
    const live = out && !t.tiktokDraft;
    return {
      key: String(t.id),
      network: t.network,
      title: name,
      sub: a?.handle ? `@${a.handle}` : kindLabel(t.network, a?.kind),
      stats: live ? <PageStats network={t.network} metrics={t.metrics} /> : undefined,
      // The page's mark leads the row (its avatar + its state; the network is named on the group above, designer
      // 2026-12-10), nothing on the right: more room for the name and Retry (designer 2026-12-08).
      mark: <PageMark target={t} account={a} size={32} due={due} off={off} avatar />,
      // Retry this page only, from its row (with 2+ failed, the footer's Retry sends them all).
      action:
        t.status === "failed" && t.issue !== "tiktok_drafts" && !broken ? (
          <Button variant="outline" size="xs" onClick={() => retryFailed(post, t.id)} aria-label={`Retry ${name}`}>
            <RotateCwIcon data-icon="inline-start" />
            Retry
          </Button>
        ) : undefined,
      head: (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 empty:hidden">
            {/* No status chip for the page (designer 2026-12-09): the header holds the post's one status, and the page's
                own reads on its mark in the rail (and on Results once it went out). A failed page says why in red words. */}
            {times && at && (t.status === "queued" || t.status === "draft") && (
              <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock3Icon aria-hidden className="size-4" />
                {whenText(at)}
              </span>
            )}
            {why && (
              // Failed is red; removed by the network is the warning colour (designer 2026-12-08); plain notes (cancelled,
              // TikTok processing, in TikTok drafts) stay grey. Held back by the network shows no note (2026-12-09).
              <span
                className={cn(
                  "text-sm",
                  t.status === "failed" || off
                    ? "text-destructive-soft-foreground"
                    : t.issue || t.status === "removed"
                      ? "text-warning-soft-foreground"
                      : "text-muted-foreground"
                )}
              >
                {why}
              </span>
            )}
            {off && canConnect && a && (
              <Button variant="outline" size="sm" onClick={() => reconnectLogin(a)}>
                Connect
              </Button>
            )}
            {/* The one fix for a lost login, beside its reason: it reconnects and sends the page again (no Retry beside it). */}
            {broken && canConnect && a && (
              <Button variant="outline" size="sm" onClick={() => reconnectLogin(a, () => retryFailed(post, t.id))}>
                Reconnect
              </Button>
            )}
          </div>
          {/* A published page, in order of weight (designer 2026-12-04, card 2026-12-08): the Results card (its title
              row with the way to the live post, a small ghost button with ↗, no underline; the three numbers; the rest
              in its foot), then the post itself (the preview below), both at the preview's width. A copy the network
              removed keeps its numbers (EC-SOC-12). */}
          {live && (
            <MetricList
              network={t.network}
              metrics={t.metrics}
              type={mediaTypeOf(post.media)}
              header={
                <>
                  {/* Narrow card (TikTok): the time goes under "Results" instead of being cut ("Went …", QA 2026-12-08). */}
                  <p className="flex min-w-0 flex-col @sm:flex-row @sm:items-baseline @sm:gap-2">
                    <span className="font-heading text-base font-medium">Results</span>
                    {/* The post's time is in the header; a page's own time only when it went out at another time (a
                        retry), designer 2026-12-08: "Today, 8:00 AM" and "Published 1h ago" read as two times. The few
                        minutes a network takes to post don't count (QA 2026-12-08: it showed on almost every post). */}
                    {t.publishedAt && whenOf(post) && Math.abs(Date.parse(t.publishedAt) - Date.parse(whenOf(post)!)) > 10 * 60_000 && (
                      <span className="text-sm whitespace-nowrap text-muted-foreground">Went out at {timeOf(t.publishedAt)}</span>
                    )}
                  </p>
                  {t.status === "published" && t.permalink && (
                    <Button variant="ghost" size="sm" className="-mr-2 shrink-0 font-normal" asChild>
                      <a href={t.permalink} target="_blank" rel="noopener noreferrer">
                        Open on {brand(t.network)}
                        <ExternalLinkIcon data-icon="inline-end" />
                      </a>
                    </Button>
                  )}
                </>
              }
            />
          )}
        </div>
      ),
      body: (
        <PostPreview
          network={t.network}
          kind={a?.kind}
          name={name}
          handle={a?.handle}
          // A TikTok draft carries the video only, no caption (AC-SOC-P-09).
          text={t.tiktokDraft ? "" : t.bodyOverride?.trim() ? t.bodyOverride : post.body}
          media={media}
          // The numbers the network reports for this page, shown where the network shows them (designer 2026-12-08).
          metrics={live ? t.metrics : null}
          // Its counts open the comments and who reacted, as on the network (designer 2026-12-08).
          people={live && t.metrics ? { comments: commentsOf(t, inbox, post.id), likers: likersOf(t), inboxHref: inInbox ? null : inboxHrefOf(post, t, inbox) } : null}
          ago={previewTime(t, post)}
          aiLabel={post.aiMade}
        />
      ),
    };
  });
}
