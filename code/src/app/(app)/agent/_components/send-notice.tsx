"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { requestLeave } from "@/lib/leave-guard";
import { useAgentDock } from "@/lib/mock/agent-status";
import { campaignName, n, sentTitle } from "./run-model";
import { reportHref } from "./run-records";
import type { LiveChat } from "./use-agent-run";

// A send takes a while, so most people leave the chat (designer 2026-12-17, PATTERNS 9.10). When one finishes while its
// chat isn't on screen: a toast with View report, nothing in the bell (designer 2026-12-18: a toast only, as for batches
// sent by hand, batches/_components/send-worker.tsx). In the chat itself the
// work line says it (work-log.tsx), so nothing else does. Once per batch; Undo's window has ended by then. No dialog:
// there is nothing to decide. One per chat, mounted beside its RunClock.

/** `shown`: this chat is the one open, not a past chat or Getting started. */
export function SendNotice({ s, shown }: LiveChat & { shown: boolean }) {
  const router = useRouter();
  const onAgentPage = usePathname() === "/agent";
  const dock = useAgentDock();
  const seen = shown && (onAgentPage || dock.open);

  const last = s.feed.findLast((e) => e.t === "work" && e.sent);
  const sent = last?.t === "work" ? last.sent : undefined;
  const queued = !!sent && sent.to < sent.of && s.deferred > 0;
  const key = sent ? `${last!.id}:${queued}` : "";
  useEffect(() => {
    if (!sent || seen) return;
    const href = reportHref(s, sent.batch);
    if (!href) return;
    // Past the daily limit: what went out today, then the same item again, whole, once the rest did.
    const late = !queued && sent.to < sent.of;
    const title = sentTitle(late ? { ...sent, to: sent.of } : sent);
    const body = queued ? `The other ${n(sent.of - sent.to)} go out tomorrow: daily limit.` : campaignName(s);
    toast.success(title, {
      description: body,
      duration: 8000,
      action: { label: "View report", onClick: () => requestLeave(href) && router.push(href) },
    });
    // key stands for the send that just finished; where the user is counts at that moment only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
