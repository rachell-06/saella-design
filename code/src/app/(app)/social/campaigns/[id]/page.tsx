import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { socialCollections } from "@/lib/mock/social";

export function generateStaticParams() {
  return socialCollections.map((c) => ({ id: String(c.id) }));
}

// Collections (the live app's social "campaigns") have no page of their own: an old link lands on Posts › Collections
// with that collection's card open (designer 2026-12-08).
export default function SocialCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <Go params={params} />
    </Suspense>
  );
}

async function Go({ params }: { params: Promise<{ id: string }> }): Promise<React.ReactNode> {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  redirect(`/social?view=collections&open=${id}`);
}
