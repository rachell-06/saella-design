import { toast } from "sonner";
import type { SocialAccount } from "@/lib/mock/social";
import { socialActions } from "@/lib/mock/social-store";
import { brand } from "./rules";

/** Why an account can't take posts right now, or null when it can. */
export function accountProblem(a: SocialAccount): "expired" | "lost" | null {
  if (a.login.status === "expired") return "expired";
  if (a.status === "lost") return "lost";
  return null;
}

/**
 * Reconnect an account's login (mock of the network's sign-in in a new tab): the callback lands after a moment and
 * every account on that login is live again; the page it was asked from is turned on too (New post shows a turned-off
 * page as Disconnected, designer 2026-12-09). Same everywhere: Posts' health alert, New post, Accounts.
 * `then`: what to do once it's back (a failed page is sent again, so Reconnect is its one button).
 */
export function reconnectLogin(a: SocialAccount, then?: () => void) {
  const b = brand(a.network);
  toast(`${b} opens in a new tab. This page updates itself when you finish.`);
  window.setTimeout(() => {
    socialActions.setAccounts((all) =>
      all.map((x) =>
        x.loginId === a.loginId
          ? {
              ...x,
              status: x.status === "lost" || (x.id === a.id && x.status === "disabled") ? "active" : x.status,
              login: { ...x.login, status: "active" },
              // Signing in again with every permission turns Facebook real-time updates back on (Inbox warning).
              realtime: x.realtime === false ? true : x.realtime,
            }
          : x
      )
    );
    toast.success(`${b} connected again.`);
    then?.();
  }, 1300);
}
