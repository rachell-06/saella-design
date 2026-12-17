"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlertIcon, ClapperboardIcon, PencilIcon, RotateCcwIcon, Share2Icon } from "lucide-react";
import { toast } from "sonner";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { Hint } from "@/components/saella/hint";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useCreditBalance } from "@/lib/mock/credits";
import { useVideos, videoActions } from "@/lib/mock/video-store";
import type { Video } from "@/lib/mock/videos";
import { MakingView } from "./making-view";
import { PublishView } from "./publish-view";
import { ReviewClips } from "./review-clips";
import { ReviewVideo } from "./review-video";
import { VideoBadge, VideoSteps, credits, settingsLine } from "./video-parts";

// One video (Create › Videos). The page follows the video's step: Review clips (gate 1) → Making → Review video
// (gate 2) → Publish; Failed says what happened and that the credits are back. Same header and steps on each.

export function VideoScreen({ id }: { id: string }) {
  const videos = useVideos();
  const v = videos.find((x) => x.id === id);
  if (!v) return <Missing />;
  return <VideoPage key={v.id} video={v} others={videos.filter((x) => x.id !== v.id)} />;
}

function VideoPage({ video: v, others }: { video: Video; others: readonly Video[] }) {
  const router = useRouter();
  const balance = useCreditBalance();
  const [topUpNeed, setTopUpNeed] = useState<number | null>(null);

  const retry = () => {
    if (!videoActions.retry(v.id)) return setTopUpNeed(v.estimate - balance);
    toast.success("Saella is making your clips again", { description: `${credits(v.estimate)} used` });
  };

  const actions =
    v.status === "clips" ? (
      <Hint label="Start a new video from these settings">
        <Button variant="outline" size="sm" asChild>
          <Link href={`/create/videos/new?from=${v.id}`}>
            <PencilIcon data-icon="inline-start" />
            Edit settings
          </Link>
        </Button>
      </Hint>
    ) : v.status === "ready" ? (
      <>
        <Button variant="outline" size="sm" asChild>
          <Link href="/create/videos/new">New video</Link>
        </Button>
        {/* Other networks go through New post; Publish (YouTube) holds the page's solid button. */}
        <Button variant="outline" size="sm" onClick={() => router.push(`/social/new?video=${v.id}`)}>
          <Share2Icon data-icon="inline-start" />
          Use in a post
        </Button>
      </>
    ) : v.status === "failed" ? (
      <Button size="sm" onClick={retry}>
        <RotateCcwIcon data-icon="inline-start" />
        Try again · {credits(v.estimate)}
      </Button>
    ) : undefined;

  return (
    <>
      <PageHeader title={v.name} breadcrumbs={[{ label: "Videos", href: "/create/videos" }]} actions={actions}>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <VideoBadge video={v} />
          <span>{settingsLine(v)}</span>
        </div>
      </PageHeader>
      <VideoSteps status={v.status} published={!!v.youtube} />

      {v.status === "clips" && <ReviewClips video={v} />}
      {v.status === "making" && <MakingView video={v} others={others} />}
      {v.status === "review" && <ReviewVideo video={v} />}
      {v.status === "ready" && <PublishView video={v} />}
      {v.status === "failed" && (
        <div className="flex max-w-3xl flex-col gap-4 md:gap-6">
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Saella couldn&apos;t finish this video</AlertTitle>
            <AlertDescription>
              {v.failure} {v.refunded && `Your ${credits(v.estimate)} are back.`}
            </AlertDescription>
          </Alert>
          <Card>
            <CardHeader>
              <CardTitle>What you asked for</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm">{v.idea}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <TopUpDialog open={topUpNeed !== null} onOpenChange={(o) => !o && setTopUpNeed(null)} need={Math.max(0, topUpNeed ?? 0)} />
    </>
  );
}

function Missing() {
  return (
    <Empty className="py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ClapperboardIcon />
        </EmptyMedia>
        <EmptyTitle>Video not found</EmptyTitle>
        <EmptyDescription>It may have been deleted. Your other videos are in the list.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" asChild>
          <Link href="/create/videos">All videos</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
