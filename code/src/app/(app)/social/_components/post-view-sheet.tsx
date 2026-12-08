"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarClockIcon, CopyIcon, EllipsisIcon, ExternalLinkIcon, PencilIcon, RotateCwIcon, SendIcon, Trash2Icon, UndoIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Hint } from "@/components/saella/hint";
import { StatusBadge } from "@/components/saella/status-badge";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { CURRENT_USER } from "@/lib/mock/constants";
import type { SocialAccount, SocialCollection, SocialPost, SocialTarget } from "@/lib/mock/social";
import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { dayKey, dayLabel, failedOf, needsReview, NOW_MS, personName, phaseOf, postStatus, timeOf, whenOf, whenShort } from "./model";
import { PageMark } from "./page-marks";
import { ago, PostPreview } from "./post-preview";
import { approve, moveToDrafts, postActions, publishNow, retryFailed, sendBack } from "./post-ops";
import { PreviewSwitcher, type SwitchItem } from "./preview-switcher";
import { brand, issueText, kindLabel, NET_LABEL, postName, TARGET_STATUS } from "./rules";
import { AccountAvatar, MetricList } from "./shared";

// One post read back (live PostView.tsx, refined 2026-12-04): each page's status with its reason, Retry for the failed
// pages only, each page's numbers (never added across networks), the live link; Edit, Duplicate; and the review
// (Approve / Send back with a note) when a page waits for approval; Delete (asks first, DeletePostDialog).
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
  const [backing, setBacking] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState(false);
  const st = postStatus(post);
  const at = whenOf(post);
  const phase = phaseOf(post);
  const waiting = needsReview(post);
  const mine = post.createdBy === CURRENT_USER;
  const can = postActions(post);
  const failed = failedOf(post);
  const collection = collections.find((c) => c.id === post.collectionId)?.name;
  const reviewPages = post.targets.filter((t) => t.status === "pending_review");
  const accountOf = (t: SocialTarget) => accounts.find((a) => a.id === t.accountId);

  const submitBack = () => {
    if (!note.trim()) {
      setNoteError(true);
      document.getElementById("ps-note")?.focus();
      return;
    }
    sendBack(post, note);
    setBacking(false);
  };

  return (
    <>
      <SheetHeader className="gap-2 border-b p-6 pr-12">
        <SheetTitle className="truncate text-lg">{postName(post) || "Untitled post"}</SheetTitle>
        <SheetDescription asChild>
          {/* Lean (designer 2026-12-04): status, when, collection. The time zone sits in a tooltip; the author shows only
              while the post waits for review (the reviewer needs to know whose it is). */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <StatusBadge status={st.status} label={st.label} />
            {st.note && (
              <>
                <span>{st.note}</span>
                <span aria-hidden>·</span>
              </>
            )}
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
            {waiting && (
              <>
                <span aria-hidden>·</span>
                <span>by {mine ? "you" : personName(post.createdBy)}</span>
              </>
            )}
          </div>
        </SheetDescription>
      </SheetHeader>

      <div className={cn("flex flex-col gap-5 p-6", SCROLL_SHEET_BODY)}>
        {waiting && (
          // The review, in the brand tint (status UI, not grey): who waits, then the note when sending back.
          <section aria-label="Review" className="flex flex-col gap-3 rounded-lg border border-primary-soft bg-primary-subtle p-4">
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium">{mine ? "Waiting for a teammate's review" : "Waiting for your review"}</p>
              <p className="text-sm text-muted-foreground">
                {reviewPages.map((t) => `${brand(t.network)}: ${accountOf(t)?.name ?? NET_LABEL[t.network]}`).join(" · ")}
                {post.targets.length > reviewPages.length && " · The other pages stay scheduled"}
              </p>
            </div>
            {backing && (
              <Field data-invalid={noteError || undefined}>
                <FieldLabel htmlFor="ps-note">What should change?</FieldLabel>
                <Textarea
                  id="ps-note"
                  value={note}
                  autoFocus
                  aria-invalid={noteError || undefined}
                  placeholder="e.g. Use the autumn photo, and add the price."
                  className="min-h-20 bg-card"
                  onChange={(e) => {
                    setNote(e.target.value);
                    setNoteError(false);
                  }}
                />
                {noteError && <FieldError>Write a short note so {personName(post.createdBy)} knows what to fix.</FieldError>}
              </Field>
            )}
          </section>
        )}
        {post.review?.state === "sent_back" && (
          <Alert variant="warning">
            <UndoIcon />
            <AlertTitle>Sent back by {post.review.by}</AlertTitle>
            <AlertDescription>{post.review.note}</AlertDescription>
          </Alert>
        )}

        <PreviewSwitcher
          key={post.id}
          label="Pages in this post"
          items={items(post, accountOf)}
          groupByNetwork
          // Open on what needs a look: a failed page, else one waiting for review.
          initialKey={String((failed[0] ?? reviewPages[0])?.id ?? "") || undefined}
        />
      </div>

      <SheetFooter className="flex-row items-center justify-end gap-2 border-t p-4">
        {/* The post's main step stays a button (Edit, Approve / Send back, Retry); the rest sit in ⋯ (designer 2026-12-07:
            five buttons in a row). Same actions as the row's ⋯ menu for the same role (postActions, L6). */}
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
            {can.toDrafts && (
              <DropdownMenuItem onSelect={() => moveToDrafts(post)}>
                <CalendarClockIcon />
                Move to drafts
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
        {can.review &&
          (backing ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setBacking(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={submitBack}>
                Send back
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => setBacking(true)}>
                Send back
              </Button>
              <Button size="sm" onClick={() => approve(post)}>
                Approve
              </Button>
            </>
          ))}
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
            {(why || ts.label !== postStatus(post).label) && <StatusBadge status={ts.status} label={ts.label} />}
            {why && (
              <span className={cn("text-sm", t.status === "failed" ? "text-destructive-soft-foreground" : "text-muted-foreground")}>{why}</span>
            )}
            {/* With one failed page the footer's Retry is the same action: no second button. */}
            {t.status === "failed" && failedOf(post).length > 1 && (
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
            <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
              <span>
                {/* "Published just now", never "Just now ago". */}
                Published{" "}
                {t.publishedAt ? (ago(t.publishedAt, NOW_MS) === "Just now" ? "just now" : `${ago(t.publishedAt, NOW_MS)} ago`) : ""}
              </span>
              {t.permalink && (
                <>
                  <span aria-hidden>·</span>
                  {/* A context link: ink with a faint underline, not orange (DESIGN.md §2 "Context links stay ink"). */}
                  <Button
                    variant="link"
                    className="h-auto border-0 p-0 text-sm text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
                    asChild
                  >
                    <a href={t.permalink} target="_blank" rel="noopener noreferrer">
                      Open on {brand(t.network)}
                      <ExternalLinkIcon data-icon="inline-end" />
                    </a>
                  </Button>
                </>
              )}
            </p>
          )}
          {out && t.status !== "removed" && !t.tiktokDraft && <MetricList network={t.network} metrics={t.metrics} />}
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
          media={post.media}
          ago={previewTime(t, post)}
        />
      ),
    };
  });
}
