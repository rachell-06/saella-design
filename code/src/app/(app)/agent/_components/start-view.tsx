"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUpLeftIcon, LinkIcon, type LucideIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import type { SentFile } from "@/components/features/agent-chat/data";
import { SaellaHover } from "@/components/saella/saella-character";
import { SaellaAvatar } from "@/components/saella/saella-avatar";
import { Button } from "@/components/ui/button";
import { AGENT_USER } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { PillCue } from "./choice-card";
import { type PageRef, pageOf, pageQuestions } from "./page-answers";
import { useOpenAgentTask } from "./open-task";
import { AGENT_MENUS } from "./prompt-menus";
import { KIND_ICON, TASK_SUGGESTIONS, pageTask } from "./tasks";
import { useComposeInChat } from "./thread-view";

// Home of the agent (designer 2026-12-04: one agent for every Saella feature): Saella waving over one big question, the
// composer under it, and one suggestion per feature under that (find buyers and email them, post on social, reply to
// the inbox, clean up leads), each with its small icon, so a new user sees what the agent can do. A click puts the
// suggestion's sentence in the composer, caret at the end; it never sends. The agent asks for anything missing later,
// in the chat. A soft brand glow sits behind it all.
// `compact`: the same start in the dock beside other pages, smaller: the question, then the examples stacked right
// above the composer, which takes focus when the dock opens.
// Beside a page that has its own questions (page-answers.ts, Gemini's side panel) the dock asks "What can I help with
// on <Page>?" and lists three questions about that page instead: a click sends it and the agent answers at once
// (`onAsk`). Beside Posts, the inbox or Leads, the page's own task leads the list (designer 2026-12-04, `pageTask`): a
// click opens /agent with its sentence in the composer.

const QUESTION = "What should Saella do for you?";
const PLACEHOLDER = "Tell Saella what to do";

/** One suggestion per feature, then a start from the user's website. Leads clean-up is left out (designer 2026-12-18):
 *  it stays the page task beside Leads, and still runs when typed. */
const EXAMPLES: { label: string; fill: string; icon?: LucideIcon }[] = [
  ...TASK_SUGGESTIONS.filter((t) => t.kind !== "leads").map((t) => ({ label: t.label, fill: t.fill, icon: KIND_ICON[t.kind] })),
  { label: "Paste my website", fill: "Read my website: https://", icon: LinkIcon },
];

export function StartView({
  onStart,
  compact = false,
  initialText = "",
  onAsk,
}: {
  onStart: (text: string, files?: SentFile[]) => void;
  compact?: boolean;
  /** Text handed in by another screen (openAgent({ prompt })): fills the composer, not sent. */
  initialText?: string;
  /** The dock: a page question clicked, sent and answered at once. */
  onAsk?: (page: PageRef, key: string) => void;
}) {
  const pathname = usePathname();
  const page = compact && onAsk ? pageOf(pathname ?? "") : null;
  // The page's own task (Posts → a post, the inbox → replies, Leads → clean-up), opened on /agent.
  const task = compact ? pageTask(pathname ?? "") : null;
  const openTask = useOpenAgentTask();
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
  // Focus the composer in the dock, and wherever words were handed in (caret after them).
  useEffect(() => {
    const ta = composerRef.current;
    if (!ta || (!compact && !initialText)) return;
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }, [compact, initialText]);
  // Words handed to the open chat (the help menu's "Ask about Saella" on /agent): into the composer, caret after them.
  useComposeInChat(fill);
  const composer = (
    <ChatComposer
      busy={false}
      text={text}
      onTextChange={setText}
      onSend={(t, files) => {
        // One of this page's questions typed out (not clicked) gets the same answer as its chip, not the outreach brief.
        const norm = (x: string) => x.trim().toLowerCase().replace(/[?.!\s]+$/, "");
        const q = page ? pageQuestions(page).find((x) => norm(x.text) === norm(t)) : undefined;
        if (page && q && !files) onAsk?.({ ...page, search: window.location.search }, q.key);
        else onStart(t, files);
      }}
      onStop={() => {}}
      placeholder={PLACEHOLDER}
      textareaRef={composerRef}
      // The dock: one row, text and buttons on one centre line. The home (designer 2026-12-18, after Futern): a box,
      // text on top, + at the bottom left, mic and send at the bottom right.
      inline={compact}
      menus={AGENT_MENUS}
      // The card around it draws the border, shadow and focus ring.
      className={compact ? "py-4" : "min-h-18 px-3 pt-4 text-base md:text-base"}
      surfaceClassName={cn(
        "rounded-none border-0! bg-transparent shadow-none ring-0!",
        compact ? "px-2 [&>[data-slot=input-group-addon]]:py-2.5" : "px-1",
      )}
    />
  );
  const examples = (
    <>
      {EXAMPLES.filter((e) => e.fill !== task?.fill).map((e) => (
        <li key={e.label}>
          <Chip cue={compact} icon={e.icon} onClick={() => pick(e.fill)}>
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
          <SaellaAvatar size={48} className="saella-face-float" />
          <h2 className="text-xl font-semibold text-balance tracking-title">
            {page ? `What can I help with on ${page.name}, ${AGENT_USER.name.split(" ")[0]}?` : QUESTION}
          </h2>
        </div>
        <div className="flex flex-col gap-3 px-4 pb-4">
          {task && (
            <ul aria-label="Task for this page" className="flex flex-col items-start gap-2">
              <li>
                <Chip cue icon={KIND_ICON[task.kind]} onClick={() => openTask(task.fill)}>
                  {task.label}
                </Chip>
              </li>
            </ul>
          )}
          {page ? (
            <ul aria-label={`Ask about ${page.name}`} className="flex flex-col items-start gap-2">
              {pageQuestions(page).map((q) => (
                <li key={q.key}>
                  {/* The URL's filters are read at the click, so the answer counts what the page lists now. */}
                  <Chip cue onClick={() => onAsk?.({ ...page, search: window.location.search }, q.key)}>
                    {q.text}
                  </Chip>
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
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 pt-[10vh] pb-24">
        {/* Saella on her envelope over the question, standing still: blinks, waves now and then, eyes on the composer
            while the user types, a cheer when an example is picked or she is clicked (saella-character.tsx). */}
        <div className="-mb-4 flex justify-center">
          <SaellaHover arrived looking={text.length > 0} cheerKey={picks} className="-mt-5.5 h-49.5" />
        </div>
        <h1 className="text-center text-[2rem] leading-tight font-medium text-balance tracking-title">{QUESTION}</h1>
        <div className="flex flex-col gap-8">
          {/* The line stays the light hairline while typing, as Futern (designer 2026-12-18): the caret shows the focus. */}
          <div className="overflow-hidden rounded-3xl border bg-card shadow-card">
            {composer}
          </div>
          {/* The examples as one straight list under the composer, its width, a hairline between rows (designer
              2026-12-18, after Futern): icon, sentence, and ↖ at the right, which puts it in the box above. */}
          <div>
            <ul aria-label="Examples" className="flex flex-col">
              {EXAMPLES.map((e) => (
                <li key={e.label} className="border-b last:border-b-0">
                  <Button
                    variant="ghost"
                    className="group/ex my-0.5 h-10 w-full justify-start gap-2.5 px-3 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent"
                    onClick={() => pick(e.fill)}
                  >
                    {e.icon && <e.icon aria-hidden className="size-4 text-subtle-foreground/60 group-hover/ex:text-foreground" />}
                    <span className="min-w-0 flex-1 truncate text-left">{e.label}</span>
                    <ArrowUpLeftIcon aria-hidden className="size-4 text-subtle-foreground/60 group-hover/ex:text-foreground" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/** One example or page question as a chip: 1px border, muted words that turn foreground on hover; long ones wrap. */
/** `cue`: the small brand ▶ at the left on hover, as the suggestions in the chat (choice-card PillCue), for the dock's
 *  stacked lists (designer 2026-12-07). */
export function Chip({ icon: Icon, onClick, children, cue = false }: { icon?: LucideIcon; onClick: () => void; children: React.ReactNode; cue?: boolean }) {
  const button = (
    <Button
      variant="ghost"
      className="h-auto min-h-8 justify-start gap-1.5 rounded-full border-border bg-card px-3.5 py-1.5 text-left text-[0.8125rem] font-normal whitespace-normal text-muted-foreground hover:bg-card hover:text-foreground"
      onClick={onClick}
    >
      {Icon && <Icon aria-hidden className="size-3.5" />}
      <span className="min-w-0">{children}</span>
    </Button>
  );
  if (!cue) return button;
  return (
    <span className="group/pill flex items-center gap-2">
      <PillCue />
      {button}
    </span>
  );
}
