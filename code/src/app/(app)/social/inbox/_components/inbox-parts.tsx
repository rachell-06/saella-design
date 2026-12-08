"use client";

import { useRef, useState } from "react";
import { ArrowRightIcon, MessageSquareReplyIcon, SendIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { savedReplies, type SocialNetwork } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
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

/**
 * The reply box shared by Comments and Messages (PRD-12 AC-SOC-I-07/10): the fixed line naming who it answers and as
 * which page (also the box's label), the box (Enter sends, Shift+Enter a new line, never while an IME composes),
 * "Draft with Saella" that only fills the box, Saved replies at the cursor, Undo after Saella replaced the user's words,
 * and Send, the one orange button. Nothing goes out before Send.
 */
export function ReplyBox({
  id,
  label,
  placeholder = "Write a reply…",
  draft,
  onSend,
  onNext,
  extra,
}: {
  id: string;
  label: React.ReactNode;
  placeholder?: string;
  /** Saella's draft for this reply; null: no "Draft with Saella" here (spam, or past 24 hours on a message). */
  draft: string | null;
  onSend: (text: string) => void;
  /** Opens the next unanswered one, offered right after a reply. */
  onNext?: () => void;
  /** Sits between the label and the box (the Facebook tag option). */
  extra?: React.ReactNode;
}) {
  const [text, setText] = useState("");
  const [bySaella, setBySaella] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const fill = () => {
    if (draft === null) return;
    setDrafting(true);
    window.setTimeout(() => {
      if (text.trim() && !bySaella) setBefore(text);
      setText(draft);
      setBySaella(true);
      setDrafting(false);
    }, 700);
  };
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
  const send = () => {
    if (!text.trim() || sending) return;
    setSending(true);
    window.setTimeout(() => {
      onSend(text.trim());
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
      <Textarea
        ref={box}
        id={id}
        value={text}
        placeholder={placeholder}
        className="min-h-20"
        onChange={(e) => {
          setText(e.target.value);
          setBefore(null);
          if (!e.target.value.trim()) setBySaella(false);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          send();
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {draft !== null && (
          <Button variant="ai" size="sm" disabled={drafting} aria-busy={drafting || undefined} onClick={fill}>
            {drafting ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
            {bySaella ? "Draft again" : "Draft with Saella"}
          </Button>
        )}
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
        {before !== null && (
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
        )}
        {next && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={onNext}>
            Next unanswered
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        )}
        <Button size="sm" className={cn(!next && "ml-auto")} disabled={!text.trim() || sending} aria-busy={sending || undefined} onClick={send}>
          {sending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
          Send
        </Button>
      </div>
    </div>
  );
}
