"use client";

import Link from "next/link";
import { PlugZapIcon } from "lucide-react";
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { SocialAccount } from "@/lib/mock/social";
import { accountProblem, reconnectLogin } from "./reconnect";
import { brand } from "./rules";

/**
 * One line when a page needs reconnecting (Posts and Accounts, PATTERNS.md 9.24): "Instagram needs reconnecting" +
 * Reconnect. Several logins: one line naming them, the way out is Accounts (or nothing more when already there).
 */
export function ReconnectAlert({ accounts, onAccounts = false }: { accounts: readonly SocialAccount[]; onAccounts?: boolean }) {
  const broken = accounts.filter((a) => accountProblem(a));
  const logins = [...new Map(broken.map((a) => [`${a.network}:${a.loginId}`, a])).values()];
  if (!logins.length) return null;
  return (
    <Alert variant="warning">
      <PlugZapIcon />
      <AlertTitle>
        {logins.length === 1
          ? `${brand(logins[0].network)} needs reconnecting`
          : `${logins.map((a) => brand(a.network)).join(" and ")} need reconnecting`}
      </AlertTitle>
      <AlertAction>
        {logins.length === 1 || onAccounts ? (
          <Button variant="outline" size="sm" onClick={() => logins.forEach((a) => reconnectLogin(a))}>
            Reconnect
          </Button>
        ) : (
          <Button variant="outline" size="sm" asChild>
            <Link href="/social/accounts">Open Accounts</Link>
          </Button>
        )}
      </AlertAction>
    </Alert>
  );
}
