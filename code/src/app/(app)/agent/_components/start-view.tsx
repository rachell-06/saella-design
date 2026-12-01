"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeftIcon, type LucideIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { SaellaHover } from "@/components/saella/saella-character";
import { SaellaIntroFlight } from "@/components/saella/saella-intro-flight";
import { SaellaMini } from "@/components/saella/saella-mini";
import { TactileHighlight } from "@/components/saella/tactile-highlight";
import { WordReel, wordReelEnd } from "@/components/saella/word-reel";
import { Button } from "@/components/ui/button";
import { AGENT_USER, PAST_TASKS } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { type PageRef, pageOf, pageQuestions } from "./page-answers";
import { AGENT_MENUS, COMMANDS, LISTS, campaigns, templates } from "./prompt-menus";

// Home of the agent, after Gemini's (designer 2026-11-30): a soft brand glow behind one large, light question, a
// rounded composer lifted off the page, and the agent's three main jobs under it (designer 2026-11-30: its functions,
// not examples), the same as its `/` commands (prompt-menus.ts). Each puts its opening words in the composer and leaves
// the caret after them; it never sends. "What I noticed" with its charts (insight-cards.tsx) is kept aside, not shown.
// `compact`: the same start in the dock beside other pages (the agent minimised), with the same jobs and suggestions
// (designer 2026-11-30): smaller question, no glow or
// suggestions, centred in the dock's height, and the composer takes focus when the dock opens.
// Beside a page that has its own questions (page-answers.ts, designer 2026-11-30, Gemini's side panel) the dock asks
// "What can I help with on <Page>?" and the pills are three questions about that page instead of the jobs: a click sends
// it and the agent answers at once (`onAsk`). Other pages keep the three jobs.

const MAIN_JOBS = ["find", "write", "campaign"].map((v) => COMMANDS.find((c) => c.value === v)!);

// After a job is picked (designer 2026-11-30): the composer shows a grey example right after its opening words (Tab
// takes it), and the three lines become that job's ready sentences, built from the workspace's own data so the user
// needn't remember names: recent searches (the task list), lists, campaigns and templates (the @ menu's). Each ends with
// a space so the caret sits after a finished mention, not inside an @ query.
const RECENT_SEARCHES = PAST_TASKS.toSorted((a, b) => a.daysAgo - b.daysAgo)
  .flatMap((g) => g.tasks.map((t) => t.title))
  .filter((t) => t.startsWith("Find "));
// A new campaign starts with a first email: follow-up templates aren't offered.
const FIRST_EMAILS = templates.filter((t) => !/^follow-up/i.test(t));
const NEXT: Record<string, { from: string; ghost: string; items: string[] }> = {
  find: {
    from: "Your recent searches",
    ghost: "that run hotels in Da Nang",
    items: RECENT_SEARCHES.slice(0, 3),
  },
  write: {
    from: "Your lists and campaigns",
    ghost: `@${LISTS[0]} `,
    items: [`Write an email to @${LISTS[0]} `, `Write an email to @${LISTS[1]} `, `Write a follow-up for @${campaigns[0]} `],
  },
  campaign: {
    from: "Your lists and templates",
    ghost: `@${LISTS[0]} with @${FIRST_EMAILS[0]} `,
    items: [
      `Set up a campaign for @${LISTS[0]} with @${FIRST_EMAILS[0]} `,
      `Set up a campaign for @${LISTS[1]} with @${FIRST_EMAILS[1]} `,
      `Set up a campaign like @${campaigns[0]} `,
    ],
  },
};

export function StartView({
  onStart,
  compact = false,
  initialText = "",
  onAsk,
}: {
  onStart: (text: string) => void;
  compact?: boolean;
  /** Text handed in by another screen (openAgent({ prompt })): fills the composer, not sent. */
  initialText?: string;
  /** The dock: a page question clicked, sent and answered at once. */
  onAsk?: (page: PageRef, key: string) => void;
}) {
  const pathname = usePathname();
  const page = compact && onAsk ? pageOf(pathname ?? "") : null;
  const [text, setText] = useState(initialText);
  const [job, setJob] = useState<string | null>(null);
  // Counts the jobs picked: Saella cheers at each (saella-character.tsx).
  const [picks, setPicks] = useState(0);
  // The intro (draft 2026-12-01): she flies in on an envelope and stays on it, hovering at her place
  // (saella-intro-flight.tsx).
  const [arrived, setArrived] = useState(false);
  const saellaRef = useRef<SVGSVGElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  // Fills the composer and puts the caret at the end, ready for the rest ("Find companies |").
  const fill = (t: string) => {
    setText(t);
    requestAnimationFrame(() => {
      const ta = composerRef.current;
      ta?.focus();
      ta?.setSelectionRange(t.length, t.length);
    });
  };
  useEffect(() => {
    if (compact) composerRef.current?.focus();
  }, [compact]);
  // Step 2's lines while they still fit what's typed: all of them on the untouched opening words, then only those that
  // start with the typed text (Perplexity); typing something else hides them. Emptying the composer goes back to step 1.
  const opener = job ? MAIN_JOBS.find((c) => c.value === job)!.insert : "";
  const typed = text.toLowerCase();
  const fits = job
    ? text === opener
      ? NEXT[job].items
      : NEXT[job].items.filter((t) => t.toLowerCase().startsWith(typed) && t.trim().length > text.trim().length)
    : [];
  const onType = (v: string) => {
    setText(v);
    if (!v.trim()) setJob(null);
  };
  const composer = (
        <ChatComposer
          busy={false}
          text={text}
          onTextChange={onType}
          onSend={(t) => onStart(t)}
          onStop={() => {}}
          placeholder={compact ? "Describe the job" : "Describe the job · / for commands, @ to mention"}
          textareaRef={composerRef}
          inline
          menus={AGENT_MENUS}
          // The picked job's example, only while its opening words are untouched.
          // Not in the narrow dock: a long example wraps and is cut there, and the suggestions sit right below anyway.
          ghost={!compact && job && text === opener ? NEXT[job].ghost : undefined}
          // Taller row: the text gets py-4 and the buttons py-2.5, so the placeholder and the buttons share one centre line.
          // The card above draws the border, shadow and focus ring.
          className="py-4"
          surfaceClassName="rounded-none border-0! bg-transparent px-2 shadow-none ring-0! [&>[data-slot=input-group-addon]]:py-2.5"
        />
  );
  const back = () => {
    setJob(null);
    fill("");
  };

  // The dock, after Gemini's side panel (designer 2026-11-30): Saella and the question in the middle, then at the
  // bottom the suggestions as pills, stacked right above the composer, which sits last. Step 1: the three jobs; step 2:
  // the picked job's suggestions (bold where they add to the typed words) and Back, as on /agent.
  if (compact)
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
          <SaellaMini size={44} aria-hidden className="saella-mini-float size-11" />
          <h2 className="text-xl font-normal text-balance tracking-title">
            {page ? `What can I help with on ${page.name}, ${AGENT_USER.name.split(" ")[0]}?` : <Greeting />}
          </h2>
        </div>
        <div className="flex flex-col gap-3 px-4 pb-4">
          {page && !job ? (
            <ul aria-label={`Ask about ${page.name}`} className="flex flex-col items-start gap-2">
              {pageQuestions(page).map((q) => (
                <li key={q.key}>
                  {/* The URL's filters are read at the click, so the answer counts what the page lists now. */}
                  <Pill onClick={() => onAsk?.({ ...page, search: window.location.search }, q.key)}>
                    <span className="text-foreground">{q.text}</span>
                  </Pill>
                </li>
              ))}
            </ul>
          ) : job ? (
            fits.length > 0 && (
              <ul aria-label={`${MAIN_JOBS.find((c) => c.value === job)!.label}: suggestions`} className="flex flex-col items-start gap-2">
                <li className="px-1 text-xs text-muted-foreground">{NEXT[job].from}</li>
                {fits.map((t) => (
                  <li key={t}>
                    <Pill icon={MAIN_JOBS.find((c) => c.value === job)!.icon} onClick={() => fill(t)}>
                      <Completion typed={text} full={t} />
                    </Pill>
                  </li>
                ))}
                {text === opener && (
                  <li>
                    <Pill icon={ArrowLeftIcon} onClick={back}>
                      Back
                    </Pill>
                  </li>
                )}
              </ul>
            )
          ) : (
            <ul aria-label="What the agent can do" className="flex flex-col items-start gap-2">
              {MAIN_JOBS.map((s) => (
                <li key={s.value}>
                  <Pill
                    icon={s.icon}
                    onClick={() => {
                      setJob(s.value);
                      fill(s.insert);
                    }}
                  >
                    <span className="text-foreground">{s.label}</span>
                  </Pill>
                </li>
              ))}
            </ul>
          )}
          <div className="overflow-hidden rounded-[1.75rem] border bg-card has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-ring">
            {composer}
          </div>
        </div>
      </div>
    );

  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto">
      {/* The glow: one soft wash of the brand colour behind the question and composer, fading to the page. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_38%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_72%)] dark:bg-[radial-gradient(ellipse_55%_45%_at_50%_38%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent_72%)]"
      />
      <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 pt-[10vh] pb-24">
        {/* Saella on her envelope, hovering over the question (draft 2026-12-01): floats, blinks, waves now and then,
            eyes on the composer while the user types, a cheer when a job is picked or she is clicked
            (saella-character.tsx, globals.css). */}
        <div className="-mb-4 flex justify-center">
          <SaellaHover
            ref={saellaRef}
            arrived={arrived}
            looking={text.length > 0}
            cheerKey={picks}
            className="-mt-5.5 h-49.5"
          />
        </div>
        <h1 className="text-center text-[2rem] leading-tight font-normal text-balance tracking-title">
          <Greeting />
        </h1>
        {/* Two looks (designer 2026-11-30). Step 1, no job yet: Gemini's lifted pill with the three jobs as lines under it.
            Step 2, a job picked: Perplexity's card, its suggestions inside under a hairline, what each adds to the typed
            words in bold. The card draws the border, shadow and focus ring. The dock shows the same, narrower. */}
        <div className="flex flex-col gap-4">
        <div
          className={cn(
            "overflow-hidden border bg-card shadow-card has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-ring",
            job ? "rounded-[1.5rem]" : "rounded-[1.75rem] border-transparent dark:border-border"
          )}
        >
          {composer}
          {job && fits.length > 0 && (
            <div className="border-t py-1.5">
              <JobNext
                job={job}
                items={fits}
                withBack={text === opener}
                typed={text}
                onPick={fill}
                onBack={back}
              />
            </div>
          )}
        </div>
        {/* Step 1: Gemini's lines, icon + job, left under the composer's + button. */}
        {!job && (
          // Gemini's home lines here (designer 2026-11-30: kept on /agent; the narrow dock uses pills).
          <ul aria-label="What the agent can do" className="flex flex-col items-start px-2">
            {MAIN_JOBS.map((s) => (
              <li key={s.value}>
                <Button
                  variant="ghost"
                  className="h-10 gap-3 rounded-full px-3 font-normal text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setJob(s.value);
                    setPicks((n) => n + 1);
                    fill(s.insert);
                  }}
                >
                  {s.icon && <s.icon aria-hidden className="text-foreground" />}
                  {s.label}
                </Button>
              </li>
            ))}
          </ul>
        )}
        </div>
      </div>
      {!arrived && <SaellaIntroFlight target={saellaRef} onDone={() => setArrived(true)} />}
    </div>
  );
}

/** One suggestion line in the composer's card: icon, then text; the whole line is the button. */
function Row({ icon: Icon, onClick, children }: { icon?: LucideIcon; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button
      variant="ghost"
      className="h-auto min-h-10 w-full justify-start gap-3 rounded-none px-5 py-2 text-left font-normal whitespace-normal text-muted-foreground hover:bg-muted/60 hover:text-muted-foreground"
      onClick={onClick}
    >
      {Icon && <Icon aria-hidden className="text-foreground" />}
      <span className="min-w-0">{children}</span>
    </Button>
  );
}

/** One suggestion as a pill (the dock, after Gemini's side panel): icon, then text; long ones wrap. */
function Pill({ icon: Icon, onClick, children }: { icon?: LucideIcon; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button
      variant="ghost"
      className="h-auto min-h-9 justify-start gap-2.5 rounded-full border bg-card px-4 py-2 text-left font-normal whitespace-normal text-muted-foreground hover:bg-primary-subtle hover:text-foreground"
      onClick={onClick}
    >
      {Icon && <Icon aria-hidden className="text-foreground" />}
      <span className="min-w-0">{children}</span>
    </Button>
  );
}

/** A suggestion with what it adds to the typed words in bold (Perplexity): the shared start is cut back to a whole word,
 *  so "Find companies " against "Find resorts in Phu Quoc" bolds "resorts in Phu Quoc". */
function Completion({ typed, full }: { typed: string; full: string }) {
  let k = 0;
  while (k < typed.length && k < full.length && typed[k] === full[k]) k++;
  if (k < typed.length) k = full.lastIndexOf(" ", k - 1) + 1;
  return (
    <>
      {full.slice(0, k)}
      <span className="font-medium text-foreground">{full.slice(k).trim()}</span>
    </>
  );
}

/** The picked job's ready sentences from the workspace's data, then Back to the three jobs. */
function JobNext({
  job,
  items,
  withBack,
  typed,
  onPick,
  onBack,
}: {
  job: string;
  items: string[];
  /** Back only while the opening words are untouched; once typing, emptying the composer goes back. */
  withBack: boolean;
  typed: string;
  onPick: (t: string) => void;
  onBack: () => void;
}) {
  const cmd = MAIN_JOBS.find((c) => c.value === job)!;
  const next = NEXT[job];
  return (
    <div className="animate-in fade-in duration-200 motion-reduce:animate-none">
      <p className="px-5 pt-1 pb-0.5 text-xs text-muted-foreground">{next.from}</p>
      <ul aria-label={`${cmd.label}: suggestions`}>
        {items.map((t) => (
          <li key={t}>
            <Row icon={cmd.icon} onClick={() => onPick(t)}>
              <Completion typed={typed} full={t} />
            </Row>
          </li>
        ))}
        {withBack && (
          <li>
            <Row icon={ArrowLeftIcon} onClick={onBack}>
              Back
            </Row>
          </li>
        )}
      </ul>
    </div>
  );
}

/** The agent's greeting (designer 2026-12-01): bold, the ask, then the promise on its own line. Its verb rolls through
 *  what the agent does and stops on "find" (WordReel, after 21st.dev's username reel); then an orange block sweeps in
 *  behind "find the leads" (TactileHighlight, after 21st.dev's tactile highlight). */
const REEL = ["email", "score", "rank", "track", "nudge", "call", "spot", "sort", "ping", "reach"];

function Greeting() {
  return (
    <span className="font-semibold">
      Tell me your target, {AGENT_USER.name.split(" ")[0]}.{" "}
      <span className="block">
        I&apos;ll{" "}
        <TactileHighlight text="find the leads" delay={wordReelEnd(REEL.length)}>
          <WordReel words={REEL} final="find" /> the leads
        </TactileHighlight>
        .
      </span>
    </span>
  );
}
