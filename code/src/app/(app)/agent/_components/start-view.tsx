"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LinkIcon, type LucideIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { SaellaHover } from "@/components/saella/saella-character";
import { SaellaMini } from "@/components/saella/saella-mini";
import { Button } from "@/components/ui/button";
import { AGENT_USER } from "@/lib/mock/agent-run";
import { type PageRef, pageOf, pageQuestions } from "./page-answers";
import { AGENT_MENUS } from "./prompt-menus";
import { useComposeInChat } from "./thread-view";

// Home of the agent (storyboard step 1 "Bắt đầu bằng một câu", designer 2026-12-02): Saella waving over one big
// question, the composer under it, and example sentences from three industries under that, so a new user sees what
// to type. A click on an example puts its sentence in the composer, caret at the end; it never sends. No filters,
// industries or codes here: the agent asks for those later, in the chat. A soft brand glow sits behind it all.
// `compact`: the same start in the dock beside other pages, smaller: the question, then the examples stacked right
// above the composer, which takes focus when the dock opens.
// Beside a page that has its own questions (page-answers.ts, Gemini's side panel) the dock asks "What can I help with
// on <Page>?" and lists three questions about that page instead: a click sends it and the agent answers at once
// (`onAsk`).

const QUESTION = "What do you sell, and who to?";
const PLACEHOLDER = "e.g. Bottled mineral water to hotels in Da Nang";

/** The examples. The first matches the demo data (tiles, hotels, Da Nang); the last starts from the user's website. */
const EXAMPLES: { label: string; fill: string; icon?: LucideIcon }[] = [
  { label: "New wall tiles to hotels in Da Nang", fill: "New wall tiles to hotels in Da Nang" },
  { label: "Turtle food to aquarium shops in Bangkok", fill: "Turtle food to aquarium shops in Bangkok" },
  { label: "Office cleaning to clinics in Singapore", fill: "Office cleaning to clinics in Singapore" },
  { label: "Paste my website", fill: "Read my website: https://", icon: LinkIcon },
];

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
  // Counts the examples picked: Saella cheers at each (saella-character.tsx).
  const [picks, setPicks] = useState(0);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  // Fills the composer and puts the caret at the end, ready for more ("Read my website: https://|").
  const fill = (t: string) => {
    setText(t);
    requestAnimationFrame(() => {
      const ta = composerRef.current;
      ta?.focus();
      ta?.setSelectionRange(t.length, t.length);
    });
  };
  const pick = (t: string) => {
    setPicks((n) => n + 1);
    fill(t);
  };
  useEffect(() => {
    if (compact) composerRef.current?.focus();
  }, [compact]);
  // Words handed to the open chat (the help menu's "Ask about Saella" on /agent): into the composer, caret after them.
  useComposeInChat(fill);
  const composer = (
    <ChatComposer
      busy={false}
      text={text}
      onTextChange={setText}
      onSend={(t) => onStart(t)}
      onStop={() => {}}
      placeholder={PLACEHOLDER}
      textareaRef={composerRef}
      inline
      menus={AGENT_MENUS}
      // Taller row: the text gets py-4 and the buttons py-2.5, so the placeholder and the buttons share one centre line.
      // The card around it draws the border, shadow and focus ring.
      className="py-4"
      surfaceClassName="rounded-none border-0! bg-transparent px-2 shadow-none ring-0! [&>[data-slot=input-group-addon]]:py-2.5"
    />
  );
  const examples = (
    <>
      {EXAMPLES.map((e) => (
        <li key={e.label}>
          <Chip icon={e.icon} onClick={() => pick(e.fill)}>
            {e.label}
          </Chip>
        </li>
      ))}
    </>
  );
  if (compact)
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
          <SaellaMini size={44} aria-hidden className="saella-mini-float size-11" />
          <h2 className="text-xl font-semibold text-balance tracking-title">
            {page ? `What can I help with on ${page.name}, ${AGENT_USER.name.split(" ")[0]}?` : QUESTION}
          </h2>
        </div>
        <div className="flex flex-col gap-3 px-4 pb-4">
          {page ? (
            <ul aria-label={`Ask about ${page.name}`} className="flex flex-col items-start gap-2">
              {pageQuestions(page).map((q) => (
                <li key={q.key}>
                  {/* The URL's filters are read at the click, so the answer counts what the page lists now. */}
                  <Chip onClick={() => onAsk?.({ ...page, search: window.location.search }, q.key)}>{q.text}</Chip>
                </li>
              ))}
            </ul>
          ) : (
            <ul aria-label="Examples" className="flex flex-col items-start gap-2">
              {examples}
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
        {/* Saella on her envelope over the question, standing still: blinks, waves now and then, eyes on the composer
            while the user types, a cheer when an example is picked or she is clicked (saella-character.tsx). */}
        <div className="-mb-4 flex justify-center">
          <SaellaHover arrived looking={text.length > 0} cheerKey={picks} className="-mt-5.5 h-49.5" />
        </div>
        <h1 className="text-center text-[2rem] leading-tight font-semibold text-balance tracking-title">{QUESTION}</h1>
        <div className="flex flex-col gap-4">
          <div className="overflow-hidden rounded-[1.75rem] border bg-card shadow-card transition-[border-color] has-[textarea:focus-visible]:border-foreground/25">
            {composer}
          </div>
          <ul aria-label="Examples" className="flex flex-wrap justify-center gap-2">
            {examples}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** One example or page question as a chip: 1px border, muted words that turn foreground on hover; long ones wrap. */
function Chip({ icon: Icon, onClick, children }: { icon?: LucideIcon; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button
      variant="ghost"
      className="h-auto min-h-8 justify-start gap-1.5 rounded-full border-border bg-card px-3.5 py-1.5 text-left text-[0.8125rem] font-normal whitespace-normal text-muted-foreground hover:bg-card hover:text-foreground"
      onClick={onClick}
    >
      {Icon && <Icon aria-hidden className="size-3.5" />}
      <span className="min-w-0">{children}</span>
    </Button>
  );
}
