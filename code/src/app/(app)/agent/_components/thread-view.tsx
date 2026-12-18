"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CopyIcon, PencilLineIcon, ThumbsDownIcon, ThumbsUpIcon } from "lucide-react";
import { toast } from "sonner";
import { splitMentions, mentionTokens } from "@/components/features/agent-chat/prompt-menu";
import { FileAttachment } from "@/components/features/agent-chat/file-attachment";
import { ImportDialog } from "@/components/features/import-dialog";
import { Hint } from "@/components/saella/hint";
import { SaellaAvatar } from "@/components/saella/saella-avatar";
import { AttachmentGroup } from "@/components/ui/attachment";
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
import { CHAT_START } from "@/lib/mock/agent-run";
import { type Contact, contactsHref, getContacts } from "@/lib/mock/contacts";
import { rememberUpload } from "@/lib/mock/lead-agent";
import { cn } from "@/lib/utils";
import { AGENT_MSG, ChoiceRows, PILL, PILL_ITEM, PILL_LIST, PillCue, SUGGEST_RISE, SystemRow, USER_BUBBLE } from "./choice-card";
import { briefQuestion } from "./brief";
import { NextCard, PlanCard, ReviewCard } from "./gate-card";
import { GuideCard } from "./guide-card";
import { MailboxCard } from "./issue-cards";
import { BatchCard, CleanCard, CompaniesCard, LeadsAsk, LeadsUnlockCard, LeadsWhoAsk } from "./leads-cards";
import { PageCard, PageFollowView } from "./page-cards";
import { PointsLine, UpdateView } from "./result-cards";
import { TaskPlanCard, TaskProgress, TaskReviewCard, TaskSteps, TaskThink } from "./thread-parts";
import { Inline, Rich } from "./rich-text";
import { AGENT_MENUS } from "./prompt-menus";
import { type AltRow, type Entry } from "./run-model";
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
  // Gemini spacing: a taller pill (min 56px), roomier sides, controls centred on one line. Text 15px like the bubbles;
  // the hint stays on one line (cut with …) so a long example doesn't fill the narrow dock.
  "min-h-14 px-2 [&_textarea]:py-4 [&_textarea]:text-[15px] [&_textarea]:placeholder:truncate [&_[data-slot=input-group-addon]]:self-center rounded-[1.5rem] border-border/70 bg-card/80 shadow-card backdrop-blur-md [&_button]:rounded-full";

// The conversation is the page, in the five steps of the outreach flow (PATTERNS 9.19, storyboard 2026-12-02): what the
// user sells and to whom, the agent's Plan, one review of email 1 before sending, its updates against the goal, the
// next batch. One decision at a time, one primary button; the goal tracker sits under the header once a batch is out. Apollo's colour and weight: the agent's work is folded into one
// quiet "› Searched for 7s" line (open with live notes while it runs), its reply is the hero (plain text, bold leads,
// numbered lists), and almost everything is neutral; colour is only the one primary action, the live spinner and
// small status pills. Grok's restraint (boss feedback 2026-12-02): a question is the last sentence of the agent's words
// with its options as ↳ rows under them, a send stop is one sentence and its buttons; no card above the composer, no
// step bar. One area per message, as the Grok Bot desktop app (designer 2026-12-02: "too much information at
// different levels"): an agent turn is ONE light-grey bubble on the left holding its words and what belongs to them (a
// Plan, the review, a reply draft, ↳ options) as sections under a hairline; the user's words a solid ink bubble on the
// right; a decision is the user's bubble with the button's words, and the card it decided collapses to a box in place.
// Everything else is a centred system row (the work line, an update's time); Copy and the
// ratings sit at the bubble's right on hover; a small Saella mini under the last bubble of the agent's group. One
// rhythm: 8px between the blocks of a turn, 24px between turns.
type Work = Extract<Entry, { t: "work" }>;
/** The stops that need the user's word, drawn in the bubble of the agent's words that ask for them. */
const DECISIONS: ReadonlySet<Entry["t"]> = new Set(["plan", "review", "next", "halt", "tplan", "treview", "guide"]);
/** A stop decided and drawn as a system row under the bubble (the mailbox back). A decided Plan, review or next batch
 *  stays in the bubble, collapsed to its box (gate-card DecidedBox). */
const isRow = (x: Entry) => x.t === "halt" && !!x.fixed;
/** A stop still waiting for the user's click. */
const isPending = (x: Entry) => DECISIONS.has(x.t) && !("outcome" in x && x.outcome) && !(x.t === "halt" && x.fixed);
/** The entries drawn as an agent bubble (the avatar goes under the last one of a group). */
const hasBubble = (e: Entry) => e.t === "say" || e.t === "oos" || (e.t === "update" && e.tone !== "success") || (e.t === "guide" && !!e.step);

/**
 * How the feed is drawn, so each agent turn reads words first (designer 2026-12-02): the work line, the agent's bubble,
 * then the decision. The stops right after a say are drawn inside it (`stops`); pieces of work back to back share one
 * line (`works`, on the first); `skip` holds the entries drawn elsewhere.
 */
function layout(feed: Entry[]) {
  const skip = new Set<number>();
  const stops = new Map<number, Entry[]>();
  const works = new Map<number, Work[]>();
  feed.forEach((e, i) => {
    // The reply draft is drawn in the bubble of the update it answers (UpdateView).
    if (e.t === "reply") skip.add(e.id);
    if (e.t !== "say") return;
    const after: Entry[] = [];
    for (let j = i + 1; j < feed.length && (DECISIONS.has(feed[j].t) || feed[j].t === "pageCard"); j++) {
      after.push(feed[j]);
      skip.add(feed[j].id);
    }
    stops.set(e.id, after);
  });
  let run: Work[] | null = null;
  for (const e of feed) {
    if (e.t !== "work") run = null;
    else if (run) {
      run.push(e);
      skip.add(e.id);
    } else works.set(e.id, (run = [e]));
  }
  return { skip, stops, works };
}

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
  const lay = layout(s.feed);
  // Follow-ups go under the agent's latest words only, while they are the end of the thread (the closing line and the
  // results drawn inside the words aside).
  const lastSay = s.feed.findLastIndex((e) => e.t === "say");
  const shown = s.feed.filter((e) => !lay.skip.has(e.id));
  // An open question's options go under the agent's latest words, the ones that asked it (an out-of-scope answer after
  // them has its own rows and leaves them where they are).
  const askId = !readOnly && s.mode === "run" && s.ask && lastSay >= 0 ? s.feed[lastSay].id : undefined;
  // The avatar: under the last bubble of each run of the agent's entries (until the user speaks).
  const avatars = new Set<number>();
  let lastBubble: number | undefined;
  for (const e of [...shown, null]) {
    if (!e || e.t === "user" || e.t === "picked") {
      if (lastBubble !== undefined) avatars.add(lastBubble);
      lastBubble = undefined;
    } else if (hasBubble(e)) lastBubble = e.id;
  }
  // No "↳ next move" rows under the thread (designer 2026-11-27): the user asks in the composer instead. Only an
  // out-of-scope answer still lists what Saella can do (RowList below).
  return (
    <MessageScrollerProvider autoScroll>
      <MessageScroller className="relative min-h-0 flex-1 [--stack-h:0px]">
        <MessageScrollerViewport className="scroll-pb-[calc(var(--stack-h)+1rem)] [--scroll-fade-b-size:calc(var(--stack-h)+1.5rem)]">
          <MessageScrollerContent className={`${column} @container gap-2 [--foreground:var(--foreground-strong)] pt-6 pb-[calc(var(--stack-h)+2rem)]`}>
            {/* A time row opens the conversation, as each later gap of an hour or more has one (Grok Bot, iMessage;
                designer 2026-12-02): reading back, the start of the chat has a time too. */}
            {(s.job || s.task) && shown.length > 0 && <SystemRow>{CHAT_START}</SystemRow>}
            {shown.map((e, i) => {
              const prev = shown[i - 1];
              const mine = e.t === "user" || e.t === "picked";
              const prevMine = prev?.t === "user" || prev?.t === "picked";
              // A change of speaker is a new turn (a pick right under the user's own words is the same turn).
              // An update of step 4 arrives later, on its own: it opens a turn too.
              const turn = i > 0 && (mine !== prevMine || e.t === "update");
              // One rhythm (bubbles, 2026-12-02): 8px between the blocks of a turn (the list's gap) and between the
              // user's words and their pick, 24px between turns.
              return (
                <MessageScrollerItem
                  key={e.id}
                  messageId={String(e.id)}
                  scrollAnchor={mine}
                  className={cn("[content-visibility:visible]", turn && "mt-4")}
                >
                  <EntryView
                    e={e}
                    run={run}
                    stops={lay.stops.get(e.id) ?? []}
                    works={lay.works.get(e.id)}
                    ask={e.id === askId}
                    avatar={avatars.has(e.id)}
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
export function FloatingStack({ className, children }: { className?: string; children: React.ReactNode }) {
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
 * Follow-ups in the bubble of the agent's words (Grok's suggestions): light ↳ rows, fading up one after another; the
 * same rows as a question's options (choice-card ChoiceRows). The "what I can do instead" rows of an out-of-scope
 * answer.
 */
function FollowUps({ rows, label = "Follow-ups" }: { rows: FollowUp[]; label?: string }) {
  // Grok's suggestions (designer 2026-12-02): pills on the right, above the composer, things the user could say next.
  return (
    <ul aria-label={label} className={PILL_LIST}>
      {rows.map((r, i) => (
        <li key={r.key} className={cn(PILL_ITEM, SUGGEST_RISE)} style={{ animationDelay: `${i * 90}ms` }}>
          <PillCue />
          {r.href ? (
            <Button variant="outline" className={PILL} asChild>
              <Link href={r.href}>{r.text}</Link>
            </Button>
          ) : (
            <Button variant="outline" className={PILL} onClick={r.prefill ? () => composeInChat(r.text) : r.onClick} disabled={r.disabled}>
              {r.text}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}


function altRows(rows: AltRow[], run: AgentRun, onUpload: (file?: File) => void): FollowUp[] {
  return rows.map((r, i) =>
    r.kind === "link"
      ? { key: `l${i}`, text: r.text, href: r.href }
      : r.kind === "fill"
        ? { key: `f${i}`, text: r.text, onClick: () => composeInChat(r.fill) }
        : r.kind === "upload"
          ? { key: `u${i}`, text: r.text, onClick: () => onUpload(r.file) }
        : r.kind === "ask"
          ? { key: `a${i}`, text: r.text, onClick: () => run.askPageHere({ ...r.page, search: window.location.search }, r.key) }
          : { key: `j${i}`, text: r.text, onClick: () => run.startJob(r.text), disabled: run.s.job }
  );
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

/** `rich`: a free-form answer (rich-text.tsx), with bold, headings and bullets. */
function StreamRich({ text, count, rich = false }: { text: string; count: number; rich?: boolean }) {
  if (count >= text.length) return <Rich text={text} rich={rich} />;
  const shown = text.slice(0, count);
  const split = Math.max(0, shown.length - STREAM_TAIL);
  // A **bold** run cut in half by the stream: close it for now so the markers never show.
  const balance = (t: string) => ((t.match(/\*\*/g)?.length ?? 0) % 2 ? `${t}**` : t);
  const tail = (
    <>
      <span className="blur-[1.6px] [mask-image:linear-gradient(to_right,black_20%,rgb(0_0_0/0.2))]">{shown.slice(split).replace(/[*#]/g, "")}</span>
      <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-0.5 rounded-full bg-foreground align-text-bottom" />
    </>
  );
  return (
    <>
      <span className="sr-only">{text}</span>
      <div aria-hidden className="contents">
        <Rich text={balance(shown.slice(0, split))} tail={tail} rich={rich} />
      </div>
    </>
  );
}

/**
 * One say line in full, after Beautiful UI's StreamingText (MIT), as one bubble (Grok Bot): the answer streams in; once it
 * has landed, in the same bubble, what it points to, Undo and, on the latest words only, the open question's options
 * (`ask`) or the stop it asks about (`stops`), collapsed to its box once decided. Copy and the
 * ratings sit at the bubble's right on hover, only when nothing in it asks for a click.
 */
function SayBlock({
  e,
  run,
  stops,
  ask,
  avatar,
}: {
  e: Extract<Entry, { t: "say" }>;
  run: AgentRun;
  /** The stops it asks about: in the bubble (a decided one as its box; the mailbox back as a row under it); a page
   *  answer's card too (its table, or the compact box of a long one). */
  stops: Entry[];
  ask: boolean;
  avatar: boolean;
}) {
  const count = useStream(e.text, e.at);
  const done = count >= e.text.length;
  const after = "animate-in fade-in duration-300 motion-reduce:animate-none";
  const open = stops.filter((x) => !isRow(x));
  const made = stops.filter(isRow);
  // A turn that ends in a question or a card to OK: the options or buttons follow the words, no hover actions.
  const decides = ask || open.some(isPending);
  return (
    <>
      <div className={AGENT_MSG}>
        <StreamRich text={e.text} count={count} rich={e.rich} />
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
        {done &&
          open.map((x) => (
            <div key={x.id} className="flex flex-col animate-in fade-in slide-in-from-bottom-1 duration-300 ease-emphasized empty:hidden motion-reduce:animate-none">
              <StopView e={x} run={run} />
            </div>
          ))}
        {!decides && <MessageActions text={e.text} ready={done} />}
      </div>
      {avatar && <AgentAvatar />}
      {done && made.map((x) => <StopView key={x.id} e={x} run={run} />)}
      {/* The options are things the user could say (Grok, designer 2026-12-02): pills on the user's side, under the turn. */}
      {ask && done && <AskOptions run={run} />}
    </>
  );
}

/** An out-of-scope or off-topic answer: rich text streaming in (rich-text.tsx), then what Saella can do instead. */
function OosBlock({ e, run }: { e: Extract<Entry, { t: "oos" }>; run: AgentRun }) {
  const count = useStream(e.text, e.at);
  const router = useRouter();
  // A contact list attached in the chat: the app's own Upload contacts dialog, opened with that file.
  const [upload, setUpload] = useState<{ open: boolean; file?: File; before?: ReadonlySet<Contact> }>({ open: false });
  return (
    <div className={AGENT_MSG}>
      <StreamRich text={e.text} count={count} rich />
      {count >= e.text.length && (
        <FollowUps
          label={e.rows.some((r) => r.kind === "link" && r.href === "/settings/sending") ? "What you can do" : "What Saella can do instead"}
          rows={altRows(e.rows, run, (file) => setUpload({ open: true, file, before: new Set(getContacts()) }))}
        />
      )}
      {e.rows.some((r) => r.kind === "upload") && (
        <ImportDialog
          open={upload.open}
          onOpenChange={(open) => setUpload((u) => ({ ...u, open }))}
          file={upload.file}
          onImported={() => rememberUpload(getContacts().filter((c) => !upload.before?.has(c)).map((c) => c.id))}
          onViewContacts={(tags) => router.push(contactsHref(tags))}
        />
      )}
    </div>
  );
}

/** The agent's mark under the last bubble of its group (Grok), on the bubble's left edge. */
function AgentAvatar() {
  return <SaellaAvatar variant="nav" size={24} />;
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
 * Beside the agent's answer (Grok): Copy, Good response and Bad response, icons only with tooltips, at the bubble's right
 * edge (under it, at its right, in a narrow column such as the dock). Shown on hover or keyboard focus within the
 * message; a rating keeps them shown. Only on plain answers, once the words have finished streaming. Mock: the rating
 * stays here.
 */
function MessageActions({ text, ready = true }: { text: string; ready?: boolean }) {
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
  if (!ready) return null;
  return (
    <div
      className={cn(
        "absolute bottom-0 left-full z-[1] ml-1 flex items-center gap-0.5 @max-md:top-full @max-md:right-0 @max-md:bottom-auto @max-md:left-auto @max-md:mt-0.5 @max-md:ml-0 @max-md:rounded-md @max-md:bg-background",
        !rating && ON_HOVER
      )}
    >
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
    </div>
  );
}

/** "@Name" mentions the user sent, as small chips inside their bubble (the same names the composer's `@` inserts). */
const MENTIONS = mentionTokens(AGENT_MENUS);
function MentionText({ text }: { text: string }) {
  return splitMentions(text, MENTIONS).map((r, i) =>
    r.mention ? (
      <span key={i} className="rounded-sm bg-background/20 px-1 py-px font-medium">
        {r.text}
      </span>
    ) : (
      r.text
    )
  );
}

// The user's words (Beautiful UI's chat, MIT): a right-aligned bubble with room on its left, solid ink as Grok's
// (USER_BUBBLE, boss feedback 2026-12-02), the same for typed messages and answered choices.

/** A just-arrived entry rises into place (Beautiful UI's chat: user 300ms, agent 450ms); one already there stays put. */
function useFresh(at: number | undefined) {
  const [fresh] = useState(() => at !== undefined && Date.now() - at < 1500);
  return fresh;
}
const RISE = "animate-in fade-in slide-in-from-bottom-2 ease-emphasized motion-reduce:animate-none";

/** A stop that needs the user's word (or, once decided, its one line), or a page answer's card, in the bubble. */
function StopView({ e, run }: { e: Entry; run: AgentRun }) {
  const { s } = run;
  if (e.t === "pageCard") return <PageCard e={e} />;
  if (e.t === "plan") return <PlanCard s={s} outcome={e.outcome} edit={e.edit} cost={e.cost} onApprove={() => run.approvePlan()} />;
  if (e.t === "review") return <ReviewCard s={s} batch={e.batch} outcome={e.outcome} onSend={(said) => run.sendBatch(said)} onEdit={run.editEmail} />;
  if (e.t === "next") return <NextCard s={s} outcome={e.outcome} cost={e.cost} onAnswer={(yes) => run.nextBatch(yes)} />;
  // The Getting started chat's questions (guide-card.tsx).
  if (e.t === "guide") return <GuideCard e={e} />;
  if (e.t === "halt") return <MailboxCard s={s} fixed={e.fixed} onReconnect={run.reconnect} />;
  // A task of another type: the shared Plan and Review (thread-parts.tsx).
  if (e.t === "tplan") return <TaskPlanCard e={e} open={s.task?.phase === "plan"} onStart={run.startTask} />;
  if (e.t === "treview" && s.task)
    return <TaskReviewCard e={e} exec={s.feed.find((x) => x.t === "texec" && x.snap === e.snap) as Extract<Entry, { t: "texec" }> | undefined} d={e.outcome ? (e.snap ?? s.task.draft) : s.task.draft} open={s.task.phase === "review"} onGo={run.goTask} />;
  return null;
}

function EntryView({
  e,
  run,
  stops,
  works,
  ask,
  avatar,
  readOnly,
}: {
  e: Entry;
  run: AgentRun;
  stops: Entry[];
  works?: Work[];
  ask: boolean;
  avatar: boolean;
  readOnly: boolean;
}) {
  const { s } = run;
  const fresh = useFresh((e as { at?: number }).at);
  if (e.t === "user")
    return (
      <Message align="end" className={cn("group/msg pl-16", fresh && cn(RISE, "duration-300"))}>
        <MessageContent className="relative">
          {e.files && (
            <AttachmentGroup className="max-w-full justify-end self-end">
              {e.files.map((f) => (
                <FileAttachment key={f.name} file={f} className="max-w-80" />
              ))}
            </AttachmentGroup>
          )}
          {e.text && (
            <Bubble variant="muted" className={USER_BUBBLE}>
              <BubbleContent className="text-[15px] leading-[1.6]">
                <MentionText text={e.text} />
              </BubbleContent>
            </Bubble>
          )}
          {e.text && <UserActions text={e.text} at={e.at} editable={!readOnly} />}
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
            <BubbleContent className="text-[15px] leading-[1.6]">
              <span className="sr-only">You chose: </span>
              {e.text}
            </BubbleContent>
          </Bubble>
          <UserActions text={e.text} at={e.at} editable={false} />
        </MessageContent>
      </Message>
    );
  let body: React.ReactNode = null;
  if (e.t === "work") body = <WorkLog es={works ?? [e]} s={s} onResume={run.resume} onUndo={() => run.undoSend()} />;
  if (e.t === "update") body = <UpdateView e={e} s={s} onReview={run.reviewReply} onEditReply={run.editReply} onSendReply={() => run.sendReply()} />;
  if (DECISIONS.has(e.t)) body = <StopView e={e} run={run} />;
  // A Getting started step on its own is the agent's turn: its card in the agent's bubble.
  if (e.t === "guide" && e.step) body = <div className={AGENT_MSG}>{body}</div>;
  if (e.t === "companies") body = <CompaniesCard e={e} />;
  if (e.t === "batch") body = <BatchCard e={e} />;
  if (e.t === "leadsUnlock") body = <LeadsUnlockCard e={e} onDecide={(yes) => run.decideLeadsUnlock(e.id, yes)} />;
  if (e.t === "clean") body = <CleanCard e={e} onDecide={(kept) => run.decideClean(e.id, kept)} onUndo={() => run.undoClean(e.id)} />;
  if (e.t === "pageCard") body = <PageCard e={e} />;
  if (e.t === "tthink") body = <TaskThink e={e} onResume={run.resume} />;
  if (e.t === "tsteps" && s.task) body = <TaskSteps e={e} d={e.snap ?? s.task.draft} onResume={run.resume} update={run.updateTask} />;
  if (e.t === "texec") body = <TaskProgress e={e} stopped={!!s.task?.stopped} onRetry={(item) => run.retryTask(e.id, item)} onResume={run.resume} />;
  // What comes right after the agent's words (a send stop's buttons, a page answer's follow-ups) is held back until the
  // words have streamed in (useStream: about 4ms a character).
  const said = s.feed.findLast((x) => x.t === "say" && x.id < e.id);
  const delay = fresh && said?.t === "say" ? Math.min(2500, said.text.length * 4) + 150 : 0;
  if (e.t === "pageFollow")
    body = <PageFollowView e={e} lead={<Inline text={e.lead} />} latest={e.id === s.feed.at(-1)?.id} delay={delay} onPick={run.followPage} />;
  if (body && delay && DECISIONS.has(e.t))
    body = (
      <div className="animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none" style={{ animationDelay: `${delay}ms` }}>
        {body}
      </div>
    );
  if (e.t === "oos") body = <OosBlock e={e} run={run} />;
  if (e.t === "say") body = <SayBlock e={e} run={run} stops={stops} ask={ask} avatar={avatar} />;
  if (!body) return null;
  return (
    <Message className={cn("group/msg", fresh && cn(RISE, "duration-450"))}>
      {/* The parts of one turn (a system row, the bubble, the avatar) sit 8px apart. */}
      <MessageContent className="relative gap-2">
        {body}
        {avatar && e.t !== "say" && <AgentAvatar />}
      </MessageContent>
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
  // A task's one clarifying question (a thin ask, tasks/engine.ts).
  if (s.ask === "task" && s.task?.ask) return <ChoiceRows label="Answers" options={s.task.ask} onPick={run.answerTask} />;
  if (s.ask !== "brief" || !s.brief) return null;
  // Step 1's one follow-up: who or where (brief.ts).
  const q = briefQuestion(s.brief);
  if (!q.options.length) return null;
  return <ChoiceRows label={q.label} options={q.options} onPick={(o) => run.answer("brief", o.value, o.title)} />;
}
