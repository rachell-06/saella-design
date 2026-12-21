"use client";

import { CoffeeIcon, FlameIcon, LightbulbIcon, PlayIcon, TagIcon } from "lucide-react";
import { StatusBadge, type VideoBadgeStatus } from "@/components/saella/status-badge";
import { Stepper } from "@/components/saella/stepper";
import { cn } from "@/lib/utils";
import { QUALITY_LABEL, TEMPLATES, type TemplateId, type Video, type VideoFormat, type VideoStatus } from "@/lib/mock/videos";

// Pieces shared by the Videos list, New video and one video's page (Create › Videos, decisions.md 2026-12-14).

/** The whole job at a glance (InVideo's Upload → Describe → Review → Export): the same four steps on every screen. */
const STEPS = [
  { id: "describe", label: "Describe" },
  { id: "clips", label: "Review clips" },
  { id: "video", label: "Review video" },
  { id: "publish", label: "Publish" },
];
const STEP_OF: Record<VideoStatus, number> = { draft: 0, clips: 1, failed: 1, making: 2, review: 2, ready: 3 };

/** `published`: the last step is done too (every step ticked). */
export function VideoSteps({ status, summary, published }: { status: VideoStatus; summary?: string; published?: boolean }) {
  const current = published ? STEPS.length : STEP_OF[status];
  const steps = STEPS.map((s, i) => (i === 0 && summary && current > 0 ? { ...s, summary } : s));
  return <Stepper steps={steps} current={current} className="mx-auto w-full max-w-3xl" />;
}

/** Ratio box for a format, as a Tailwind aspect class. */
export const ASPECT: Record<VideoFormat, string> = { "9:16": "aspect-[9/16]", "1:1": "aspect-square", "16:9": "aspect-video" };

// Mock stills: no footage exists, so a tint per shot and the template's icon stand in (tints as the Social avatars).
const LOOKS = ["bg-chart-1/15 text-chart-1", "bg-chart-2/15 text-chart-2", "bg-chart-3/15 text-chart-3", "bg-chart-4/15 text-chart-4", "bg-chart-6/15 text-chart-6"];
const ICON: Record<TemplateId, typeof CoffeeIcon> = { showcase: CoffeeIcon, promo: TagIcon, behind: FlameIcon, tips: LightbulbIcon };

export function ClipFrame({
  format,
  template,
  look,
  play,
  className,
  children,
}: {
  format: VideoFormat;
  template: TemplateId;
  look: number;
  /** Shows the play mark (a finished clip or video). */
  play?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const Icon = ICON[template];
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden rounded-lg", ASPECT[format], LOOKS[look % LOOKS.length], className)}>
      {!play && <Icon aria-hidden className="size-1/4 max-h-12 max-w-12 opacity-60" strokeWidth={1.5} />}
      {play && (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-9 items-center justify-center rounded-full bg-foreground/60 text-background">
            <PlayIcon className="size-4 fill-current" />
          </span>
        </span>
      )}
      {children}
    </div>
  );
}

/** The badge a video shows; clips still being made read "Making clips", not a gate the seller can't act on yet. */
export function videoBadge(v: Pick<Video, "status" | "clips" | "youtube">): { status: VideoBadgeStatus; label?: string } {
  if (v.status === "ready" && v.youtube) return { status: v.youtube.at ? "video-scheduled" : "video-published" };
  if (v.status === "clips" && v.clips.some((c) => c.state === "making")) return { status: "video-making", label: "Making clips" };
  const map: Record<VideoStatus, VideoBadgeStatus> = {
    draft: "video-draft",
    clips: "video-review-clips",
    making: "video-making",
    review: "video-review",
    ready: "video-ready",
    failed: "video-failed",
  };
  return { status: map[v.status] };
}
export function VideoBadge({ video }: { video: Pick<Video, "status" | "clips" | "youtube"> }) {
  const b = videoBadge(video);
  return <StatusBadge status={b.status} label={b.label} />;
}

/** "Product showcase · 9:16 · 15 s · Standard": the settings a video was made with. */
export const settingsLine = (v: Pick<Video, "template" | "format" | "length" | "quality">) =>
  [TEMPLATES[v.template].label, v.format, `${v.length} s`, QUALITY_LABEL[v.quality]].join(" · ");

/** "about 40 s left", "about 2 min left". */
export function timeLeft(ms: number) {
  const s = Math.ceil(ms / 1000);
  if (s <= 5) return "almost done";
  return s < 60 ? `about ${Math.ceil(s / 5) * 5} s left` : `about ${Math.ceil(s / 60)} min left`;
}

/**
 * Brings a field into view and focuses it. Scrolls only the nearest scrolling box (the page content): scrollIntoView
 * also scrolls the app frame (overflow-hidden), which pushed the top bar out of view. Smooth unless reduced motion.
 */
export function revealField(id: string, block: "center" | "nearest" = "center") {
  const el = document.getElementById(id);
  if (!el) return;
  let box = el.parentElement;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (box) {
    const r = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const inView = r.top >= b.top && r.bottom <= b.bottom;
    if (!(block === "nearest" && inView)) {
      const top = block === "center" ? r.top - b.top - (b.height - r.height) / 2 : r.top < b.top ? r.top - b.top - 16 : r.bottom - b.bottom + 16;
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      box.scrollBy({ top, behavior: smooth ? "smooth" : "auto" });
    }
  }
  el.focus({ preventScroll: true });
}

export const credits = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "credit" : "credits"}`;

/** "0:07" */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
