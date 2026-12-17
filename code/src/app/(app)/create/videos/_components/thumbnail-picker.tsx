"use client";

import { useRef, useState } from "react";
import { CheckIcon, ImageIcon, RotateCcwIcon, UploadIcon } from "lucide-react";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { useCreditBalance } from "@/lib/mock/credits";
import { videoActions } from "@/lib/mock/video-store";
import { THUMB_CREDITS, type Video } from "@/lib/mock/videos";
import { cn } from "@/lib/utils";
import { ClipFrame, credits } from "./video-parts";

// Publish › Thumbnail (designer 2026-12-14): a frame from the video (free, first one picked), one Saella makes with
// the title on it (paid, then Approve / Redo like the clips), or the seller's own image. Always 16:9, as YouTube.

export type ThumbChoice = "frame" | "ai" | "upload";
export type Thumb = {
  choice: ThumbChoice;
  frame: number;
  ai: { state: "none" | "making" | "ready" | "approved"; look: number };
  upload: { name: string; url: string } | null;
};
export const THUMB_START: Thumb = { choice: "frame", frame: 0, ai: { state: "none", look: 0 }, upload: null };

const FRAMES = 4;
const UPLOAD_TYPES = ["image/jpeg", "image/png"];
const UPLOAD_MB = 2;
const MAKE_MS = 2500;

const CHOICES: { id: ThumbChoice; label: string; note: string }[] = [
  { id: "frame", label: "From the video", note: "Free" },
  { id: "ai", label: "Made by Saella", note: credits(THUMB_CREDITS) },
  { id: "upload", label: "Upload your own", note: "1280 × 720" },
];

/** What still stops publishing on the thumbnail, or null. */
export function thumbMissing(t: Thumb) {
  if (t.choice === "ai")
    return t.ai.state === "none" ? "Make the thumbnail" : t.ai.state === "making" ? "Thumbnail still making" : t.ai.state === "ready" ? "Approve the thumbnail" : null;
  if (t.choice === "upload" && !t.upload) return "Upload a thumbnail";
  return null;
}
/** The control to focus for each thumbnail message. */
export const THUMB_FIELD: Record<string, string> = {
  "Make the thumbnail": "yt-thumb-make",
  "Approve the thumbnail": "yt-thumb-approve",
  "Upload a thumbnail": "yt-thumb-upload",
};

/** The chosen thumbnail at 16:9; a dashed box while there's nothing to show yet. */
export function ThumbImage({ video: v, thumb: t, title, className }: { video: Video; thumb: Thumb; title: string; className?: string }) {
  if (t.choice === "upload" && t.upload)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a local preview (blob URL) of a picked file
      <img src={t.upload.url} alt="" className={cn("aspect-video w-full rounded-lg object-cover", className)} />
    );
  if (t.choice === "frame") return <ClipFrame format="16:9" template={v.template} look={frameLook(v, t.frame)} className={cn("w-full", className)} />;
  if (t.choice === "ai" && t.ai.state !== "none" && t.ai.state !== "making")
    return (
      <ClipFrame format="16:9" template={v.template} look={t.ai.look} className={cn("@container w-full", className)}>
        <span className="absolute inset-x-[6%] top-[8%] line-clamp-2 rounded-md bg-background/90 px-2 py-1 text-xs leading-tight font-semibold text-foreground @3xs:text-sm @xs:text-lg">
          {title.trim() || v.name}
        </span>
      </ClipFrame>
    );
  return (
    <div className={cn("flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-muted-foreground", className)}>
      {t.ai.state === "making" && t.choice === "ai" ? <Spinner /> : <ImageIcon aria-hidden className="size-5" />}
      <span className="text-xs">{t.ai.state === "making" && t.choice === "ai" ? "Making…" : "No thumbnail yet"}</span>
    </div>
  );
}

const frameLook = (v: Video, i: number) => (v.clips[i % Math.max(1, v.clips.length)]?.look ?? 0) + i;

export function ThumbnailPicker({
  video: v,
  thumb: t,
  onChange,
  title,
  error,
}: {
  video: Video;
  thumb: Thumb;
  onChange: (t: Thumb | ((t: Thumb) => Thumb)) => void;
  title: string;
  /** Shown under the section after a Review click. */
  error: string | null;
}) {
  const balance = useCreditBalance();
  const [topUp, setTopUp] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const make = () => {
    if (!videoActions.makeThumbnail(v.id)) {
      setTopUp(true);
      return;
    }
    onChange((x) => ({ ...x, ai: { ...x.ai, state: "making" } }));
    // Mock: a short wait, then a new look each try.
    window.setTimeout(() => onChange((x) => ({ ...x, ai: { state: "ready", look: x.ai.look + 1 } })), MAKE_MS);
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!UPLOAD_TYPES.includes(f.type) || f.size > UPLOAD_MB * 1024 * 1024) {
      setUploadError(`Use JPG or PNG, up to ${UPLOAD_MB} MB.`);
      return;
    }
    setUploadError(null);
    onChange((x) => ({ ...x, upload: { name: f.name, url: URL.createObjectURL(f) } }));
  };

  return (
    <Field data-invalid={!!error || undefined}>
      <Label id="yt-thumb">Thumbnail</Label>
      <RadioGroup aria-labelledby="yt-thumb" value={t.choice} onValueChange={(x) => onChange((p) => ({ ...p, choice: x as ThumbChoice }))} className="grid-cols-1 sm:grid-cols-3">
        {CHOICES.map((o) => (
          <FieldLabel key={o.id} htmlFor={`yt-t-${o.id}`} className="has-data-checked:ring-1 has-data-checked:ring-primary">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{o.label}</FieldTitle>
                <FieldDescription className="tabular-nums">{o.note}</FieldDescription>
              </FieldContent>
              <RadioGroupItem value={o.id} id={`yt-t-${o.id}`} className="sr-only" />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>

      <div className="mt-1 flex flex-col gap-4 sm:flex-row sm:items-start">
        <ThumbImage video={v} thumb={t} title={title} className="sm:w-56 sm:shrink-0" />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {t.choice === "frame" && (
            <>
              <span id="yt-frames" className="text-sm text-muted-foreground">
                Pick a frame
              </span>
              <RadioGroup
                aria-labelledby="yt-frames"
                value={String(t.frame)}
                onValueChange={(x) => onChange((p) => ({ ...p, frame: Number(x) }))}
                className="grid w-fit grid-cols-2 gap-2"
              >
                {Array.from({ length: FRAMES }, (_, i) => (
                  <label key={i} htmlFor={`yt-f-${i}`} className="cursor-pointer rounded-lg has-data-checked:ring-2 has-data-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                    <ClipFrame format="16:9" template={v.template} look={frameLook(v, i)} className="w-24" />
                    <RadioGroupItem value={String(i)} id={`yt-f-${i}`} aria-label={`Frame ${i + 1}`} className="sr-only" />
                  </label>
                ))}
              </RadioGroup>
            </>
          )}

          {t.choice === "ai" &&
            (t.ai.state === "none" ? (
              <>
                <p className="text-sm text-muted-foreground">Saella puts your title on a frame from the video.</p>
                <Button id="yt-thumb-make" type="button" variant="outline" className="self-start" onClick={make}>
                  Make thumbnail · {credits(THUMB_CREDITS)}
                </Button>
              </>
            ) : t.ai.state === "making" ? (
              <p className="text-sm text-muted-foreground">Making your thumbnail…</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{t.ai.state === "approved" ? "Approved. It uses your title." : "Check it, then approve or redo."}</p>
                <div className="flex items-center gap-2">
                  {t.ai.state === "approved" ? (
                    <Hint label="Undo approval">
                      <Button
                        type="button"
                        variant="ghost"
                        className="bg-success-soft text-success-soft-foreground hover:bg-success-soft hover:text-success-soft-foreground"
                        aria-pressed
                        onClick={() => onChange((p) => ({ ...p, ai: { ...p.ai, state: "ready" } }))}
                      >
                        <CheckIcon data-icon="inline-start" />
                        Approved
                      </Button>
                    </Hint>
                  ) : (
                    <Button id="yt-thumb-approve" type="button" variant="outline" aria-pressed={false} onClick={() => onChange((p) => ({ ...p, ai: { ...p.ai, state: "approved" } }))}>
                      Approve
                    </Button>
                  )}
                  <Hint label={`Redo · ${credits(THUMB_CREDITS)}`}>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Redo thumbnail · ${credits(THUMB_CREDITS)}`} onClick={make}>
                      <RotateCcwIcon />
                    </Button>
                  </Hint>
                </div>
              </>
            ))}

          {t.choice === "upload" && (
            <>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept={UPLOAD_TYPES.join(",")}
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <p className="text-sm text-muted-foreground">1280 × 720, JPG or PNG, up to {UPLOAD_MB} MB.</p>
              {t.upload && <span className="truncate text-sm" title={t.upload.name}>{t.upload.name}</span>}
              <Button id="yt-thumb-upload" type="button" variant="outline" className="self-start" onClick={() => fileRef.current?.click()}>
                <UploadIcon data-icon="inline-start" />
                {t.upload ? "Replace image" : "Upload image"}
              </Button>
              {uploadError && <FieldError>{uploadError}</FieldError>}
            </>
          )}
        </div>
      </div>
      {error && <FieldError>{error}.</FieldError>}
      <TopUpDialog open={topUp} onOpenChange={setTopUp} need={Math.max(0, THUMB_CREDITS - balance)} />
    </Field>
  );
}
