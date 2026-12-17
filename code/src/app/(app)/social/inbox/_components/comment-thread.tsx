"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AtSignIcon,
  CheckIcon,
  ChevronRightIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FileQuestionIcon,
  MailIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  Trash2Icon,
  UserIcon,
  UsersIcon,
} from "lucide-react";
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CURRENT_USER } from "@/lib/mock/constants";
import { moderation, needsReply, privateReplyRefusal, type InboxItem, type SocialAccount, type SocialPost } from "@/lib/mock/social";
import { socialActions, useSocial } from "@/lib/mock/social-store";
import { SCROLL_PANE } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { UnsavedDialog } from "@/components/saella/unsaved-dialog";
import { useFocusReturn } from "@/lib/use-focus-return";
import { DeletePostDialog } from "../../_components/delete-post-dialog";
import { NOW_MS, personName, TEAM, whenShort } from "../../_components/model";
import { PostViewSheet } from "../../_components/post-view-sheet";
import { brand, postName } from "../../_components/rules";
import { AccountAvatar, activeTab, MediaTile } from "../../_components/shared";
import { hasReplyDraft, MSG_TIME, NetAvatar, ReplyBox } from "./inbox-parts";

/** One post's comments on one page (PRD-12 AC-SOC-I-08): the Comments tab lists posts, not single comments. */
export type Thread = {
  key: string;
  network: InboxItem["network"];
  accountId: number;
  postId?: number;
  outside: boolean;
  notLoaded: boolean;
  mention: boolean;
  items: InboxItem[];
};

/** A person's first name; a handle ("lan.home.saigon") stays whole, its first part ("lan") reads like a typo. */
const firstName = (who: string) => (who.includes(" ") ? who.split(" ")[0] : who);
/** When a comment last moved: its newest reply, else itself. */
export const activityOf = (c: InboxItem) => Math.max(Date.parse(c.at), ...(c.replies ?? []).map((r) => Date.parse(r.at)));
/** The comment the reply box answers by default: the newest one from someone else still waiting, else the newest. */
export const targetOf = (t: Thread) => [...t.items].sort((a, b) => Number(needsReply(b)) - Number(needsReply(a)) || Date.parse(b.at) - Date.parse(a.at))[0];

/** What heads a thread: the post's name, or where it was posted when it isn't Saella's (AC-SOC-I-09, EC-SOC-18). */
export function threadTitle(t: Thread, post?: SocialPost) {
  if (t.mention) return `Mention by ${t.items[0].who}`;
  if (t.notLoaded) return "Post not available yet";
  if (post) return postName(post) || "Untitled post";
  return `Posted on ${brand(t.network)}`;
}

// A post and every comment under it, newest activity first (PRD-12 AC-SOC-I-10). The reply box answers the newest
// comment from someone else; "Reply to {name}" moves it. Each comment has its own ⋯: Hide / Delete (AC-SOC-I-11) and
// Message privately (AC-SOC-I-13); a Threads reply only Hide, a mention none (Meta: read and reply only, `moderation`).
// Assign, No reply needed and View on the network act on the whole thread.
export function CommentThread({
  thread: t,
  account,
  post,
  onSent,
  onNext,
  onPrivate,
}: {
  thread: Thread;
  account?: SocialAccount;
  post?: SocialPost;
  onSent: (key: string) => void;
  onNext?: () => void;
  /** A private message went out: its conversation is in Messages. */
  onPrivate: (messageId: string, mailbox: number) => void;
}) {
  const { accounts, collections } = useSocial();
  // Opens on the comment with a reply begun here before, else the one waiting.
  const [targetId, setTargetId] = useState<string | null>(() => (hasReplyDraft(targetOf(t).id) ? null : (t.items.find((c) => hasReplyDraft(c.id))?.id ?? null)));
  const target = t.items.find((c) => c.id === targetId) ?? targetOf(t);
  // Ticked for one person: it never follows the box to someone else.
  const [tagFor, setTagFor] = useState<string | null>(null);
  const tag = tagFor === target.id;
  const [deleting, setDeleting] = useState<InboxItem | null>(null);
  const [privateTo, setPrivateTo] = useState<InboxItem | null>(null);
  const [viewPost, setViewPost] = useState(false);
  const [deletingPost, setDeletingPost] = useState<SocialPost | null>(null);
  // The deleted comment took its ⋯ with it.
  const deleteFocus = useFocusReturn(() => document.getElementById("ib-reply") ?? activeTab());
  const page = account?.name ?? target.page;
  const link = `https://www.${t.network}.com/northwind/${t.key}`;
  const open = t.items.filter(needsReply);
  const holder = open.find((c) => c.assignee)?.assignee ?? null;
  const otherHas = !!holder && holder !== CURRENT_USER;
  const sorted = [...t.items].sort((a, b) => activityOf(b) - activityOf(a));
  // Tagging needs Facebook and the commenter's id (AC-SOC-I-15, EC-SOC-19).
  const canTag = t.network === "facebook" && !target.noAuthorId && !target.mention;

  const all = (fn: (c: InboxItem) => InboxItem) => t.items.forEach((c) => socialActions.updateInbox(c.id, fn));
  // Reopen: what was marked done; a thread answered already goes back on its last comment, as in Messages.
  const closed = t.items.filter((c) => !c.spam && c.status !== "open").sort((a, b) => activityOf(b) - activityOf(a));
  const setDone = (done: boolean) => {
    const marked = t.items.filter((c) => c.status === "done");
    const changed = done ? t.items.filter((c) => c.status === "open") : marked.some((c) => !c.spam) ? marked : closed.slice(0, 1);
    changed.forEach((c) => socialActions.updateInbox(c.id, (x) => ({ ...x, status: done ? "done" : "open" })));
    toast.success(done ? "Marked as no reply needed" : "Moved back to unanswered", {
      // Only what this click changed comes back, as it was.
      action: { label: "Undo", onClick: () => changed.forEach((c) => socialActions.updateInbox(c.id, (x) => ({ ...x, status: c.status }))) },
    });
  };
  const assign = (who: string) => {
    all((c) => ({ ...c, assignee: who || null }));
    toast.success(who ? `Assigned to ${who === CURRENT_USER ? "you" : personName(who)}` : "Unassigned");
  };
  const hide = (c: InboxItem, on: boolean) => {
    socialActions.updateInbox(c.id, (x) => ({ ...x, hidden: on }));
    toast.success(on ? `Hidden on ${brand(c.network)}` : `Shown again on ${brand(c.network)}`);
  };
  const send = (text: string) => {
    const words = tag && canTag ? `@${target.who} ${text}` : text;
    const reply = { text: words, by: CURRENT_USER, at: new Date(NOW_MS).toISOString() };
    onSent(t.key);
    window.setTimeout(() => socialActions.updateInbox(target.id, (x) => ({ ...x, status: "replied", replies: [...(x.replies ?? []), reply] })), 0);
    setTagFor(null);
    setTargetId(null);
  };
  const askPrivate = (c: InboxItem) => {
    // Refused before anything goes to the network (EC-SOC-22).
    const refusal = privateReplyRefusal(c);
    if (refusal) return toast.error(refusal);
    setPrivateTo(c);
  };

  return (
    <div className="flex min-h-0 flex-col">
      {/* The post first: its picture and name (opens it), then one grey line of where it lives. */}
      <div className="flex items-center gap-3 border-b px-4 py-3">
        {post?.media[0] ? (
          <MediaTile media={post.media[0]} className="size-9 shrink-0 rounded-md [&_svg]:size-4" />
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border text-muted-foreground">
            {t.notLoaded ? <FileQuestionIcon className="size-4" aria-hidden /> : t.mention ? <AtSignIcon className="size-4" aria-hidden /> : <NetAvatar name={page} network={t.network} kind={account?.kind} />}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {post ? (
            // No underline (designer 2026-12-08): the title is a ghost button with a › that says it opens the post.
            <Button
              variant="ghost"
              onClick={() => setViewPost(true)}
              className="-mx-1.5 h-auto w-fit max-w-full justify-start gap-1 px-1.5 py-0.5 text-base leading-tight font-medium text-foreground"
            >
              <span className="truncate">{threadTitle(t, post)}</span>
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </Button>
          ) : (
            <span className="truncate text-base leading-tight font-medium">{threadTitle(t, post)}</span>
          )}
          {/* No network · page · count line (designer 2026-12-09): the list row already says it. Only what needs saying. */}
          {(t.notLoaded || otherHas) && (
            <span className="truncate text-xs text-muted-foreground">
              {t.notLoaded ? "It shows up after the next check for new comments." : `${personName(holder!)} is on this one`}
            </span>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="More actions">
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-max min-w-52 max-w-80">
            {open.length ? (
              <DropdownMenuItem onSelect={() => setDone(true)}>
                <CheckIcon />
                No reply needed
              </DropdownMenuItem>
            ) : (
              closed.length > 0 && (
                <DropdownMenuItem onSelect={() => setDone(false)}>
                  <RotateCcwIcon />
                  Reopen
                </DropdownMenuItem>
              )
            )}
            {(open.length > 0 || closed.length > 0) && <DropdownMenuSeparator />}
            {otherHas && (
              <DropdownMenuItem onSelect={() => assign(CURRENT_USER)}>
                <UserIcon />
                Assign to me
              </DropdownMenuItem>
            )}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <UsersIcon />
                {holder ? `Assigned to ${holder === CURRENT_USER ? "you" : personName(holder)}` : "Assign to…"}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-48">
                <DropdownMenuRadioGroup value={holder ?? ""} onValueChange={assign}>
                  {TEAM.map((m) => (
                    <DropdownMenuRadioItem key={m.email} value={m.email}>
                      {m.email === CURRENT_USER ? `${m.name} (you)` : m.name}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                {holder && (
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
                View on {brand(t.network)}
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ol aria-label="Comments" className={cn("flex flex-col gap-3 p-4", SCROLL_PANE)}>
        {sorted.map((c) => {
          const mod = moderation(c);
          const canPrivate = (c.network === "facebook" || c.network === "instagram") && !c.mention;
          const answering = c.id === target.id;
          return (
            <li key={c.id} className="flex flex-col gap-2">
              {/* The comment being answered: a quiet grey band, not the brand tint (one orange mark per surface). */}
              <div className={cn("group/msg -mx-2 flex flex-col items-start gap-1 rounded-lg px-2 py-1.5", answering && "bg-muted/60")}>
                <div className="flex w-full items-center gap-2">
                  <AccountAvatar name={c.who} size="sm" />
                  <span className={cn("truncate text-sm font-medium", c.spam && "text-muted-foreground")}>{c.who}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{c.ago}</span>
                  {c.mention && <Badge variant="secondary">Mention</Badge>}
                  {c.spam && <Badge variant="warning">Spam</Badge>}
                  {c.hidden && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <EyeOffIcon className="size-3" aria-hidden />
                      Hidden
                    </span>
                  )}
                  <span className="ml-auto flex items-center gap-1">
                    {!answering && !c.spam && (
                      <Button variant="ghost" size="xs" className="px-1.5 text-sm font-normal text-muted-foreground hover:text-foreground" onClick={() => setTargetId(c.id)}>
                        Reply to {firstName(c.who)}
                      </Button>
                    )}
                    {(mod || canPrivate) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={`Actions for ${c.who}'s comment`}>
                            <EllipsisIcon />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-max min-w-44">
                          {canPrivate && (
                            <DropdownMenuItem onSelect={() => askPrivate(c)}>
                              <MailIcon />
                              Message privately
                            </DropdownMenuItem>
                          )}
                          {mod && (
                            <>
                              {canPrivate && <DropdownMenuSeparator />}
                              <DropdownMenuItem onSelect={() => hide(c, !c.hidden)}>
                                {c.hidden ? <EyeIcon /> : <EyeOffIcon />}
                                {c.hidden ? "Show again" : "Hide"}
                              </DropdownMenuItem>
                              {mod.del && (
                                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(c)}>
                                  <Trash2Icon />
                                  Delete
                                </DropdownMenuItem>
                              )}
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </span>
                </div>
                <Bubble variant="muted" className={cn("ml-8", c.hidden && "opacity-60")}>
                  <BubbleContent>{c.text}</BubbleContent>
                </Bubble>
              </div>
              {/* Replies sit under the comment they answer (AC-SOC-I-10 "Replied as {account}"). */}
              {(c.replies ?? []).map((r, i) => (
                <div key={r.at + i} className="group/msg ml-8 flex flex-col items-start gap-1 border-l pl-3">
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <NetAvatar name={page} network={t.network} kind={account?.kind} />
                    Replied as {page}
                    {r.by !== CURRENT_USER && ` · ${personName(r.by)}`}
                    <span className={MSG_TIME}>· {whenShort(r.at)}</span>
                  </span>
                  <Bubble variant="tinted">
                    <BubbleContent>{r.text}</BubbleContent>
                  </Bubble>
                </div>
              ))}
            </li>
          );
        })}
      </ol>

      <div className="flex flex-col gap-2 border-t p-3">
        {target.spam && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning-soft bg-warning-soft/40 px-3 py-2 text-sm">
            <ShieldAlertIcon className="size-4 shrink-0 text-warning-soft-foreground" aria-hidden />
            <span className="mr-auto">Looks like spam.</span>
            {moderation(target) && (
              <Button variant="outline" size="sm" onClick={() => hide(target, !target.hidden)}>
                {target.hidden ? "Show again" : "Hide"}
              </Button>
            )}
            {moderation(target)?.del && (
              <Button variant="outline" size="sm" onClick={() => setDeleting(target)}>
                Delete
              </Button>
            )}
          </div>
        )}
        <ReplyBox
          key={target.id}
          id="ib-reply"
          draftKey={target.id}
          label={
            <>
              Replying to <span className="text-foreground">{firstName(target.who)}</span> as
              <span className="flex min-w-0 items-center gap-1.5">
                <NetAvatar name={page} network={t.network} kind={account?.kind} />
                <span className="truncate text-foreground">{page}</span>
              </span>
            </>
          }
          draft={target.spam ? null : (target.draft ?? `Thank you, ${firstName(target.who)}! That means a lot to the studio.`)}
          onSend={send}
          onNext={onNext}
          // Thank-yous ("So pretty!") wait like questions until closed: one quiet click, beside Send (designer 2026-12-08).
          onNoReply={open.length && !open.some((c) => c.asks) ? () => setDone(true) : undefined}
          extra={
            canTag && (
              <span className="flex items-center gap-2">
                <Checkbox id="ib-tag" checked={tag} onCheckedChange={(v) => setTagFor(v === true ? target.id : null)} />
                <Label htmlFor="ib-tag" className="font-normal">
                  Tag {target.who} in the reply
                </Label>
              </span>
            )
          }
        />
      </div>

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent {...deleteFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
            <AlertDialogDescription>
              It&apos;s removed from {brand(t.network)} for everyone. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) socialActions.removeInbox(deleting.id);
                setDeleting(null);
                setTargetId(null);
                toast.success(`Comment deleted from ${brand(t.network)}`);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PrivateDialog
        to={privateTo}
        page={page}
        onClose={() => setPrivateTo(null)}
        onSend={(c, text) => {
          // One private message per comment; it opens a chat in Messages, locked until they answer (EC-SOC-21).
          const id = `pm-${c.id}`;
          socialActions.updateInbox(c.id, (x) => ({ ...x, privateSent: true }));
          socialActions.addInbox({
            id,
            kind: "Message",
            network: c.network,
            accountId: c.accountId,
            page: c.page,
            who: c.who,
            ago: c.ago,
            at: c.at,
            text: c.text,
            asks: false,
            status: "replied",
            fromComment: c.id,
            replies: [{ text, by: CURRENT_USER, at: new Date(NOW_MS).toISOString() }],
          });
          setPrivateTo(null);
          toast.success("Message sent", { action: { label: "Open", onClick: () => onPrivate(id, c.accountId) } });
        }}
      />

      {post && (
        <>
          <PostViewSheet modal post={viewPost ? post : null} accounts={accounts} collections={collections} onClose={() => setViewPost(false)} onDelete={setDeletingPost} />
          <DeletePostDialog post={deletingPost} onClose={() => setDeletingPost(null)} onDeleted={() => setViewPost(false)} />
        </>
      )}
    </div>
  );
}

/** "Message privately" (AC-SOC-I-13): one message to the person who commented. */
function PrivateDialog({ to, page, onClose, onSend }: { to: InboxItem | null; page: string; onClose: () => void; onSend: (c: InboxItem, text: string) => void }) {
  const [text, setText] = useState("");
  const [missing, setMissing] = useState(false);
  const [asking, setAsking] = useState(false);
  const focus = useFocusReturn();
  const close = () => {
    setAsking(false);
    setText("");
    setMissing(false);
    onClose();
  };
  // Words written and not sent: closing asks first (PATTERNS.md §9.10).
  const requestClose = () => (text.trim() ? setAsking(true) : close());
  const send = () => {
    if (!text.trim()) {
      setMissing(true);
      document.getElementById("private-text")?.focus();
      return;
    }
    if (to) onSend(to, text.trim());
    setAsking(false);
    setText("");
  };
  return (
    <Dialog open={to !== null} onOpenChange={(o) => !o && requestClose()}>
      <DialogContent {...focus} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Message {to?.who} privately</DialogTitle>
          <DialogDescription>
            One message from {page}. You can chat once they reply.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Textarea
            id="private-text"
            aria-label="Message"
            value={text}
            placeholder="Write a message…"
            className="min-h-24"
            aria-invalid={missing || undefined}
            aria-describedby={missing ? "private-missing" : undefined}
            onChange={(e) => {
              setText(e.target.value);
              setMissing(false);
            }}
          />
          {missing && (
            <p id="private-missing" role="alert" className="text-sm text-destructive-soft-foreground">
              Write a message first.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={requestClose}>
            Cancel
          </Button>
          {/* Never silently disabled (DESIGN.md §2): empty, it says what's missing. */}
          <Button onClick={send}>Send</Button>
        </DialogFooter>
        <UnsavedDialog
          open={asking}
          title="Send your message?"
          description={`${to?.who ?? "They"} won't see it until you send it.`}
          saveLabel="Send"
          onKeepEditing={() => setAsking(false)}
          onDiscard={close}
          onSave={send}
        />
      </DialogContent>
    </Dialog>
  );
}
