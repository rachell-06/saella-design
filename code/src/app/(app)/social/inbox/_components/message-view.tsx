"use client";

import { toast } from "sonner";
import { CheckIcon, EllipsisIcon, ExternalLinkIcon, LockIcon, RotateCcwIcon, UserIcon, UsersIcon } from "lucide-react";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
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
import { Hint } from "@/components/saella/hint";
import { CURRENT_USER } from "@/lib/mock/constants";
import { replyWindow, type InboxItem, type SocialAccount } from "@/lib/mock/social";
import { socialActions } from "@/lib/mock/social-store";
import { SCROLL_PANE } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { NOW_MS, personName, TEAM, timeOf, whenShort } from "../../_components/model";
import { brand } from "../../_components/rules";
import { MSG_TIME, NetAvatar, ReplyBox } from "./inbox-parts";

/** A person's first name; a handle ("lan.home.saigon") stays whole, its first part ("lan") reads like a typo. */
const firstName = (who: string) => (who.includes(" ") ? who.split(" ")[0] : who);

/** Why the reply box is closed, in the PRD's words (AC-SOC-I-14, EC-SOC-21). */
const LOCKED = {
  closed: "Over 7 days since their last message. You can't reply here now.",
  waiting: "They haven't answered yet. You can continue this conversation once they reply.",
} as const;

// One direct message conversation (PRD-12 AC-SOC-I-12): customer left, the account right. How long a reply can still go
// follows the customer's last message (BR-RULE-SOC-09/20): within 24 hours as usual; up to 7 days only in the person's
// own words (Meta's Human Agent, AC-SOC-I-14), so no Saella draft; then locked with the reason. A private reply to a
// comment waits for the person to answer (EC-SOC-21).
export function MessageView({
  item: m,
  account,
  onSent,
  onNext,
}: {
  item: InboxItem;
  account?: SocialAccount;
  onSent: (id: string) => void;
  onNext?: () => void;
}) {
  const win = replyWindow(m);
  const page = account?.name ?? m.page;
  const link = `https://www.${m.network}.com/northwind/${m.id}`;
  const otherHas = m.status === "open" && !!m.assignee && m.assignee !== CURRENT_USER;

  const send = (text: string) => {
    const reply = { text, by: CURRENT_USER, at: new Date(NOW_MS).toISOString() };
    onSent(m.id);
    window.setTimeout(() => socialActions.updateInbox(m.id, (x) => ({ ...x, status: "replied", replies: [...(x.replies ?? []), reply] })), 0);
    // Mock: the customer reads it a few seconds later, so "Sent" turns into "Seen".
    window.setTimeout(
      () =>
        socialActions.updateInbox(m.id, (x) => ({
          ...x,
          replies: (x.replies ?? []).map((r) => (r.at === reply.at && r.text === reply.text ? { ...r, seenAt: new Date(NOW_MS + 2 * 60_000).toISOString() } : r)),
        })),
      5000
    );
  };
  const assign = (who: string) => {
    socialActions.updateInbox(m.id, (x) => ({ ...x, assignee: who || null }));
    toast.success(who ? `Assigned to ${who === CURRENT_USER ? "you" : personName(who)}` : "Unassigned");
  };
  const setDone = (done: boolean) => {
    const before = m.status;
    socialActions.updateInbox(m.id, (x) => ({ ...x, status: done ? "done" : "open" }));
    toast.success(done ? "Marked as no reply needed" : "Moved back to unanswered", {
      action: { label: "Undo", onClick: () => socialActions.updateInbox(m.id, (x) => ({ ...x, status: before })) },
    });
  };

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <NetAvatar name={m.who} network={m.network} size="default" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-base leading-tight font-medium">{m.who}</span>
          <span className="truncate text-xs text-muted-foreground">
            {m.fromComment ? "Private reply to a comment" : "Message"} · {m.ago}
            {otherHas && ` · ${personName(m.assignee!)} is on this one`}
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
                View on {brand(m.network)}
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className={cn("flex flex-col gap-4 p-4", SCROLL_PANE)}>
        {/* A private reply starts from their comment, shown as what it answers. */}
        <div tabIndex={0} className="group/msg flex flex-col items-start gap-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {m.fromComment && <span className="text-xs text-muted-foreground">Their comment</span>}
          <Bubble variant="muted">
            <BubbleContent>{m.text}</BubbleContent>
          </Bubble>
          <span className={cn("text-xs text-muted-foreground tabular-nums", MSG_TIME)}>{whenShort(m.at)}</span>
        </div>
        {(m.replies ?? []).map((r, i, all) => {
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
        {win === "closed" || win === "waiting" ? (
          <div className="flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm">
            <LockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 text-muted-foreground">{LOCKED[win]}</span>
          </div>
        ) : (
          <ReplyBox
            key={m.id}
            id="ib-reply"
            draftKey={m.id}
            label={
              <>
                Replying to <span className="text-foreground">{firstName(m.who)}</span> as
                <span className="flex min-w-0 items-center gap-1.5">
                  <NetAvatar name={page} network={m.network} kind={account?.kind} />
                  <span className="truncate text-foreground">{page}</span>
                </span>
              </>
            }
            // Past 24 hours a reply must be the person's own words (Human Agent): no Saella draft.
            draft={win === "human" ? null : (m.draft ?? `Thanks, ${firstName(m.who)}! We'll get back to you shortly.`)}
            onSend={send}
            onNext={onNext}
            extra={
              win === "human" && (
                <p className="text-sm text-muted-foreground">Over 24 hours ago. Reply in your own words, no promotions.</p>
              )
            }
          />
        )}
      </div>
    </div>
  );
}
