"use client";

import { useState } from "react";
import { TriangleAlertIcon, UnplugIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useCreditBalance } from "@/lib/mock/credits";
import { AGENT_USER, BOUNCES } from "@/lib/mock/agent-run";
import { ActionCard } from "./choice-card";
import { Decided, Details, ShortOfCredits, creditsCost, plural } from "./gate-card";
import { type RunState, n, recipients, restPrice } from "./run-model";

// The run's non-happy paths, after AI UX Playground's "Eight States": each one leads with the counts, says whether
// trying again helps and what happens to the credits, keeps the work, and has one way on. Never a spinner without an
// exit. Demo cases (`?demo=partial|mailbox`, lib/mock/agent-run).

/**
 * Day 1 came back with bounces (partial demo). Retry is a new send to the temporary bounces only, never to the ones
 * delivered (PRD-02 AC-EC-R-01..03); addresses that don't exist are suppressed and left out (BR-RULE-EC-15). Bounces
 * cost nothing: sending is charged per send, not per email (PRD-05), so there is nothing to refund; the retry is one
 * more send, 1 credit, all or nothing (decisions.md "Chưa chốt").
 */
export function BounceCard({ s, outcome, cost: paid, onDecide }: { s: RunState; outcome?: "retry" | "skip"; cost?: number; onDecide: (retry: boolean) => void }) {
  const balance = useCreditBalance();
  if (outcome === "retry")
    return (
      <Decided ok>
        <span>Retry the {n(BOUNCES.temporary)} temporary bounces</span> · {plural(paid ?? 0, "credit")} used
      </Decided>
    );
  if (outcome === "skip") return <Decided ok={false}>{n(BOUNCES.temporary)} temporary bounces not retried</Decided>;
  if (s.bounce !== "ask") return null;
  const total = recipients(s);
  const cost = restPrice().total;
  const short = cost > balance;
  return (
    <ActionCard
      title={
        <span className="inline-flex items-center gap-2">
          <TriangleAlertIcon aria-hidden className="size-4 shrink-0 text-warning-soft-foreground" />
          Sent to {n(total - BOUNCES.total)} of {n(total)} · {n(BOUNCES.total)} bounced
        </span>
      }
      label={`Sent to ${total - BOUNCES.total} of ${total}, ${BOUNCES.total} bounced`}
      lead={`${creditsCost(cost)} · bounces aren't charged`}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => onDecide(false)}>
            Skip
          </Button>
          <Button size="sm" disabled={short} onClick={() => onDecide(true)}>
            Retry {n(BOUNCES.temporary)}
          </Button>
        </>
      }
    >
      <Details
        rows={[
          ["Can retry", `${n(BOUNCES.temporary)} · full inbox or busy server`],
          ["Left out", `${n(BOUNCES.gone)} · the address doesn't exist`],
        ]}
      />
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </ActionCard>
  );
}

/** How long the mock reconnect takes before the send resumes. */
const RECONNECT_MS = 1200;

/**
 * The send paused on an error retrying can't fix (mailbox demo): the sender mailbox disconnected. Says where it
 * stopped, that trying again won't help, that nothing is lost, and has one action. Resuming is free: the send was
 * paid at Send now. Reconnect is a mock (backend: the sender's reconnect flow), then the send picks up where it was.
 */
export function MailboxCard({ s, fixed, onReconnect }: { s: RunState; fixed?: boolean; onReconnect: () => void }) {
  const [busy, setBusy] = useState(false);
  // run.reconnect reads the latest state itself, so the timer can hold it.
  const reconnect = () => {
    setBusy(true);
    window.setTimeout(onReconnect, RECONNECT_MS);
  };
  if (fixed)
    return (
      <Decided ok>
        <span>Mailbox reconnected</span> · sending resumed
      </Decided>
    );
  if (s.halt !== "mailbox") return null;
  const total = recipients(s);
  return (
    <ActionCard
      title="Reconnect your mailbox to continue"
      label="Needs you: reconnect your mailbox"
      lead="Resuming is free"
      footer={
        <Button size="sm" disabled={busy} onClick={reconnect}>
          {busy && <Spinner data-icon="inline-start" />}
          {busy ? "Reconnecting…" : "Reconnect mailbox"}
        </Button>
      }
    >
      <Alert variant="destructive">
        <UnplugIcon aria-hidden />
        <AlertTitle className="tabular-nums">
          Sending paused at {n(s.sent)} of {n(total)}
        </AlertTitle>
        <AlertDescription>{AGENT_USER.email} disconnected. Trying again won&apos;t help until it&apos;s reconnected.</AlertDescription>
      </Alert>
      <p className="text-sm text-pretty text-muted-foreground tabular-nums">
        Nothing is lost: the campaign, the list and the {n(total - s.sent)} still to send are kept.
      </p>
    </ActionCard>
  );
}
