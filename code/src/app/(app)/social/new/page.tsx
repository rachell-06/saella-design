import { Suspense } from "react";
import type { Metadata } from "next";
import { ComposeScreen } from "./_components/compose-screen";

export const metadata: Metadata = { title: "New post · Saella" };

// Write once, Saella fits it to each network (designer 2026-12-04, grown from the 2026-12-03 draft). Reads ?edit=,
// ?duplicate= and ?collection=, so it renders in a Suspense boundary.
export default function NewPostPage() {
  return (
    <Suspense>
      <ComposeScreen />
    </Suspense>
  );
}
