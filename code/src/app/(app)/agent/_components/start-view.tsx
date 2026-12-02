"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { type LucideIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { SaellaHover } from "@/components/saella/saella-character";
import { SaellaMini } from "@/components/saella/saella-mini";
import { TactileHighlight } from "@/components/saella/tactile-highlight";
import { WordReel, wordReelEnd } from "@/components/saella/word-reel";
import { Button } from "@/components/ui/button";
import { AGENT_USER } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { type PageRef, pageOf, pageQuestions } from "./page-answers";
import { AGENT_MENUS, COMMANDS, LISTS, templates } from "./prompt-menus";
import { useComposeInChat } from "./thread-view";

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

// After a job is picked: the composer shows a grey example right after its opening words (Tab takes it), built from
// the workspace's own data. No list of ready sentences under it any more (designer 2026-12-02, Grok: just the
// composer). Ends with a space so the caret sits after a finished mention, not inside an @ query.
// A new campaign starts with a first email: follow-up templates aren't offered.
const FIRST_EMAIL = templates.find((t) => !/^follow-up/i.test(t));
const GHOST: Record<string, string> = {
  find: "that run hotels in Da Nang",
  write: `@${LISTS[0]} `,
  campaign: `@${LISTS[0]} with @${FIRST_EMAIL} `,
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
  // Words handed to the open chat (the help menu's "Ask about Saella" on /agent): into the composer, caret after them.
  useComposeInChat(fill);
  const opener = job ? MAIN_JOBS.find((c) => c.value === job)!.insert : "";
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
          // Not in the narrow dock: a long example wraps and is cut there.
          ghost={!compact && job && text === opener ? GHOST[job] : undefined}
          // Taller row: the text gets py-4 and the buttons py-2.5, so the placeholder and the buttons share one centre line.
          // The card above draws the border, shadow and focus ring.
          className="py-4"
          surfaceClassName="rounded-none border-0! bg-transparent px-2 shadow-none ring-0! [&>[data-slot=input-group-addon]]:py-2.5"
        />
  );
  // The dock, after Gemini's side panel (designer 2026-11-30): Saella and the question in the middle, then at the
  // bottom the three jobs as pills, stacked right above the composer, which sits last; once a job is picked, just the
  // composer with its example (designer 2026-12-02).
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
          ) : job ? null : (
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
          <div className="overflow-hidden rounded-[1.75rem] border bg-card transition-[border-color] has-[textarea:focus-visible]:border-foreground/25">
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
        {/* Saella on her envelope over the question, standing still (designer 2026-12-02): blinks, waves now and then,
            eyes on the composer while the user types, a cheer when a job is picked or she is clicked
            (saella-character.tsx, globals.css). */}
        <div className="-mb-4 flex justify-center">
          <SaellaHover
            arrived
            looking={text.length > 0}
            cheerKey={picks}
            className="-mt-5.5 h-49.5"
          />
        </div>
        <h1 className="text-center text-[2rem] leading-tight font-normal text-balance tracking-title">
          <Greeting />
        </h1>
        {/* Two looks (designer 2026-11-30). Step 1, no job yet: Gemini's lifted pill with the three jobs as lines under it.
            Step 2, a job picked: Perplexity's card, its suggestions inside under a hairline (plain black words, grey icons, Grok
            2026-12-02). The card draws the border, shadow and focus ring. The dock shows the same, narrower. */}
        <div className="flex flex-col gap-4">
        <div
          className={cn(
            "overflow-hidden border bg-card shadow-card transition-[border-color] has-[textarea:focus-visible]:border-foreground/25",
            "rounded-[1.75rem]"
          )}
        >
          {composer}
        </div>
        {/* Step 1: Gemini's lines, icon + job, left under the composer's + button. */}
        {!job && (
          // Gemini's home lines here (designer 2026-11-30: kept on /agent; the narrow dock uses pills).
          <ul aria-label="What the agent can do" className="flex flex-col items-start px-2">
            {MAIN_JOBS.map((s) => (
              <li key={s.value}>
                <Button
                  variant="ghost"
                  className="h-10 gap-3 rounded-full px-3 font-normal text-foreground"
                  onClick={() => {
                    setJob(s.value);
                    setPicks((n) => n + 1);
                    fill(s.insert);
                  }}
                >
                  {s.icon && <s.icon aria-hidden className="text-subtle-foreground" />}
                  {s.label}
                </Button>
              </li>
            ))}
          </ul>
        )}
        </div>
      </div>
    </div>
  );
}

/** One suggestion as a pill (the dock, after Gemini's side panel): icon, then text; long ones wrap. */
function Pill({ icon: Icon, onClick, children }: { icon?: LucideIcon; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button
      variant="ghost"
      className="h-auto min-h-9 justify-start gap-2.5 rounded-full border bg-card px-4 py-2 text-left font-normal whitespace-normal text-foreground hover:bg-muted/60"
      onClick={onClick}
    >
      {Icon && <Icon aria-hidden className="text-foreground" />}
      <span className="min-w-0">{children}</span>
    </Button>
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
