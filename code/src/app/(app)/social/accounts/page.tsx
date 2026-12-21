import { Suspense } from "react";
import type { Metadata } from "next";
import { AccountMapScreen } from "./_components/account-map-screen";

export const metadata: Metadata = { title: "Accounts · Saella" };

// Connected pages, profiles and channels as an account map (designer 2026-12-03, live SocialConnections): workspace →
// network → who signed in → the pages posts go to. Each network's sheet holds its writing style and posting
// slots. ?state=member previews a member (no Connect), read from the URL, so it renders in a Suspense boundary.
export default function SocialAccountsPage() {
  return (
    <Suspense>
      <AccountMapScreen />
    </Suspense>
  );
}
