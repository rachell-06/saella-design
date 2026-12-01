"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckIcon, CopyIcon, CornerDownLeftIcon, PencilLineIcon, ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { toast } from "sonner";
import { splitMentions, mentionTokens } from "@/components/features/agent-chat/prompt-menu";
import { Hint } from "@/components/saella/hint";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@/components/ui/message-scroller";
import { QUESTIONS } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { ChoiceShell } from "./choice-card";
import { SourceChips } from "./context-cards";
import { FollowUpCard, GateCard, QuyNhonCard, RestCard, UnlockAsk } from "./gate-card";
import { BounceCard, MailboxCard } from "./issue-cards";
import { BatchCard, CleanCard, CompaniesCard, LeadsAsk, LeadsUnlockCard, LeadsWhoAsk } from "./leads-cards";
import { PageCard, PageFollowView } from "./page-cards";
import { PointsLine, ReplyCard, ResultCardView } from "./result-cards";
import { AGENT_MENUS } from "./prompt-menus";
import { ASK_ORDER, type AltRow, type Entry, suggestions } from "./run-model";
import type { AgentRun } from "./use-agent-run";
import { WorkLog } from "./work-log";

/** The readable column the thread, the question card and the composer share (Claude, Unify: ~720px of text). */
export const COLUMN = "mx-auto w-full max-w-3xl px-6";

/** The same column in the dock beside other pages (~420px). */
export const DOCK_COLUMN = "w-full px-4";

/** The floating composer's surface (Gemini): a glass pill over the thread's bottom, white at 80% with a blur so the
 *  faded thread shows faintly behind it, the DS soft elevation, round buttons. Pass to ChatComposer `surfaceClassName`
 *  with `inline`. */
// rounded-[1.5rem]: a full pill at one line, like Gemini (designer 2026-11-27); the one radius outside the DS scale.
export const FLOAT_COMPOSER =
  // Gemini spacing: a taller pill (min 56px), roomier sides, 16px text, controls centred on one line.
  "min-h-14 px-2 [&_textarea]:py-4 [&_textarea]:text-base [&_[data-slot=input-group-addon]]:self-center rounded-[1.5rem] border-border/70 bg-card/80 shadow-card backdrop-blur-md [&_button]:rounded-full";

// The conversation is the page, step by step like Salesgear's copilot: the agent asks one question, does that step,
// shows what it made as a card, then asks the next. Apollo's colour and weight: the agent's work is folded into one
// quiet "› Searched for 7s" line (open with live notes while it runs), its reply is the hero (plain text, bold leads,
// numbered lists), and almost everything is neutral; colour is only the one primary action, the live spinner and
// small status pills. Hierarchy (PATTERNS 9.19 "Thứ bậc"): what needs the user (ActionCard), what the agent made
// (result cards: hairline, icon tile, one Open action), what it did (the fold). Answered choices are small neutral
// check pills on the user's side. Turns sit far apart, the parts of a turn close together.
/**
 * `footer` (the step tracker, the question card and the composer) floats over the bottom of the thread (Gemini): the
 * thread scrolls behind it, keeps room under its last message for it (its height, measured), and fades out under it
 * (the viewport's scroll-fade mask, as tall as the stack). The scroll-to-latest button sits centred just above it.
 */
export function ThreadView({
  run,
  column = COLUMN,
  footer,
  footerClassName,
  readOnly = false,
}: {
  run: AgentRun;
  column?: string;
  footer?: React.ReactNode;
  footerClassName?: string;
  /** A past chat (past-chats.ts): no follow-ups, no Edit on the user's messages. */
  readOnly?: boolean;
}) {
  const { s } = run;
  const lastGate = s.feed.findLast((e) => e.t === "gate")?.id;
  // Follow-ups go under the agent's latest words only, while they are the end of the thread (the closing line aside).
  const lastSay = s.feed.findLastIndex((e) => e.t === "say");
  const followId = !readOnly && lastSay >= 0 && s.feed.slice(lastSay + 1).every((e) => e.t === "closing") ? s.feed[lastSay].id : undefined;
  // No "↳ next move" rows under the thread (designer 2026-11-27): the user asks in the composer instead. Only an
  // out-of-scope answer still lists what Saella can do (RowList below).
  return (
    <MessageScrollerProvider autoScroll>
      <MessageScroller className="relative min-h-0 flex-1 [--stack-h:0px]">
        <MessageScrollerViewport className="scroll-pb-[calc(var(--stack-h)+1rem)] [--scroll-fade-b-size:calc(var(--stack-h)+1.5rem)]">
          <MessageScrollerContent className={`${column} @container gap-3 pt-6 pb-[calc(var(--stack-h)+2.5rem)]`}>
            {s.feed.map((e, i) => {
              const prev = s.feed[i - 1];
              const mine = e.t === "user" || e.t === "picked";
              // A new turn of the user's gets room above it; a pill right under the user's own words stays close.
              const turn = mine && i > 0 && !(e.t === "picked" && prev?.t === "user");
              // Turns sit well apart (Beautiful UI's chat: a clear gap before each new ask), the parts of a turn close.
              return (
                <MessageScrollerItem key={e.id} messageId={String(e.id)} scrollAnchor={mine} className={cn("[content-visibility:visible]", turn && "mt-8", e.t === "picked" && !turn && i > 0 && "-mt-1")}>
                  <EntryView e={e} run={run} live={e.id === lastGate && !s.gate} follow={e.id === followId} readOnly={readOnly} />
                </MessageScrollerItem>
              );
            })}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        {/* A white round button with the soft elevation, centred just above the floating stack. */}
        <MessageScrollerButton
          aria-label="Scroll to latest"
          className="z-20 size-9 rounded-full border bg-card shadow-card motion-reduce:transition-none data-[direction=end]:bottom-[calc(var(--stack-h)+0.75rem)]"
        />
        {/* A stronger fade under the floating stack (designer 2026-11-27, like Gemini): always on, from the thread's own
            ground (muted at 60% over the background, as the conversation column) to transparent, 4rem above the
            stack, so content melts away before it reaches the composer. */}
        {footer && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[calc(var(--stack-h)+4rem)] bg-linear-to-t from-(--thread-ground) from-45% via-(--thread-ground)/85 via-65% to-transparent [--thread-ground:color-mix(in_oklch,var(--muted)_60%,var(--background))]"
          />
        )}
        {footer && <FloatingStack className={cn(column, footerClassName)}>{footer}</FloatingStack>}
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

/**
 * The stack floating over the thread's bottom. Its height goes to `--stack-h` on the scroller (the thread's bottom
 * room, the fade, the ↓ button's place). The scroller only follows its content box, not that padding, so when the
 * thread was at its end (and not held on a just-sent message) it is taken to the new end here.
 */
function FloatingStack({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollToEnd } = useMessageScroller();
  useEffect(() => {
    const el = ref.current;
    const root = el?.parentElement;
    const vp = root?.querySelector<HTMLElement>("[data-slot=message-scroller-viewport]");
    if (!el || !root || !vp) return;
    let last = -1;
    const sync = () => {
      const h = Math.ceil(el.offsetHeight);
      if (h === last) return;
      const atEnd = vp.scrollHeight - vp.scrollTop - vp.clientHeight < 8;
      const anchored = !vp.querySelector<HTMLElement>("[data-message-scroller-spacer]")?.hidden;
      last = h;
      root.style.setProperty("--stack-h", `${h}px`);
      if (atEnd && !anchored) scrollToEnd({ behavior: "auto" });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollToEnd]);
  return (
    <div ref={ref} className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
      <div className={cn("flex flex-col gap-2 *:pointer-events-auto", className)}>{children}</div>
    </div>
  );
}

/** A follow-up row: a step this run takes at once, a link to the real page, or (prefill) words put in the composer to
 *  finish and send, for a question the scripted run can't act on straight away. */
type FollowUp = {
  key: string;
  text: string;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  prefill?: boolean;
};

/**
 * Follow-ups under the agent's latest words, after Beautiful UI's StreamingText (MIT): plain rows split by hairlines,
 * each with a return arrow, fading up one after another once the words have finished. Also the "what I can do instead"
 * rows under an out-of-scope answer.
 */
function FollowUps({ rows, label = "Follow-ups" }: { rows: FollowUp[]; label?: string }) {
  const cls =
    "h-auto min-h-9 w-full justify-start gap-2 rounded-md px-2 py-2 text-left font-normal whitespace-normal hover:bg-foreground/5 dark:hover:bg-foreground/5";
  return (
    <ul aria-label={label} className="-mx-2 flex flex-col">
      {rows.map((r, i) => {
        const inner = (
          <>
            <CornerDownLeftIcon className="text-muted-foreground" aria-hidden />
            {r.text}
          </>
        );
        return (
          <li
            key={r.key}
            className="border-b border-border/70 py-px animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none"
            style={{ animationDelay: `${i * 90}ms` }}
          >
            {r.href ? (
              <Button variant="ghost" className={cls} asChild>
                <Link href={r.href}>{inner}</Link>
              </Button>
            ) : (
              <Button variant="ghost" className={cls} onClick={r.prefill ? () => composeInChat(r.text) : r.onClick} disabled={r.disabled}>
                {inner}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What the run can do next from here (run-model suggestions): each one a step it takes at once. */
function nextSteps(run: AgentRun): FollowUp[] {
  return suggestions(run.s).map((x) => ({ key: x.id, text: x.text, onClick: () => run.actIfOffered(x.id) }));
}

function altRows(rows: AltRow[], run: AgentRun): FollowUp[] {
  const offered = new Set(suggestions(run.s).map((x) => x.id));
  return rows.map((r, i) => {
    if (r.kind === "link") return { key: `l${i}`, text: r.text, href: r.href };
    if (r.kind === "job") return { key: `j${i}`, text: r.text, onClick: () => run.startJob(r.text), disabled: run.s.job };
    return { key: `a${i}`, text: r.text, onClick: () => run.actIfOffered(r.id), disabled: !offered.has(r.id) };
  });
}

/** Bold runs inside a line: the key number in **bold**. */
function Inline({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
    part.startsWith("**") ? (
      <strong key={i} className="font-semibold tabular-nums">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

/**
 * The agent's words (Apollo): plain body text at full contrast, the key number or lead in **bold**, a blank line
 * between paragraphs. A paragraph whose lines start "1. ", "2. "… is a numbered list (options, steps). `cite` goes
 * right after the first sentence.
 */
function Rich({ text, tail, cite }: { text: string; tail?: React.ReactNode; cite?: React.ReactNode }) {
  const paras = text.split("\n\n");
  return paras.map((para, k) => {
    const end = k === paras.length - 1 ? tail : null;
    const lines = para.split("\n");
    if (lines.length > 1 && lines.every((l) => /^\d+\.\s/.test(l)))
      return (
        <ol key={k} className="flex list-decimal flex-col gap-1.5 pl-5 marker:text-muted-foreground">
          {lines.map((l, i) => (
            <li key={i} className="pl-1">
              <Inline text={l.replace(/^\d+\.\s/, "")} />
              {i === lines.length - 1 && end}
            </li>
          ))}
        </ol>
      );
    const stop = k === 0 && cite ? /[.!?](?=\s)/.exec(para) : null;
    if (stop) {
      const cut = stop.index + 1;
      return (
        <p key={k}>
          <Inline text={para.slice(0, cut)} />
          {cite}
          <Inline text={para.slice(cut)} />
          {end}
        </p>
      );
    }
    return (
      <p key={k}>
        <Inline text={para} />
        {end}
      </p>
    );
  });
}

/**
 * The agent's words as they arrive (Beautiful UI's StreamText, MIT): characters come in fast, like a token stream; the
 * newest few resolve out of a soft blur and a solid caret leads them. Only a message that just arrived streams; one
 * already in the thread (scrolled back to, or after coming back to the page) shows whole. Reduced motion shows it whole.
 */
const STREAM_FRESH_MS = 2000;
const STREAM_STEP = 3; // characters per tick
const STREAM_TICK = 12; // ms
const STREAM_TAIL = 6; // characters in the blurred edge
/** How many characters of `text` show now; all of them once streamed (or when not fresh). */
export function useStream(text: string, at?: number) {
  const [count, setCount] = useState(() => {
    const fresh = at !== undefined && Date.now() - at < STREAM_FRESH_MS;
    const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return fresh && !still ? 0 : text.length;
  });
  useEffect(() => {
    if (count >= text.length) return;
    const id = window.setTimeout(() => setCount((c) => Math.min(c + STREAM_STEP, text.length)), STREAM_TICK);
    return () => window.clearTimeout(id);
  }, [count, text.length]);
  return Math.min(count, text.length);
}

function StreamRich({ text, count, cite }: { text: string; count: number; cite?: React.ReactNode }) {
  if (count >= text.length) return <Rich text={text} cite={cite} />;
  const shown = text.slice(0, count);
  const split = Math.max(0, shown.length - STREAM_TAIL);
  // A **bold** run cut in half by the stream: close it for now so the markers never show.
  const balance = (t: string) => ((t.match(/\*\*/g)?.length ?? 0) % 2 ? `${t}**` : t);
  const tail = (
    <>
      <span className="blur-[1.6px] [mask-image:linear-gradient(to_right,black_20%,rgb(0_0_0/0.2))]">{shown.slice(split).replaceAll("*", "")}</span>
      <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-0.5 rounded-full bg-foreground align-text-bottom" />
    </>
  );
  return (
    <>
      <span className="sr-only">{text}</span>
      <div aria-hidden className="contents">
        <Rich text={balance(shown.slice(0, split))} tail={tail} cite={cite} />
      </div>
    </>
  );
}

/**
 * One say line in full, after Beautiful UI's StreamingText (MIT): the answer streams with its source chip in place;
 * once it has landed, what it points to, Undo, the actions row and (on the latest words only) the follow-ups.
 */
function SayBlock({ e, run, follow }: { e: Extract<Entry, { t: "say" }>; run: AgentRun; follow: boolean }) {
  const count = useStream(e.text, e.at);
  const done = count >= e.text.length;
  const rows = follow && done ? nextSteps(run) : [];
  const after = "animate-in fade-in duration-300 motion-reduce:animate-none";
  return (
    <>
      <div className="flex flex-col gap-2.5 leading-relaxed">
        <StreamRich text={e.text} count={count} cite={e.src?.length ? <SourceChips src={e.src} s={run.s} /> : undefined} />
      </div>
      {done && e.points && (
        <div className={after}>
          <PointsLine points={e.points} s={run.s} />
        </div>
      )}
      {done && e.undo && !e.undone && (
        <Button variant="link" className={cn("h-auto self-start border-0 p-0", after)} onClick={() => run.undo(e.id, e.undo!)}>
          Undo
        </Button>
      )}
      <MessageActions text={e.text} at={e.at} ready={done} />
      {rows.length > 0 && <FollowUps rows={rows} />}
    </>
  );
}

// One shared clock for "2 min ago": ticks every 30s while a thread is on screen, 0 on the server.
let clockNow = 0;
let clockTimer: number | undefined;
const clockSubs = new Set<() => void>();
function subscribeClock(cb: () => void) {
  clockSubs.add(cb);
  if (clockTimer === undefined) {
    clockNow = Date.now();
    clockTimer = window.setInterval(() => {
      clockNow = Date.now();
      clockSubs.forEach((f) => f());
    }, 30_000);
  }
  return () => {
    clockSubs.delete(cb);
    if (!clockSubs.size) {
      window.clearInterval(clockTimer);
      clockTimer = undefined;
    }
  };
}
const useNow = () => useSyncExternalStore(subscribeClock, () => clockNow, () => 0);

function ago(at: number, now: number) {
  const min = Math.floor(Math.max(0, now - at) / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  return `${h} h ago`;
}

/** The quiet line under the floating composer (Gemini's "Gemini can make mistakes"), designer 2026-11-27. */
export function ComposerNote() {
  // One line even in the dock (designer 2026-11-30).
  return <p className="truncate text-center text-xs text-muted-foreground">Can make mistakes. Asks before spending or sending.</p>;
}

/** "Edit" on a message of the user's: puts its words back in the chat's composer (the page's or the dock's). */
const COMPOSE_EVENT = "saella:agent-compose";
export const composeInChat = (text: string) => window.dispatchEvent(new CustomEvent(COMPOSE_EVENT, { detail: text }));
export function useComposeInChat(setText: (text: string) => void) {
  useEffect(() => {
    const on = (e: Event) => setText((e as CustomEvent<string>).detail);
    window.addEventListener(COMPOSE_EVENT, on);
    return () => window.removeEventListener(COMPOSE_EVENT, on);
  }, [setText]);
}

/** The small icon buttons under a message (Beautiful UI's action row, MIT): quiet until hovered, a faint wash on the
 *  thread's grey ground (the ghost hover is the ground's own grey), 14px icons at a lighter stroke. */
const ACTION_BTN =
  "size-6 rounded-md text-muted-foreground hover:bg-foreground/5 hover:text-foreground aria-pressed:bg-foreground/5 aria-pressed:text-foreground dark:hover:bg-foreground/5 [&_svg]:stroke-[1.75] [&_svg:not([class*='size-'])]:size-3.5";
const ACTION_ROW = "flex h-6 items-center gap-0.5 opacity-0 transition-opacity duration-150 ease-standard group-hover/msg:opacity-100 focus-within:opacity-100 motion-reduce:transition-none";

/**
 * Under a message of the user's (Apollo): when it was sent, Copy, and Edit, which puts the words back in the composer to
 * change and send again. Right-aligned under the bubble, shown on hover or keyboard focus, keeping its space.
 */
function UserActions({ text, at, editable }: { text: string; at?: number; editable: boolean }) {
  const now = useNow();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  };
  return (
    <div className={cn(ACTION_ROW, "-mt-1 justify-end")}>
      {at !== undefined && now > 0 && <span className="mr-1 text-xs text-muted-foreground tabular-nums">{ago(at, now)}</span>}
      <Hint label="Copy">
        <Button variant="ghost" size="icon-xs" className={ACTION_BTN} aria-label="Copy message" onClick={copy}>
          <CopyIcon />
        </Button>
      </Hint>
      {editable && (
        <Hint label="Edit">
          <Button variant="ghost" size="icon-xs" className={ACTION_BTN} aria-label="Edit message" onClick={() => composeInChat(text)}>
            <PencilLineIcon />
          </Button>
        </Hint>
      )}
    </div>
  );
}

/**
 * Under an agent text turn (Apollo, Beautiful UI's StreamingText): Copy, Good response, Bad response and when it was
 * said. Shown on hover or keyboard focus within the message, and only once the words have finished streaming; the row
 * keeps its space so nothing jumps. A rating keeps it shown. Mock only.
 */
function MessageActions({ text, at, ready = true }: { text: string; at?: number; ready?: boolean }) {
  const [rating, setRating] = useState<"up" | "down" | null>(null);
  const now = useNow();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.replace(/\*\*/g, ""));
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  };
  const rate = (r: "up" | "down") => setRating((cur) => (cur === r ? null : r));
  return (
    <div className={cn(ACTION_ROW, "-mt-1 -ml-1", rating && "opacity-100", !ready && "invisible")}>
      <Hint label="Copy">
        <Button variant="ghost" size="icon-xs" className={ACTION_BTN} aria-label="Copy" onClick={copy}>
          <CopyIcon />
        </Button>
      </Hint>
      <Hint label="Good response">
        <Button variant="ghost" size="icon-xs" className={ACTION_BTN} aria-label="Good response" aria-pressed={rating === "up"} onClick={() => rate("up")}>
          <ThumbsUpIcon className={cn(rating === "up" && "fill-current")} />
        </Button>
      </Hint>
      <Hint label="Bad response">
        <Button variant="ghost" size="icon-xs" className={ACTION_BTN} aria-label="Bad response" aria-pressed={rating === "down"} onClick={() => rate("down")}>
          <ThumbsDownIcon className={cn(rating === "down" && "fill-current")} />
        </Button>
      </Hint>
      {at !== undefined && now > 0 && <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{ago(at, now)}</span>}
    </div>
  );
}

/** "@Name" mentions the user sent, as small chips inside their bubble (the same names the composer's `@` inserts). */
const MENTIONS = mentionTokens(AGENT_MENUS);
function MentionText({ text }: { text: string }) {
  return splitMentions(text, MENTIONS).map((r, i) =>
    r.mention ? (
      <span key={i} className="rounded-sm bg-card/80 px-1 py-px font-medium">
        {r.text}
      </span>
    ) : (
      r.text
    )
  );
}

/**
 * The user's words (Beautiful UI's chat, MIT): a right-aligned bubble with room on its left, a hairline edge; Saella's
 * colour rule stays: the light primary tint, the same for typed messages and answered choices (designer 2026-11-27).
 */
const USER_BUBBLE =
  "*:data-[slot=bubble-content]:bg-[color-mix(in_srgb,var(--primary-subtle)_70%,var(--card))] *:data-[slot=bubble-content]:px-3.5 *:data-[slot=bubble-content]:ring-1 *:data-[slot=bubble-content]:ring-primary/10";

/** A just-arrived entry rises into place (Beautiful UI's chat: user 300ms, agent 450ms); one already there stays put. */
function useFresh(at: number | undefined) {
  const [fresh] = useState(() => at !== undefined && Date.now() - at < 1500);
  return fresh;
}
const RISE = "animate-in fade-in slide-in-from-bottom-2 ease-emphasized motion-reduce:animate-none";

function EntryView({ e, run, live, follow, readOnly }: { e: Entry; run: AgentRun; live: boolean; follow: boolean; readOnly: boolean }) {
  const { s } = run;
  const fresh = useFresh((e as { at?: number }).at);
  if (e.t === "user")
    return (
      <Message align="end" className={cn("group/msg pl-16", fresh && cn(RISE, "duration-300"))}>
        <MessageContent>
          <Bubble variant="muted" className={USER_BUBBLE}>
            <BubbleContent className="text-sm">
              <MentionText text={e.text} />
            </BubbleContent>
          </Bubble>
          <UserActions text={e.text} at={e.at} editable={!readOnly} />
        </MessageContent>
      </Message>
    );
  if (e.t === "picked")
    // An answered choice is the user speaking too: the same bubble as their typed messages, so everything the user said
    // reads in one colour (designer 2026-11-27), with a check to show it was a pick.
    return (
      <Message align="end" className={cn("group/msg pl-16", fresh && cn(RISE, "duration-300"))}>
        <MessageContent>
          <Bubble variant="muted" className={USER_BUBBLE}>
            <BubbleContent className="flex items-center gap-1.5 text-sm">
              <CheckIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="sr-only">You chose: </span>
              <span className="min-w-0">{e.text}</span>
            </BubbleContent>
          </Bubble>
          <UserActions text={e.text} at={e.at} editable={false} />
        </MessageContent>
      </Message>
    );
  let body: React.ReactNode = null;
  if (e.t === "work") body = <WorkLog e={e} s={s} onStop={run.stop} onResume={run.resume} />;
  if (e.t === "card") body = <ResultCardView card={e.card} s={s} onDraft={run.draftReply} />;
  if (e.t === "reply") body = <ReplyCard s={s} onSend={run.sendReply} />;
  if (e.t === "gate")
    body = <GateCard s={s} outcome={e.outcome} sentNow={e.sentNow} cost={e.cost} live={live} onDecide={run.decide} onSplit={run.setSplit} />;
  if (e.t === "followup") body = <FollowUpCard s={s} day={e.day} cost={e.cost} onDecide={(yes, edit) => run.decideFollow(e.day, yes, edit)} />;
  if (e.t === "rest") body = <RestCard s={s} outcome={e.outcome} onAnswer={run.sendRest} />;
  if (e.t === "qn") body = <QuyNhonCard s={s} onAnswer={run.quyNhon} />;
  if (e.t === "bounce") body = <BounceCard s={s} outcome={e.outcome} cost={e.cost} onDecide={run.decideBounce} />;
  if (e.t === "halt") body = <MailboxCard s={s} fixed={e.fixed} onReconnect={run.reconnect} />;
  if (e.t === "companies") body = <CompaniesCard e={e} />;
  if (e.t === "batch") body = <BatchCard e={e} />;
  if (e.t === "leadsUnlock") body = <LeadsUnlockCard e={e} onDecide={(yes) => run.decideLeadsUnlock(e.id, yes)} />;
  if (e.t === "clean") body = <CleanCard e={e} onDecide={(kept) => run.decideClean(e.id, kept)} onUndo={() => run.undoClean(e.id)} />;
  if (e.t === "pageCard") body = <PageCard e={e} />;
  if (e.t === "pageFollow") {
    // Held back until the answer before it has streamed in (useStream: about 4ms a character).
    const said = s.feed.findLast((x) => x.t === "say" && x.id < e.id);
    const delay = fresh && said?.t === "say" ? Math.min(2500, said.text.length * 4) + 150 : 0;
    body = <PageFollowView e={e} lead={<Inline text={e.lead} />} latest={e.id === s.feed.at(-1)?.id} delay={delay} onPick={run.followPage} />;
  }
  if (e.t === "closing")
    body = (
      <p className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
        <CheckIcon aria-hidden className="size-4 shrink-0" />
        {e.text}
      </p>
    );
  if (e.t === "oos")
    body = (
      <>
        <p className="leading-relaxed">{e.text}</p>
        <MessageActions text={e.text} at={e.at} />
        <FollowUps label="What Saella can do instead" rows={altRows(e.rows, run)} />
      </>
    );
  if (e.t === "say") body = <SayBlock e={e} run={run} follow={follow} />;
  if (!body) return null;
  return (
    <Message className={cn("group/msg", fresh && cn(RISE, "duration-450"))}>
      {/* The card that needs the user gets room above and below it, so it stands apart from the results. */}
      <MessageContent className="gap-2.5 has-data-[tier=action]:py-3">{body}</MessageContent>
    </Message>
  );
}

/**
 * The open question, docked right above the composer so the answer is where the eyes already are (Ami AI): numbered
 * options with one Recommended, keys 1/2, "Or write your own response" + Continue, × to answer in the composer.
 */
export function AskCard({ run }: { run: AgentRun }) {
  const { s } = run;
  if (!s.ask || s.dismissed || s.mode !== "run") return null;
  // A Leads session asks one thing: which task (leads-cards.tsx).
  if (s.ask === "leads") return <LeadsAsk run={run} />;
  if (s.ask === "leadsWho") return <LeadsWhoAsk run={run} />;
  const onOther = (text: string) => run.answerText(text, "pill");
  // The run always asks the same three, in this order: each card says where it sits ("2 / 3").
  const step = { at: ASK_ORDER.indexOf(s.ask) + 1, of: ASK_ORDER.length };
  if (s.ask === "unlock")
    return (
      <UnlockAsk key="unlock" s={s} step={step} onChoose={(all, label) => run.answer("unlock", all ? "all" : "kept", label)} onOther={onOther} />
    );
  const q = s.ask;
  const { title, options } = QUESTIONS[q];
  return (
    <ChoiceShell
      // A new question starts clean: the field empty.
      key={q}
      title={title}
      step={step}
      options={[...options]}
      onPick={(o) => run.answer(q, o.value, o.title)}
      onOther={onOther}
      className="animate-in fade-in slide-in-from-bottom-2 duration-300 ease-emphasized motion-reduce:animate-none"
    />
  );
}
