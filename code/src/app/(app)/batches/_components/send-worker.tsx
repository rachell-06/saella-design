"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { requestLeave } from "@/lib/leave-guard";
import {
  type ReportBatch,
  batchTitle,
  createdBatches,
  initialCreatedBatches,
  subscribeBatches,
  updateCreatedBatch,
} from "@/lib/mock/batches";
import { findTemplate } from "@/lib/mock/templates";

// The sending worker for batches sent by hand (New batch → Send). Mounted once in the app shell, so a batch keeps going
// out while the user works on other pages (it used to move only while its report was open). When one finishes, a toast
// says so on whatever page the user is on, with View report (designer 2026-12-18: a toast only, no bell entry; the
// agent's sends do the same, send-notice.tsx). No toast on that batch's own report: the page already shows it.
// Agent batches are written as sent or paused straight away (run-records.ts), so this never moves them.
// Backend: the send queue drips recipients out; the app hears "batch finished" and shows the same toast.

const TICK_MS = 1500;
const n = (x: number) => x.toLocaleString("en-US");

/** One tick of the mock worker: about 1/30 of the recipients go out, with demo rates for what came back. */
export function advanceSending(b: ReportBatch): ReportBatch {
  if (b.status !== "sending" || !b.metrics) return b;
  const sent = Math.min(b.recipients, b.sent + Math.max(1, Math.ceil(b.recipients / 30)));
  const bounces = Math.round(sent * 0.012);
  const delivered = sent - bounces;
  const opens = Math.round(delivered * 0.22);
  const clicks = Math.round(delivered * 0.03);
  return {
    ...b,
    sent,
    status: sent >= b.recipients ? "sent" : "sending",
    metrics: {
      ...b.metrics,
      delivered,
      bounces,
      opens,
      clicks,
      totalOpens: Math.round(opens * 1.3),
      totalClicks: Math.round(clicks * 1.2),
      botOpens: Math.round(opens * 0.2),
      botClicks: Math.round(clicks * 0.3),
    },
  };
}

export function BatchSendWorker() {
  const created = useSyncExternalStore(subscribeBatches, createdBatches, initialCreatedBatches);
  const sending = created.some((b) => b.status === "sending" && b.metrics);
  const router = useRouter();
  const pathname = usePathname();
  // Read at the moment a batch finishes, not when the timer started.
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!sending) return;
    const timer = window.setInterval(() => {
      for (const b of createdBatches()) {
        if (b.status !== "sending" || !b.metrics) continue;
        const next = advanceSending(b);
        updateCreatedBatch(b.id, next);
        if (next.status !== "sent") continue;
        const href = `/batches/${b.id}/report`;
        if (here.current === href) continue;
        const template = findTemplate(b.templateId)?.template.name;
        // The wizard sends to companies with no tags, to Self-upload contacts by tag (batch-wizard.tsx send()).
        const who = b.tags.length ? (next.sent === 1 ? "recipient" : "recipients") : next.sent === 1 ? "company" : "companies";
        toast.success(`Sent to ${n(next.sent)} ${who}`, {
          description: [template, batchTitle(next)].filter(Boolean).join(" · "),
          duration: 8000,
          action: { label: "View report", onClick: () => requestLeave(href) && router.push(href) },
        });
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [sending, router]);

  return null;
}
