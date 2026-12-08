import { Suspense } from "react";
import type { Metadata } from "next";
import { PostsScreen } from "./_components/posts-screen";

export const metadata: Metadata = { title: "Posts · Saella" };

// Social home: List (every post grouped by day, status chips) · Schedule (month / week calendar), designer 2026-12-07.
// The screen reads its view, filters and the open post from the URL, so it renders in a Suspense boundary.
export default function SocialPage() {
  return (
    <Suspense>
      <PostsScreen />
    </Suspense>
  );
}
