import { Suspense } from "react";
import type { Metadata } from "next";
import { allBatches } from "@/lib/mock/batches";
import { ReportRoute } from "../../_components/report-screen";

export const metadata: Metadata = { title: "Batch report · Saella" };

// Known ids are prerendered, so the shared sidebar's usePathname() has a value at build time (cacheComponents),
// as on /templates/[id]. Batches made this session still render on request.
export function generateStaticParams() {
  return allBatches().map((b) => ({ id: b.id }));
}

// The id is read on the client (useParams) inside Suspense, like every screen that reads the URL.
export default function BatchReportPage() {
  return (
    <Suspense>
      <ReportRoute />
    </Suspense>
  );
}
