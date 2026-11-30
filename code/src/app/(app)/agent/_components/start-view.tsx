"use client";

import { useEffect, useRef, useState } from "react";
import { MessageSquareReplyIcon, PenLineIcon, SearchIcon } from "lucide-react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { SaellaMini } from "@/components/saella/saella-mini";
import { Button } from "@/components/ui/button";
import { AGENT_USER } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { AGENT_MENUS } from "./prompt-menus";

// Home of the agent, after Gemini's (designer 2026-11-30): a soft brand glow behind one large, light question, a
// rounded composer lifted off the page, and three suggestion lines under it. Each suggestion puts its task in the
// composer, never sends. The first two come from the workspace's numbers (the replies that want to meet, the hotel
// intro's opens); "What I noticed" with its charts (insight-cards.tsx) is kept aside, not shown.
// `compact`: the same start in the dock beside other pages (the agent minimised): smaller question, no glow or
// suggestions, centred in the dock's height, and the composer takes focus when the dock opens.

const SUGGESTIONS = [
  {
    icon: MessageSquareReplyIcon,
    label: "Draft answers to the 12 who want to meet",
    prompt: "Draft answers to the 12 hotel buyers who replied to “Hotel buyers – first wave” and want to meet",
  },
  {
    icon: PenLineIcon,
    label: "Rewrite the hotel intro to get more opens",
    prompt: "Rewrite “Intro – ceramics catalog” for hotel buyers so more of them open it",
  },
  {
    icon: SearchIcon,
    label: "Find hotel buyers in Da Nang",
    prompt: "Find hotel purchasing managers in Da Nang and write them an intro",
  },
];

export function StartView({
  onStart,
  compact = false,
  initialText = "",
}: {
  onStart: (text: string) => void;
  compact?: boolean;
  /** Text handed in by another screen (openAgent({ prompt })): fills the composer, not sent. */
  initialText?: string;
}) {
  const [text, setText] = useState(initialText);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const fill = (t: string) => {
    setText(t);
    composerRef.current?.focus();
  };
  useEffect(() => {
    if (compact) composerRef.current?.focus();
  }, [compact]);
  const Title = compact ? "h2" : "h1";
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto">
      {/* The glow: one soft wash of the brand colour behind the question and composer, fading to the page. */}
      {!compact && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_38%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_72%)] dark:bg-[radial-gradient(ellipse_55%_45%_at_50%_38%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent_72%)]"
        />
      )}
      <div
        className={cn(
          "relative mx-auto flex w-full flex-col",
          compact ? "min-h-full justify-center gap-4 px-4 py-6" : "max-w-2xl gap-8 px-6 pt-[22vh] pb-24"
        )}
      >
        {/* Saella over the question: floats and blinks, tilts her head on hover (globals.css). Not in the dock. */}
        {!compact && (
          <div className="-mb-4 flex justify-center">
            <SaellaMini size={64} aria-hidden className="saella-mini-float size-16" />
          </div>
        )}
        <Title className={cn("text-center tracking-title", compact ? "text-lg font-medium" : "text-[2rem] leading-tight font-normal")}>
          Who should we reach today, {AGENT_USER.name.split(" ")[0]}?
        </Title>
        <div className="flex flex-col gap-4">
          <ChatComposer
            busy={false}
            text={text}
            onTextChange={setText}
            onSend={(t) => onStart(t)}
            onStop={() => {}}
            placeholder={compact ? "Describe the job" : "Describe the job · / for commands, @ to mention"}
            textareaRef={composerRef}
            inline
            menus={AGENT_MENUS}
            // Taller pill: the text gets py-4 and the buttons py-2.5, so the placeholder and the buttons share one centre line.
            className={compact ? undefined : "py-4"}
            surfaceClassName={compact ? undefined : "rounded-[1.75rem] border-transparent px-2 shadow-card dark:border-border [&>[data-slot=input-group-addon]]:py-2.5"}
          />
          {/* Gemini's suggestion lines: icon + task, left under the composer's + button. */}
          {!compact && (
            <ul aria-label="Suggestions" className="flex flex-col items-start px-2">
              {SUGGESTIONS.map((s) => (
                <li key={s.label}>
                  <Button variant="ghost" className="h-10 gap-3 rounded-full px-3 font-normal text-muted-foreground hover:text-foreground" onClick={() => fill(s.prompt)}>
                    <s.icon aria-hidden className="text-foreground" />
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
