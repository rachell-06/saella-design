import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { socialPosts } from "@/lib/mock/social";

export function generateStaticParams() {
  return socialPosts.map((p) => ({ id: String(p.collectionId ?? 0), postId: String(p.id) }));
}

// The old edit route: posts are edited in New post (?edit=).
export default function SocialEditPostRedirect({ params }: { params: Promise<{ id: string; postId: string }> }) {
  return (
    <Suspense>
      <Go params={params} />
    </Suspense>
  );
}

async function Go({ params }: { params: Promise<{ id: string; postId: string }> }): Promise<React.ReactNode> {
  const postId = Number((await params).postId);
  if (!Number.isInteger(postId) || postId <= 0) notFound();
  redirect(`/social/new?edit=${postId}`);
}
