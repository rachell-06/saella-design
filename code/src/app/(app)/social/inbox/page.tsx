import { Suspense } from "react";
import type { Metadata } from "next";
import { InboxScreen } from "./_components/inbox-screen";

export const metadata: Metadata = { title: "Inbox · Saella" };

// Comments and messages from every connected page (PRD-12 SOC-FLOW-002, designer 2026-12-04). Filters and the open
// conversation live in the URL, so it renders in a Suspense boundary.
export default function SocialInboxPage() {
  return (
    <Suspense>
      <InboxScreen />
    </Suspense>
  );
}
