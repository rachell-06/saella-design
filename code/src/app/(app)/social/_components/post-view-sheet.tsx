"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { BanIcon, CopyIcon, EllipsisIcon, ExternalLinkIcon, PencilIcon, RotateCwIcon, SendIcon, Trash2Icon } from "lucide-react";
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
import type { SocialAccount, SocialCollection, SocialPost, SocialTarget } from "@/lib/mock/social";
import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { dayKey, dayLabel, NOW_MS, phaseOf, postStatus, timeOf, whenOf, whenShort } from "./model";
import { adapt } from "./adapt";
import { PageMark } from "./page-marks";
import { ago, PostPreview } from "./post-preview";
import { cancelPost, postActions, publishNow, retryableOf, retryFailed } from "./post-ops";
import { PreviewSwitcher, type SwitchItem } from "./preview-switcher";
import { brand, isMoving, issueText, kindLabel, NET_LABEL, postName, TARGET_STATUS } from "./rules";
import { ScheduleAgainButton } from "./schedule-again";
import { AccountAvatar, MetricList, mediaTypeOf, MovingMark } from "./shared";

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
}) {
  // The post shown last: on close the prop is already null, but focus still goes back to its row.
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (post) last.current = post.id;
  }, [post]);
  if (modal)
    return (
      <Dialog open={post !== null} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="flex max-h-[min(90vh,52rem)] w-full flex-col gap-0 p-0 sm:max-w-4xl">
          {post && <Body key={post.id} post={post} accounts={accounts} collections={collections} onDelete={() => onDelete(post)} />}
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
        {post && <Body key={post.id} post={post} accounts={accounts} collections={collections} onDelete={() => onDelete(post)} />}
      </SheetContent>
    </Sheet>
  );
}

function Body({
  post,
  accounts,
  collections,
  onDelete,
}: {
  post: SocialPost;
  accounts: readonly SocialAccount[];
  collections: readonly SocialCollection[];
  onDelete: () => void;
}) {
  const st = postStatus(post);
  const at = whenOf(post);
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
            {st.moving && <MovingMark published={st.label === "Published"} />}
            {at ? (
              <Hint label={WORKSPACE_TZ_LABEL}>
                {/* Hover only: focusable, it took the sheet's first focus and opened by itself. */}
                <span>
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
          items={items(post, accountOf)}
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
              <DropdownMenuItem onSelect={() => publishNow(post)}>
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
            <DropdownMenuItem asChild>
              <Link href={`/social/new?duplicate=${post.id}`}>
                <CopyIcon />
                Duplicate
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {can.edit && (
          <Button variant={phase === "draft" ? "default" : "outline"} size="sm" asChild>
            <Link href={`/social/new?edit=${post.id}`}>
              <PencilIcon data-icon="inline-start" />
              Edit
            </Link>
          </Button>
        )}
        {can.scheduleAgain && <ScheduleAgainButton post={post} primary />}
        {failed.length > 0 && (
          <Button size="sm" onClick={() => retryFailed(post)}>
            <RotateCwIcon data-icon="inline-start" />
            {failed.length === 1 ? "Retry failed page" : `Retry ${failed.length} failed pages`}
          </Button>
        )}
      </SheetFooter>
    </>
  );
}

/** The time in a page's preview (L7): "2h" the network's way once it went out; otherwise the real time it goes, went or
 *  was tried ("Tomorrow, 9:00 AM"), never "Just now" for a post that isn't live. */
function previewTime(t: SocialTarget, post: SocialPost) {
  if ((t.status === "published" || t.status === "removed") && t.publishedAt) return ago(t.publishedAt, NOW_MS) ?? "Just now";
  if (t.status === "publishing") return "Just now";
  return post.scheduledAt ? whenShort(post.scheduledAt) : "No time yet";
}

function items(post: SocialPost, accountOf: (t: SocialTarget) => SocialAccount | undefined): SwitchItem[] {
  return post.targets.map((t) => {
    const a = accountOf(t);
    const name = a?.name ?? NET_LABEL[t.network];
    const ts = TARGET_STATUS[t.status];
    const why = issueText(t);
    const out = t.status === "published" || t.status === "removed";
    return {
      key: String(t.id),
      network: t.network,
      title: name,
      sub: a?.handle ? `@${a.handle}` : kindLabel(t.network, a?.kind),
      avatar: <AccountAvatar name={name} kind={a?.kind} size="default" />,
      badge: <PageMark target={t} account={a} size={18} />,
      head: (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 empty:hidden">
            {/* Same as the post's status in the header → no second badge; only a page that differs or has a reason. Pages
                use the post's four words (BR-RULE-SOC-28): being sent or held by the network's limit is Scheduled with
                its note, a TikTok draft is Published with "In TikTok drafts". */}
            {/* Only a page whose word differs from the post's (designer 2026-12-08: "Failed" twice); its reason stands alone. */}
            {(isMoving(t) || ts.label !== postStatus(post).label) && <StatusBadge status={ts.status} label={ts.label} />}
            {isMoving(t) && <MovingMark published={ts.label === "Published"} />}
            {why && (
              <span className={cn("text-sm", t.status === "failed" ? "text-destructive-soft-foreground" : "text-muted-foreground")}>{why}</span>
            )}
            {/* With one failed page the footer's Retry is the same action: no second button. */}
            {t.status === "failed" && t.issue !== "tiktok_drafts" && retryableOf(post).length > 1 && (
              <Button variant="outline" size="sm" onClick={() => retryFailed(post, t.id)}>
                <RotateCwIcon data-icon="inline-start" />
                Retry
              </Button>
            )}
          </div>
          {/* Published page, in order of weight (designer 2026-12-04): one quiet context line with the link inline,
              then the numbers as the KPI strip, then the post itself (the preview below). */}
          {/* A TikTok draft isn't live: no link, no numbers (BR-RULE-SOC-27); its note above says where it is. */}
          {t.status === "published" && !t.tiktokDraft && (
            // A title line for the numbers (designer 2026-12-08: clearer levels): "Results" with when it went out, and
            // the way to the live post on the right, a small ghost button with ↗ (no underline).
            // -mb-2: the title sits 8px over its numbers, closer than the column's 16px gap.
            <div className="-mb-2 flex items-center justify-between gap-3">
              <p className="flex items-baseline gap-2">
                <span className="font-heading text-base font-medium">Results</span>
                {/* The post's time is in the header; a page's own time only when it went out at another time (a retry),
                    designer 2026-12-08: "Today, 8:00 AM" and "Published 1h ago" read as two times. */}
                {t.publishedAt && whenOf(post) && Math.abs(Date.parse(t.publishedAt) - Date.parse(whenOf(post)!)) > 60_000 && (
                  <span className="text-sm text-muted-foreground">Went out at {timeOf(t.publishedAt)}</span>
                )}
              </p>
              {t.permalink && (
                <Button variant="ghost" size="sm" className="-mr-1.5 h-7 px-1.5 text-sm font-normal text-foreground" asChild>
                  <a href={t.permalink} target="_blank" rel="noopener noreferrer">
                    Open on {brand(t.network)}
                    <ExternalLinkIcon data-icon="inline-end" />
                  </a>
                </Button>
              )}
            </div>
          )}
          {/* A copy the network removed keeps its numbers (EC-SOC-12). */}
          {out && !t.tiktokDraft && <MetricList network={t.network} metrics={t.metrics} type={mediaTypeOf(post.media)} />}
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
          // What this network actually took (Facebook can't mix photos and video, TikTok takes the video only).
          media={adapt(t.network, "", post.media).media}
          ago={previewTime(t, post)}
          aiLabel={post.aiMade}
        />
      ),
    };
  });
}
