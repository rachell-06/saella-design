"use client";

import Link from "next/link";
import { CheckIcon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { videoActions } from "@/lib/mock/video-store";
import { msLeft, type Video } from "@/lib/mock/videos";
import { cn } from "@/lib/utils";
import { ClipFrame, VideoBadge, credits, timeLeft } from "./video-parts";
import { hrefOf } from "./videos-screen";

// Saella puts the approved clips together (free). A real % and time left, what is happening in plain words, Stop
// (asks first), and the seller may leave: a toast says when it's ready (Sora, Canva "ready in 1–2 min").

export function MakingView({ video: v, others }: { video: Video; others: readonly Video[] }) {
  const p = v.making?.progress ?? 0;
  const pct = Math.floor(p * 100);
  // What happens, in order; music and text only when the video has them.
  const phases = [
    { at: 0, label: `Joining ${v.clips.length} clips` },
    ...(v.mood !== "none" ? [{ at: 0.35, label: "Adding the music" }] : []),
    ...(v.text ? [{ at: 0.6, label: "Adding the text" }] : []),
    { at: 0.85, label: "Final check" },
  ];
  let current = 0;
  phases.forEach((x, i) => {
    if (p >= x.at) current = i;
  });
  // Other jobs that move or wait for the seller first, then the latest finished ones.
  const rank = (o: Video) => (o.status === "making" || o.status === "clips" || o.status === "review" ? 0 : 1);
  const busy = others
    .filter((o) => o.status !== "draft")
    .toSorted((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card>
        <CardHeader>
          <CardTitle>Putting your video together</CardTitle>
          <CardDescription>You can leave this page. We&apos;ll tell you when it&apos;s ready.</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-6">
          <ClipFrame format={v.format} template={v.template} look={v.clips[0]?.look ?? 0} className={cn("shrink-0", v.format === "16:9" ? "w-48" : v.format === "1:1" ? "w-32" : "w-24")} />
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {/* Not a live region: the % changes every tick. The phase line below speaks instead. */}
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-3xl font-normal tracking-display tabular-nums">{pct}%</span>
                <span className="text-sm text-muted-foreground tabular-nums">{v.making ? timeLeft(msLeft(v.making)) : ""}</span>
              </div>
              <Progress value={pct} className="h-2" aria-label="Video progress" />
            </div>
            <span className="sr-only" aria-live="polite">
              {phases[current]?.label}
            </span>
            <ol className="flex flex-col gap-2">
              {phases.map((ph, i) => (
                <li key={ph.label} className="flex items-center gap-2 text-sm">
                  {i < current ? (
                    <span className="flex size-5 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
                      <CheckIcon className="size-3" aria-hidden />
                    </span>
                  ) : i === current ? (
                    <span className="flex size-5 items-center justify-center text-brand">
                      <Spinner className="size-4" />
                    </span>
                  ) : (
                    <span aria-hidden className="flex size-5 items-center justify-center">
                      <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                    </span>
                  )}
                  <span className={cn(i > current && "text-muted-foreground", i === current && "font-medium")}>{ph.label}</span>
                </li>
              ))}
            </ol>
          </div>
        </CardContent>
        <CardFooter className="justify-between gap-3 border-t py-3">
          <span className="text-sm text-muted-foreground tabular-nums">{credits(v.used)} used</span>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm">
                Stop
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Stop making this video?</AlertDialogTitle>
                <AlertDialogDescription>Your approved clips are kept. You can put them together again.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep making</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => {
                    videoActions.stop(v.id);
                    toast("Stopped. Your clips are kept.");
                  }}
                >
                  Stop
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardFooter>
      </Card>

      {busy.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Other videos</CardTitle>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/create/videos">All</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="px-2">
            <ItemGroup>
              {busy.map((o) => (
                <Item key={o.id} size="sm" asChild className="px-2">
                  <Link href={hrefOf(o)}>
                    <ItemMedia className="w-10">
                      <ClipFrame format={o.format} template={o.template} look={0} className={o.format === "16:9" ? "w-10" : o.format === "1:1" ? "w-8" : "w-6"} />
                    </ItemMedia>
                    <ItemContent className="min-w-0 gap-1">
                      <ItemTitle className="block w-full truncate">{o.name}</ItemTitle>
                      <div>
                        <VideoBadge video={o} />
                      </div>
                    </ItemContent>
                  </Link>
                </Item>
              ))}
            </ItemGroup>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
