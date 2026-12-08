"use client";

import { useRef, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { closeAgentDetail, useAgentDetail } from "@/lib/mock/agent-status";
import { useAgentRun } from "./agent-run-provider";
import { DetailView } from "./detail-panel";

// What the agent made, opened in full (boss 2026-12-02, PATTERNS 9.19 "Mở kết quả"): a full-screen modal over the
// whole app, the chat untouched underneath. "Open list →", "Open emails →", "Open campaign →" and "Open results →"
// open it, from /agent or from the dock on any page (no move to /agent). One at a time:
// another Open replaces what it shows. × at the top right or Esc closes it; focus is trapped inside while it is open and
// goes back to the link that opened it. Mounted once in the app shell, under the run.

/** The result modal's frame: full screen over the whole app. Shared by every modal the agent opens. */
export const RESULT_MODAL =
  "inset-0 top-0 left-0 flex h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none bg-background p-0 text-base text-foreground shadow-none ring-0 sm:max-w-none data-open:zoom-in-100 data-open:slide-in-from-bottom-2 data-closed:zoom-out-100";

export function AgentResultModal() {
  const run = useAgentRun();
  const picked = useAgentDetail();
  // Only over the live run: a past chat read in place shows no Open links into this run's objects.
  const detail = run.s.mode === "run" && !run.viewing ? picked : null;
  // Keeps the last view while the modal fades out, so it doesn't empty first.
  const [shown, setShown] = useState(detail);
  if (detail && detail !== shown) setShown(detail);
  // Radix returns focus to a DialogTrigger, and there is none here (the Open links live in the thread): keep what had
  // focus when it opened and give it back on close.
  const returnTo = useRef<HTMLElement | null>(null);
  return (
    <Dialog open={!!detail} onOpenChange={(o) => !o && closeAgentDetail()}>
      <DialogContent
        showCloseButton={false}
        tabIndex={-1}
        // The page itself takes focus, not × (its tooltip would pop up on every open); Tab goes on to ×.
        onOpenAutoFocus={(e) => {
          returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (returnTo.current?.isConnected) returnTo.current.focus();
        }}
        className={RESULT_MODAL}
      >
        {shown && <DetailView card={shown} run={run} />}
      </DialogContent>
    </Dialog>
  );
}
