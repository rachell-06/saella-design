"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { requestLeave } from "@/lib/leave-guard";
import { onVideoEvent } from "@/lib/mock/video-store";

// "You can leave this page; we'll tell you when it's ready" (Create › Videos): when clips or a video finish while the
// seller is on another screen, a toast says so with Open. On the video's own page the page itself changes instead.
// Mounted once in AppShell.
export function VideoJobs() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(
    () =>
      onVideoEvent((e) => {
        const href = `/create/videos/${e.id}`;
        if (pathname === href) return;
        toast(e.kind === "video-ready" ? "Your video is ready to check" : "Clips ready to check", {
          description: e.name,
          action: { label: "Open", onClick: () => requestLeave(href) && router.push(href) },
        });
      }),
    [pathname, router]
  );
  return null;
}
