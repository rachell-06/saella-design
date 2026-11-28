"use client";

import { useEffect, useRef, useState } from "react";
import { ChatComposer } from "@/components/features/agent-chat/chat-composer";
import { AGENT_USER } from "@/lib/mock/agent-run";
import { cn } from "@/lib/utils";
import { InsightCards } from "./insight-cards";
import { AGENT_MENUS } from "./prompt-menus";

// Home of the agent, as calm as Gemini's and Claude's (Mobbin): one question, one composer. No suggestion lines
// (designer 2026-11-27): "/" in the composer offers the tasks, and the insights below carry the data-led ones. Saella keeps its own font and colours (DESIGN.md beats references): no glow, orange only on Send.
// `compact`: the same start in the dock beside other pages (the agent minimised): smaller question, centred in the
// dock's height, and the composer takes focus when the dock opens.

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
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div
        className={cn(
          "mx-auto flex w-full flex-col",
          compact ? "min-h-full justify-center gap-4 px-4 py-6" : "max-w-2xl gap-6 px-6 pt-[24vh] pb-24"
        )}
      >
        <Title className={cn("text-center font-medium tracking-title", compact ? "text-lg" : "text-2xl")}>
          Who should we reach today, {AGENT_USER.name.split(" ")[0]}?
        </Title>
        <div className="flex flex-col gap-3">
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
          />
        </div>
        {/* What the workspace's numbers show, each with one task for the composer (not in the narrow dock). */}
        {!compact && <InsightCards onAsk={fill} />}
      </div>
    </div>
  );
}
