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
 * every account on that login is live again. Same everywhere: Posts' health alert, New post, Accounts.
 */
export function reconnectLogin(a: SocialAccount) {
  const b = brand(a.network);
  toast(`${b} opens in a new tab. This page updates itself when you finish.`);
  window.setTimeout(() => {
    socialActions.setAccounts((all) =>
      all.map((x) =>
        x.loginId === a.loginId ? { ...x, status: x.status === "lost" ? "active" : x.status, login: { ...x.login, status: "active" } } : x
      )
    );
    toast.success(`${b} connected again.`);
  }, 1300);
}
