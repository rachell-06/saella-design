import { Suspense } from "react";
import type { Metadata } from "next";
import { InsightsScreen } from "./_components/insights-screen";

export const metadata: Metadata = { title: "Insights · Saella" };

// Per-page numbers for Social (PRD-12 AC-SOC-M-03/04/05). Where these numbers live is still open with the PO
// (decisions.md "Chưa chốt" › Social). Filters and the period live in the URL, so it renders in a Suspense boundary.
export default function SocialInsightsPage() {
  return (
    <Suspense>
      <InsightsScreen />
    </Suspense>
  );
}
