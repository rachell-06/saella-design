import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { socialCollections } from "@/lib/mock/social";

export function generateStaticParams() {
  return socialCollections.map((c) => ({ id: String(c.id) }));
}

// The old per-campaign builder: a post is now written in New post, the collection set as its tag.
export default function SocialNewPostRedirect({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <Go params={params} />
    </Suspense>
  );
}

async function Go({ params }: { params: Promise<{ id: string }> }): Promise<React.ReactNode> {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  redirect(`/social/new?collection=${id}`);
}
