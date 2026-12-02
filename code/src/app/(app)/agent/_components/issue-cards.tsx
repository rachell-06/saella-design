"use client";

import { useState } from "react";
import { UnplugIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AGENT_USER } from "@/lib/mock/agent-run";
import { ActionCard } from "./choice-card";
import { type RunState, n, recipients, sentBefore } from "./run-model";

// The run's non-happy paths, after AI UX Playground's "Eight States": each one leads with the counts, says whether
// trying again helps and what happens to the credits, keeps the work, and has one way on. Never a spinner without an
// exit. Demo case `?demo=mailbox` (lib/mock/agent-run); bounces and the send limit are the agent's updates (step 4).

/** How long the mock reconnect takes before the send resumes. */
const RECONNECT_MS = 1200;

/**
 * The send paused on an error retrying can't fix (mailbox demo): the sender mailbox disconnected. Says where it
 * stopped, that trying again won't help, that nothing is lost, and has one action. Resuming is free: the send was
 * paid at Send. Reconnect is a mock (backend: the sender's reconnect flow), then the send picks up where it was.
 */
export function MailboxCard({ s, fixed, onReconnect }: { s: RunState; fixed?: boolean; onReconnect: () => void }) {
  const [busy, setBusy] = useState(false);
  // run.reconnect reads the latest state itself, so the timer can hold it.
  const reconnect = () => {
    setBusy(true);
    window.setTimeout(onReconnect, RECONNECT_MS);
  };
  // Reconnected: the card just goes (designer 2026-12-02: no confirmation rows).
  if (fixed) return null;
  if (s.halt !== "mailbox") return null;
  const total = recipients(s);
  return (
    <ActionCard
      title="Reconnect your mailbox to continue"
      label="Needs you: reconnect your mailbox"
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
          Sending paused at {n(s.sent - sentBefore(s))} of {n(total)}
        </AlertTitle>
        <AlertDescription>{AGENT_USER.email} disconnected. Trying again won&apos;t help until it&apos;s reconnected.</AlertDescription>
      </Alert>
      <p className="text-sm text-pretty text-subtle-foreground tabular-nums">
        Nothing is lost: the campaign, the list and the {n(total - (s.sent - sentBefore(s)))} still to send are kept.
      </p>
    </ActionCard>
  );
}
