"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckIcon, CopyIcon, CornerDownRightIcon, PencilLineIcon, RotateCcwIcon, ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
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
import { ChoiceRows, SUGGEST_LIST, SUGGEST_RISE, SUGGEST_ROW } from "./choice-card";
import { FollowUpCard, GateCard, QuyNhonCard, RestCard, UnlockAsk } from "./gate-card";
import { BounceCard, MailboxCard } from "./issue-cards";
import { BatchCard, CleanCard, CompaniesCard, LeadsAsk, LeadsUnlockCard, LeadsWhoAsk } from "./leads-cards";
import { PageCard, PageFollowView } from "./page-cards";
import { PointsLine, ReplyCard, ResultCardView } from "./result-cards";
import { AGENT_MENUS } from "./prompt-menus";
import { type AltRow, type Entry, suggestions } from "./run-model";
import type { AgentRun } from "./use-agent-run";
import { WorkLog } from "./work-log";

/** The readable column the thread and the composer share (Claude, Unify: ~720px of text). */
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
// small status pills. Grok's restraint (boss feedback 2026-12-02): a question is the last sentence of the agent's words
// with its options as ↳ rows under them, a send stop is one sentence and its buttons; no card above the composer, no
// step bar. Hierarchy (PATTERNS 9.19 "Thứ bậc"): what needs the user, what the agent made (part of its message: a bold
// title, a frameless table or rows, "Open … →"), what it did (one line; its steps and sources open in the panel beside
// the chat). Answered choices are the user's plain bubble. One rhythm (designer 2026-12-02): 16px between the
// blocks of a turn, 28px between turns.
/**
 * `footer` (the composer and its note) floats over the bottom of the thread (Gemini): the thread scrolls behind it,
 * keeps room under its last message for it (its height, measured), and fades out under it (the viewport's
 * scroll-fade mask, as tall as the stack). The scroll-to-latest button sits centred just above it.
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
  // An open question's options go under the agent's latest words, the ones that asked it (an out-of-scope answer after
  // them has its own rows and leaves them where they are).
  const askId = !readOnly && s.mode === "run" && s.ask && lastSay >= 0 ? s.feed[lastSay].id : undefined;
  // The agent's latest answer keeps its icon row shown; older ones show it on hover.
  const latestId = s.feed.findLast((e) => e.t === "say" || e.t === "oos")?.id;
  // No "↳ next move" rows under the thread (designer 2026-11-27): the user asks in the composer instead. Only an
  // out-of-scope answer still lists what Saella can do (RowList below).
  return (
    <MessageScrollerProvider autoScroll>
      <MessageScroller className="relative min-h-0 flex-1 [--stack-h:0px]">
        <MessageScrollerViewport className="scroll-pb-[calc(var(--stack-h)+1rem)] [--scroll-fade-b-size:calc(var(--stack-h)+1.5rem)]">
          <MessageScrollerContent className={`${column} @container gap-4 [--foreground:var(--foreground-strong)] pt-6 pb-[calc(var(--stack-h)+2rem)]`}>
            {s.feed.map((e, i) => {
              const prev = s.feed[i - 1];
              const mine = e.t === "user" || e.t === "picked";
              const prevMine = prev?.t === "user" || prev?.t === "picked";
              // A pill right under the user's own words stays close; otherwise a change of speaker is a new turn.
              const close = e.t === "picked" && prev?.t === "user";
              const turn = i > 0 && !close && mine !== prevMine;
              // One rhythm (designer 2026-12-02, measured): 16px between the blocks of a turn (the list's gap), 28px
              // between turns, 8px between the user's words and their pick.
              return (
                <MessageScrollerItem
                  key={e.id}
                  messageId={String(e.id)}
                  scrollAnchor={mine}
                  className={cn("[content-visibility:visible]", turn && "mt-3", close && "-mt-2")}
                >
                  <EntryView
                    e={e}
                    run={run}
                    live={e.id === lastGate && !s.gate}
                    follow={e.id === followId}
                    ask={e.id === askId}
                    latest={e.id === latestId}
                    readOnly={readOnly}
                  />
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
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[calc(var(--stack-h)+2rem)] bg-linear-to-t from-(--thread-ground) from-45% via-(--thread-ground)/85 via-65% to-transparent [--thread-ground:var(--background)]"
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
 * Follow-ups under the agent's latest words (Grok's suggestions): light ↳ rows, fading up one after another once the
 * words have finished; the same rows as a question's options (choice-card ChoiceRows). Also the "what I can do
 * instead" rows under an out-of-scope answer.
 */
function FollowUps({ rows, label = "Follow-ups" }: { rows: FollowUp[]; label?: string }) {
  return (
    <section aria-label={label} className="mt-2 flex flex-col gap-2">
      {/* A small heading over the hairline list, as Mobbin's agent (designer 2026-12-02). */}
      <h3 className="text-sm font-medium">{label}</h3>
    <ul className={SUGGEST_LIST}>
      {rows.map((r, i) => {
        const inner = (
          <>
            <CornerDownRightIcon aria-hidden />
            {r.text}
          </>
        );
        return (
          <li key={r.key} className={SUGGEST_RISE} style={{ animationDelay: `${i * 90}ms` }}>
            {r.href ? (
              <Button variant="ghost" className={cn(SUGGEST_ROW, FOLLOW_TONE)} asChild>
                <Link href={r.href}>{inner}</Link>
              </Button>
            ) : (
              <Button variant="ghost" className={cn(SUGGEST_ROW, FOLLOW_TONE)} onClick={r.prefill ? () => composeInChat(r.text) : r.onClick} disabled={r.disabled}>
                {inner}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
    </section>
  );
}

/** A follow-up's words: black, as Grok's suggestions (designer 2026-12-02); only the arrow is grey. */
const FOLLOW_TONE = "text-foreground";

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

/** The **marked** runs inside a line read as plain text (designer 2026-12-02: no bold in the agent's sentences, only
 *  titles are bold, as Grok); numbers keep even figures. */
function Inline({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
    part.startsWith("**") ? (
      <span key={i} className="tabular-nums">
        {part.slice(2, -2)}
      </span>
    ) : (
      part
    )
  );
}

/**
 * The agent's words (Apollo): plain body text at full contrast, the key number or lead in **bold**, a blank line
 * between paragraphs. A paragraph whose lines start "1. ", "2. "… is a numbered list (options, steps). Sources aren't
 * cited in the sentence: the work line above it opens them (the Steps panel).
 */
function Rich({ text, tail }: { text: string; tail?: React.ReactNode }) {
  const paras = text.split("\n\n");
  return paras.map((para, k) => {
    const end = k === paras.length - 1 ? tail : null;
    const lines = para.split("\n");
    if (lines.length > 1 && lines.every((l) => /^\d+\.\s/.test(l)))
      return (
        <ol key={k} className="flex list-decimal flex-col gap-1.5 pl-5 marker:text-foreground">
          {lines.map((l, i) => (
            <li key={i} className="pl-1">
              <Inline text={l.replace(/^\d+\.\s/, "")} />
              {i === lines.length - 1 && end}
            </li>
          ))}
        </ol>
      );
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

function StreamRich({ text, count }: { text: string; count: number }) {
  if (count >= text.length) return <Rich text={text} />;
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
        <Rich text={balance(shown.slice(0, split))} tail={tail} />
      </div>
    </>
  );
}

/**
 * One say line in full, after Beautiful UI's StreamingText (MIT): the answer streams in; once it has landed, what it
 * points to, Undo, the row under it (the sources of the work it follows, then Copy, Good, Bad, Retry) and, on the
 * latest words only, the open question's options (`ask`) or the follow-ups. The row sits above the options, as in Grok.
 */
function SayBlock({
  e,
  run,
  follow,
  ask,
  latest,
}: {
  e: Extract<Entry, { t: "say" }>;
  run: AgentRun;
  follow: boolean;
  ask: boolean;
  latest: boolean;
}) {
  const count = useStream(e.text, e.at);
  const done = count >= e.text.length;
  const rows = follow && done ? nextSteps(run) : [];
  const after = "animate-in fade-in duration-300 motion-reduce:animate-none";
  return (
    <>
      <div className="flex flex-col gap-3 text-base leading-7">
        <StreamRich text={e.text} count={count} />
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
      <MessageActions text={e.text} ready={done} latest={latest && !ask} />
      {ask && done && <AskOptions run={run} />}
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

/** The small icon buttons under a message (Grok's row under an answer): muted, a faint wash on hover (the thread's grey
 *  ground), 16px icons at a lighter stroke. */
const ACTION_BTN =
  "size-7 rounded-md text-subtle-foreground hover:bg-foreground/5 hover:text-foreground aria-pressed:bg-foreground/5 aria-pressed:text-foreground dark:hover:bg-foreground/5 [&_svg]:stroke-[1.75] [&_svg:not([class*='size-'])]:size-4";
/** Shown on hover or keyboard focus within the message. */
const ON_HOVER = "opacity-0 transition-opacity duration-150 ease-standard group-hover/msg:opacity-100 focus-within:opacity-100 motion-reduce:transition-none";

/**
 * Under a message of the user's (Apollo): when it was sent, Copy, and Edit, which puts the words back in the composer to
 * change and send again. Right-aligned under the bubble, shown on hover or keyboard focus, over the gap before the next
 * turn (it takes no room of its own).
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
    <div className={cn(ON_HOVER, "absolute top-full right-0 z-[1] mt-0.5 flex h-7 items-center gap-0.5")}>
      {at !== undefined && now > 0 && <span className="mr-1 text-xs text-subtle-foreground tabular-nums">{ago(at, now)}</span>}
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
 * Under the agent's answer (Grok): the sources of the work it follows (always shown), then Copy, Good response, Bad
 * response and Retry. Shown on the latest answer; on older ones on hover or keyboard focus within the message, and then,
 * with no sources to show, over the gap under the message instead of keeping a blank line of its own. Only once the
 * words have finished streaming. A rating keeps it shown. Mock: the rating stays here, Retry isn't wired.
 */
function MessageActions({ text, ready = true, latest = false, sources }: { text: string; ready?: boolean; latest?: boolean; sources?: React.ReactNode }) {
  const [rating, setRating] = useState<"up" | "down" | null>(null);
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
    <div className={cn("-ml-1.5 flex h-7 items-center gap-1", !latest && !sources && "absolute top-full left-0 z-[1] mt-0.5", !ready && "invisible")}>
      {sources}
      <div className={cn("flex items-center gap-0.5", !latest && !rating && ON_HOVER)}>
        <Hint label="Copy">
          <Button variant="ghost" size="icon-sm" className={ACTION_BTN} aria-label="Copy" onClick={copy}>
            <CopyIcon />
          </Button>
        </Hint>
        <Hint label="Good response">
          <Button variant="ghost" size="icon-sm" className={ACTION_BTN} aria-label="Good response" aria-pressed={rating === "up"} onClick={() => rate("up")}>
            <ThumbsUpIcon className={cn(rating === "up" && "fill-current")} />
          </Button>
        </Hint>
        <Hint label="Bad response">
          <Button variant="ghost" size="icon-sm" className={ACTION_BTN} aria-label="Bad response" aria-pressed={rating === "down"} onClick={() => rate("down")}>
            <ThumbsDownIcon className={cn(rating === "down" && "fill-current")} />
          </Button>
        </Hint>
        <Hint label="Retry">
          <Button variant="ghost" size="icon-sm" className={ACTION_BTN} aria-label="Retry" onClick={() => toast("Not in this preview.")}>
            <RotateCcwIcon />
          </Button>
        </Hint>
      </div>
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
 * The user's words (Beautiful UI's chat, MIT): a right-aligned bubble with room on its left, no edge, on a light
 * neutral grey as Grok's (designer 2026-12-02; was the light primary tint), the same for typed messages and answered
 * choices.
 */
// Round like the composer (designer 2026-12-02): a pill on one line, soft corners when it wraps.
const USER_BUBBLE = "*:data-[slot=bubble-content]:rounded-[1.5rem] *:data-[slot=bubble-content]:bg-muted *:data-[slot=bubble-content]:px-4";

/** A just-arrived entry rises into place (Beautiful UI's chat: user 300ms, agent 450ms); one already there stays put. */
function useFresh(at: number | undefined) {
  const [fresh] = useState(() => at !== undefined && Date.now() - at < 1500);
  return fresh;
}
const RISE = "animate-in fade-in slide-in-from-bottom-2 ease-emphasized motion-reduce:animate-none";

function EntryView({
  e,
  run,
  live,
  follow,
  ask,
  latest,
  readOnly,
}: {
  e: Entry;
  run: AgentRun;
  live: boolean;
  follow: boolean;
  ask: boolean;
  latest: boolean;
  readOnly: boolean;
}) {
  const { s } = run;
  const fresh = useFresh((e as { at?: number }).at);
  if (e.t === "user")
    return (
      <Message align="end" className={cn("group/msg pl-16", fresh && cn(RISE, "duration-300"))}>
        <MessageContent className="relative">
          <Bubble variant="muted" className={USER_BUBBLE}>
            <BubbleContent className="text-base leading-7">
              <MentionText text={e.text} />
            </BubbleContent>
          </Bubble>
          <UserActions text={e.text} at={e.at} editable={!readOnly} />
        </MessageContent>
      </Message>
    );
  if (e.t === "picked")
    // An answered choice is the user speaking too: exactly the bubble of their typed messages, plain text, no icon (Grok,
    // designer 2026-12-02), so everything the user said reads in one colour.
    return (
      <Message align="end" className={cn("group/msg pl-16", fresh && cn(RISE, "duration-300"))}>
        <MessageContent className="relative">
          <Bubble variant="muted" className={USER_BUBBLE}>
            <BubbleContent className="text-base leading-7">
              <span className="sr-only">You chose: </span>
              {e.text}
            </BubbleContent>
          </Bubble>
          <UserActions text={e.text} at={e.at} editable={false} />
        </MessageContent>
      </Message>
    );
  let body: React.ReactNode = null;
  if (e.t === "work") body = <WorkLog e={e} s={s} onResume={run.resume} />;
  if (e.t === "card") body = <ResultCardView card={e.card} s={s} onDraft={run.draftReply} />;
  if (e.t === "reply") body = <ReplyCard s={s} onSend={run.sendReply} />;
  if (e.t === "gate") body = <GateCard s={s} outcome={e.outcome} sentNow={e.sentNow} live={live} onDecide={run.decide} />;
  if (e.t === "followup") body = <FollowUpCard s={s} day={e.day} onDecide={(yes, edit) => run.decideFollow(e.day, yes, edit)} />;
  if (e.t === "rest") body = <RestCard s={s} outcome={e.outcome} onAnswer={run.sendRest} />;
  if (e.t === "qn") body = <QuyNhonCard s={s} onAnswer={run.quyNhon} />;
  if (e.t === "bounce") body = <BounceCard s={s} outcome={e.outcome} onDecide={run.decideBounce} />;
  if (e.t === "halt") body = <MailboxCard s={s} fixed={e.fixed} onReconnect={run.reconnect} />;
  if (e.t === "companies") body = <CompaniesCard e={e} />;
  if (e.t === "batch") body = <BatchCard e={e} />;
  if (e.t === "leadsUnlock") body = <LeadsUnlockCard e={e} onDecide={(yes) => run.decideLeadsUnlock(e.id, yes)} />;
  if (e.t === "clean") body = <CleanCard e={e} onDecide={(kept) => run.decideClean(e.id, kept)} onUndo={() => run.undoClean(e.id)} />;
  if (e.t === "pageCard") body = <PageCard e={e} />;
  // What comes right after the agent's words (a send stop's buttons, a page answer's follow-ups) is held back until the
  // words have streamed in (useStream: about 4ms a character).
  const said = s.feed.findLast((x) => x.t === "say" && x.id < e.id);
  const delay = fresh && said?.t === "say" ? Math.min(2500, said.text.length * 4) + 150 : 0;
  if (e.t === "pageFollow")
    body = <PageFollowView e={e} lead={<Inline text={e.lead} />} latest={e.id === s.feed.at(-1)?.id} delay={delay} onPick={run.followPage} />;
  if (body && delay && (e.t === "gate" || e.t === "rest" || e.t === "followup"))
    body = (
      <div className="animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none" style={{ animationDelay: `${delay}ms` }}>
        {body}
      </div>
    );
  if (e.t === "closing")
    body = (
      <p className="flex items-center gap-2 text-sm text-subtle-foreground tabular-nums">
        <CheckIcon aria-hidden className="size-4 shrink-0" />
        {e.text}
      </p>
    );
  if (e.t === "oos")
    body = (
      <>
        <p className="leading-relaxed">{e.text}</p>
        <MessageActions text={e.text} latest={latest} />
        <FollowUps label="What Saella can do instead" rows={altRows(e.rows, run)} />
      </>
    );
  if (e.t === "say") body = <SayBlock e={e} run={run} follow={follow} ask={ask} latest={latest} />;
  if (!body) return null;
  return (
    <Message className={cn("group/msg", fresh && cn(RISE, "duration-450"))}>
      {/* The parts of one answer (words, the row under them, the options) sit 8px apart. */}
      <MessageContent className="relative gap-2">{body}</MessageContent>
    </Message>
  );
}

/**
 * The open question's options, under the agent's words that asked it (Grok): ↳ rows, keys 1/2, any other answer in the
 * composer ("Or tell me what you want…", run.handleText). Once picked they go, and the pick is the user's message.
 */
function AskOptions({ run }: { run: AgentRun }) {
  const { s } = run;
  // A Leads session asks which task, then who to look for (leads-cards.tsx).
  if (s.ask === "leads") return <LeadsAsk run={run} />;
  if (s.ask === "leadsWho") return <LeadsWhoAsk run={run} />;
  if (s.ask === "unlock") return <UnlockAsk s={s} onChoose={(all, label) => run.answer("unlock", all ? "all" : "kept", label)} />;
  if (s.ask !== "scope" && s.ask !== "seq") return null;
  const q = s.ask;
  const { title, options } = QUESTIONS[q];
  return <ChoiceRows label={title} options={[...options]} onPick={(o) => run.answer(q, o.value, o.title)} />;
}
