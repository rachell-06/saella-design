"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, CheckIcon, SendIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import type { SocialNetwork } from "@/lib/mock/social";
import { NetworkIcon } from "../../_components/network-icon";
import { AccountAvatar } from "../../_components/shared";

/** A message's time: there, but only seen on the message's hover or focus (group/msg). */
export const MSG_TIME = "opacity-0 transition-opacity duration-150 group-hover/msg:opacity-100 group-focus-within/msg:opacity-100 motion-reduce:transition-none";

/** A face with its network on the corner: a page or person is never shown without its network (two "Northwind
 *  Ceramics" can live on Facebook and LinkedIn). */
export function NetAvatar({ name, network, kind, size = "sm" }: { name: string; network: SocialNetwork; kind?: string; size?: "sm" | "default" }) {
  return (
    <span className="relative inline-flex shrink-0">
      <AccountAvatar name={name} kind={kind} size={size} />
      <NetworkIcon network={network} size={size === "sm" ? 12 : 14} className="absolute -right-1.5 -bottom-1 ring-2 ring-card" />
    </span>
  );
}

/** Replies begun and not sent, by comment or message id, for this visit: opening another conversation and coming back
 *  finds the words where they were. */
type ReplyDraft = { text: string; bySaella: boolean; before: string | null };
const replyDrafts = new Map<string, ReplyDraft>();
export const hasReplyDraft = (key: string) => !!replyDrafts.get(key)?.text.trim();

/**
 * The reply box shared by Comments and Messages (PRD-12 AC-SOC-I-07/10): the fixed line naming who it answers and as
 * which page (also the box's label), the box (Enter sends, Shift+Enter a new line, never while an IME composes),
 * "Draft with Saella" that only fills the box, Undo after Saella replaced the user's words, and Send, the one orange
 * button. Nothing goes out before Send. Saella's draft sits inside the box, at its foot; Send outside, at the right
 * (designer 2026-12-10; Saved replies removed).
 */
export function ReplyBox({
  id,
  draftKey,
  label,
  placeholder = "Write a reply…",
  draft,
  onSend,
  onNext,
  extra,
  onNoReply,
}: {
  id: string;
  /** The comment or message being answered: its unsent words are kept under it. Render with `key` on the same. */
  draftKey: string;
  label: React.ReactNode;
  placeholder?: string;
  /** Saella's draft for this reply; null: no "Draft with Saella" here (spam, or past 24 hours on a message). */
  draft: string | null;
  onSend: (text: string) => void;
  /** Opens the next unanswered one, offered right after a reply. */
  onNext?: () => void;
  /** Sits between the label and the box (the Facebook tag option). */
  extra?: React.ReactNode;
  /** Close it without a reply (a thank-you): a quiet button beside Send (designer 2026-12-08). */
  onNoReply?: () => void;
}) {
  const [kept] = useState(() => replyDrafts.get(draftKey));
  const [text, setText] = useState(kept?.text ?? "");
  const [bySaella, setBySaella] = useState(kept?.bySaella ?? false);
  const [before, setBefore] = useState<string | null>(kept?.before ?? null);
  useEffect(() => {
    if (text.trim() || before) replyDrafts.set(draftKey, { text, bySaella, before });
    else replyDrafts.delete(draftKey);
  }, [draftKey, text, bySaella, before]);
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [justSent, setJustSent] = useState(false);
  // Send stays clickable (DESIGN.md §2: never silently disabled); an empty box says what's missing, at the box.
  const [missing, setMissing] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const fill = () => {
    if (draft === null) return;
    setDrafting(true);
    window.setTimeout(() => {
      // The words as they are now: some may have been typed while Saella wrote.
      const now = replyDrafts.get(draftKey);
      if (now?.text.trim() && !now.bySaella) setBefore(now.text);
      setText(draft);
      setMissing(false);
      setBySaella(true);
      setDrafting(false);
    }, 700);
  };
  const send = (fromButton = false) => {
    if (sending) return;
    if (!text.trim()) {
      if (fromButton) {
        setMissing(true);
        box.current?.focus();
      }
      return;
    }
    setSending(true);
    window.setTimeout(() => {
      onSend(text.trim());
      replyDrafts.delete(draftKey);
      setText("");
      setBySaella(false);
      setBefore(null);
      setSending(false);
      setJustSent(true);
    }, 600);
  };
  const next = justSent && !text.trim() && onNext;

  return (
    <div className="flex flex-col gap-2">
      {/* Who the reply goes to and as which page, with the Facebook tag option on the same line (designer 2026-12-08:
          one line less). */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Label htmlFor={id} className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 font-normal text-muted-foreground">
          {label}
        </Label>
        {extra}
      </div>
      <InputGroup>
      <InputGroupTextarea
        ref={box}
        id={id}
        value={text}
        placeholder={placeholder}
        className="min-h-16"
        aria-invalid={missing || undefined}
        aria-describedby={missing ? `${id}-missing` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          setMissing(false);
          setBefore(null);
          // Edited, it's the user's: the next draft offers Undo instead of writing over it.
          setBySaella(false);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          send();
        }}
      />
      {(draft !== null || before !== null) && (
      <InputGroupAddon align="block-end" className="flex-wrap gap-2">
        {draft !== null && (
          <InputGroupButton
            // Quiet inside the box (designer 2026-12-10): small ghost, the sparkle alone carries Saella's colour.
            size="xs"
            className="text-muted-foreground hover:text-foreground [&>svg]:text-brand"
            disabled={drafting}
            aria-busy={drafting || undefined}
            onClick={fill}
          >
            {drafting ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
            {bySaella ? "Draft again" : "Draft with Saella"}
          </InputGroupButton>
        )}
        {before !== null && (
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            Replaced your text ·
            <Button
              variant="link"
              className="-mx-1 h-auto rounded-sm border-0 px-1 py-0 text-sm font-medium text-foreground hover:bg-muted hover:no-underline"
              onClick={() => {
                setText(before);
                setBefore(null);
                setBySaella(false);
              }}
            >
              Undo
            </Button>
          </span>
        )}
      </InputGroupAddon>
      )}
      </InputGroup>
      {missing && (
        <p id={`${id}-missing`} role="alert" className="-mt-1 text-sm text-destructive-soft-foreground">
          Write a reply first.
        </p>
      )}
      {/* Send stays outside the box, at its right (designer 2026-12-10); Saella's draft sits inside. */}
      <div className="flex items-center justify-end gap-2">
        {onNoReply && !text.trim() && !next && (
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onNoReply}>
            <CheckIcon data-icon="inline-start" />
            No reply needed
          </Button>
        )}
        {next && (
          <Button variant="outline" size="sm" onClick={onNext}>
            Next unanswered
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        )}
        <Button size="sm" aria-busy={sending || undefined} onClick={() => send(true)}>
          {sending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
          Send
        </Button>
      </div>
    </div>
  );
}
