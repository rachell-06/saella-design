import { Suspense } from "react";
import type { Metadata } from "next";
import { InsightsScreen } from "./_components/insights-screen";

export const metadata: Metadata = { title: "Insights · Saella" };

// How posts did, per network and per page (PRD Social US-SOC-M, PATTERNS.md 9.26). Open points with the PO:
// decisions.md "Chưa chốt" › Social. Dates, network and tab live in the URL, so it renders in a Suspense boundary.
export default function SocialInsightsPage() {
  return (
    <Suspense>
      <InsightsScreen />
    </Suspense>
  );
}
