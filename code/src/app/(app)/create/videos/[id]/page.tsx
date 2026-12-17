import { Suspense } from "react";
import type { Metadata } from "next";
import { SEEDED_VIDEOS } from "@/lib/mock/videos";
import { VideoScreen } from "../_components/video-screen";

// Known ids are prerendered, so the shared sidebar's usePathname() has a value at build time (cacheComponents).
export function generateStaticParams() {
  return SEEDED_VIDEOS.map((v) => ({ id: v.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: `${SEEDED_VIDEOS.find((v) => v.id === id)?.name ?? "Video"} · Saella` };
}

// One video, its body following its step: review clips · making · review video · ready · failed.
// `params` is awaited inside Suspense: with cacheComponents a top-level await blocks the route's shell.
export default function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VideoScreen id={id} />;
}
