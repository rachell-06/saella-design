import { Suspense } from "react";
import type { Metadata } from "next";
import { VideosScreen } from "./_components/videos-screen";

export const metadata: Metadata = { title: "Videos · Saella" };

// Create › Videos: AI clips for social posts (designer 2026-12-14, decisions.md). Reads ?empty= (preview), so it
// renders in a Suspense boundary.
export default function VideosPage() {
  return (
    <Suspense>
      <VideosScreen />
    </Suspense>
  );
}
