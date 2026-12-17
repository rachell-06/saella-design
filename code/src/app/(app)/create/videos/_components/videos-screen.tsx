"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ClapperboardIcon, PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { DataTable, type DataTableColumn } from "@/components/saella/data-table";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatDateTime } from "@/lib/mock/campaigns";
import { useVideos } from "@/lib/mock/video-store";
import { TEMPLATES, type Video } from "@/lib/mock/videos";
import { ClipFrame, VideoBadge, videoBadge } from "./video-parts";

// Create › Videos: every AI clip the team made, newest first. A row opens the video at its step (a draft opens the
// form again). The page's one solid button is New video (PATTERNS 9.1, 9.5). `?empty=1` previews the empty page.

const NUM = { align: "end" } as const;
const ORDER = ["video-review-clips", "video-review", "video-making", "video-failed", "video-ready", "video-scheduled", "video-published", "video-draft"];

export const hrefOf = (v: Pick<Video, "id" | "status">) => (v.status === "draft" ? `/create/videos/new?draft=${v.id}` : `/create/videos/${v.id}`);

export function VideosScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const all = useVideos();
  const videos = useMemo(() => (params.get("empty") ? [] : [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt))), [all, params]);

  const columns = useMemo<DataTableColumn<Video>[]>(
    () => [
      {
        id: "video",
        header: "Video",
        accessorFn: (v) => v.name,
        cell: ({ row }) => {
          const v = row.original;
          return (
            <div className="flex items-center gap-3">
              <div className="flex w-10 shrink-0 justify-center">
                <ClipFrame format={v.format} template={v.template} look={0} className={v.format === "16:9" ? "w-10" : v.format === "1:1" ? "w-8" : "w-6"} />
              </div>
              <div className="flex min-w-0 flex-col">
                <Button asChild variant="ghost" className="h-auto justify-start border-0 p-0 font-medium hover:bg-transparent">
                  <Link href={hrefOf(v)}>
                    <span className="truncate">{v.name}</span>
                  </Link>
                </Button>
                <span className="truncate text-sm text-muted-foreground">{TEMPLATES[v.template].label}</span>
              </div>
            </div>
          );
        },
      },
      { id: "format", header: "Format", accessorFn: (v) => v.format },
      { id: "length", header: "Length", meta: NUM, accessorFn: (v) => v.length, cell: ({ row }) => `${row.original.length} s` },
      {
        id: "status",
        header: "Status",
        accessorFn: (v) => ORDER.indexOf(videoBadge(v).status),
        cell: ({ row }) => <VideoBadge video={row.original} />,
      },
      {
        id: "credits",
        header: "Credits",
        meta: NUM,
        // A draft has spent nothing yet: the cell stays empty (DESIGN.md §2 Tables). A failed one was refunded.
        accessorFn: (v) => (v.status === "draft" ? undefined : v.used),
        sortUndefined: "last",
        cell: ({ row }) => {
          const v = row.original;
          if (v.status === "draft") return null;
          if (v.refunded) return <span className="text-muted-foreground">Refunded</span>;
          return v.used.toLocaleString("en-US");
        },
      },
      {
        id: "created",
        header: "Created",
        meta: NUM,
        accessorFn: (v) => v.createdAt,
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
    ],
    []
  );

  const newVideo = (
    <Button size="sm" asChild>
      <Link href="/create/videos/new">
        <PlusIcon data-icon="inline-start" />
        New video
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Videos" description="Short AI clips for your social posts." actions={newVideo} />
      <DataTable
        label="Videos"
        countNoun="videos"
        data={videos}
        columns={columns}
        getRowId={(v) => v.id}
        onRowClick={(v) => router.push(hrefOf(v))}
        emptyState={
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ClapperboardIcon />
              </EmptyMedia>
              <EmptyTitle>No videos yet</EmptyTitle>
              <EmptyDescription>Make a short clip for your next post.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" asChild>
                <Link href="/create/videos/new">New video</Link>
              </Button>
            </EmptyContent>
          </Empty>
        }
      />
    </>
  );
}
