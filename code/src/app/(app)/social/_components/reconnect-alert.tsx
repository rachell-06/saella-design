"use client";

import Link from "next/link";
import { PlugZapIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SocialAccount } from "@/lib/mock/social";
import { accountProblem, reconnectLogin } from "./reconnect";
import { brand } from "./rules";

/**
 * One line when a connection broke (Accounts, PATTERNS.md 9.24): "Instagram is disconnected" + Connect, the same
 * words as the map and the network sheet (designer 2026-12-10, was "needs reconnecting" + Reconnect). Several logins: one line naming them, the way out is Accounts (or nothing more when already there).
 */
export function ReconnectAlert({
  accounts,
  onAccounts = false,
  canConnect = true,
}: {
  accounts: readonly SocialAccount[];
  onAccounts?: boolean;
  /** A member can't reconnect (PRD-12 BR-RULE-SOC-16): the line says who can. */
  canConnect?: boolean;
}) {
  const broken = accounts.filter((a) => accountProblem(a));
  const logins = [...new Map(broken.map((a) => [`${a.network}:${a.loginId}`, a])).values()];
  if (!logins.length) return null;
  return (
    <Alert variant="warning">
      <PlugZapIcon />
      <AlertTitle>
        {logins.length === 1
          ? `${brand(logins[0].network)} is disconnected`
          : `${logins.map((a) => brand(a.network)).join(" and ")} are disconnected`}
      </AlertTitle>
      {!canConnect && <AlertDescription>Ask a workspace admin to connect it again.</AlertDescription>}
      {canConnect && (
      <AlertAction>
        {logins.length === 1 || onAccounts ? (
          <Button variant="outline" size="sm" onClick={() => logins.forEach((a) => reconnectLogin(a))}>
            Connect
          </Button>
        ) : (
          <Button variant="outline" size="sm" asChild>
            <Link href="/social/accounts">Open Accounts</Link>
          </Button>
        )}
      </AlertAction>
      )}
    </Alert>
  );
}
