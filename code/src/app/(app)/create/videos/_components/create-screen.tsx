"use client";

import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CoffeeIcon, FlameIcon, ImageIcon, ImagePlusIcon, LightbulbIcon, TagIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { Hint } from "@/components/saella/hint";
import { Attachment, AttachmentAction, AttachmentActions, AttachmentGroup, AttachmentMedia } from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCreditBalance } from "@/lib/mock/credits";
import {
  FORMATS,
  LENGTHS,
  MOODS,
  PER_CLIP,
  QUALITY_LABEL,
  TEMPLATE_IDS,
  TEMPLATES,
  clipCount,
  estimateOf,
  nameFrom,
  type Mood,
  type Quality,
  type TemplateId,
  type VideoFormat,
  type VideoLength,
  type VideoSettings,
} from "@/lib/mock/videos";
import { readVideo, videoActions } from "@/lib/mock/video-store";
import { cn } from "@/lib/utils";
import { VideoSteps, credits, revealField } from "./video-parts";

// New video (Create › Videos, step 1 of 4). The first screen does one thing: pick a template and say what to show
// (InVideo, Krea); the rest is filled in by the template and can be changed. One quality control with its price
// (InVideo Lite → Ultra), the total on the button itself (Higgsfield "Generate ✦32"). Nothing is spent until Create,
// and the seller checks every clip before Saella puts them together (PRD topic2video gate 1, adapted).
// ?draft=<id> reopens a draft; ?from=<id> starts a new video from another one's settings (Edit settings).

const IDEA_MAX = 500;
const MAX_PHOTOS = 4;
const MAX_MB = 5;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const TEMPLATE_ICON: Record<TemplateId, typeof TagIcon> = { showcase: CoffeeIcon, promo: TagIcon, behind: FlameIcon, tips: LightbulbIcon };
const QUALITY_NOTE: Record<Quality, string> = { standard: "Good for most posts", high: "Sharper, smoother motion" };

type Photo = { id: string; name: string; url: string | null };

export function CreateScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const balance = useCreditBalance();
  const draftId = params.get("draft");
  // The video the form starts from: a draft to finish, or another video's settings.
  const [start] = useState(() => readVideo(draftId ?? params.get("from")));
  const draft = start?.status === "draft" ? start : null;

  const [template, setTemplate] = useState<TemplateId>(start?.template ?? "showcase");
  const [idea, setIdea] = useState(start?.idea ?? "");
  const [ideaError, setIdeaError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Photo[]>(() =>
    Array.from({ length: start?.photos ?? 0 }, (_, i) => ({ id: `old-${i}`, name: `Photo ${i + 1}`, url: null }))
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [format, setFormat] = useState<VideoFormat>(start?.format ?? TEMPLATES.showcase.defaults.format);
  const [length, setLength] = useState<VideoLength>(start?.length ?? TEMPLATES.showcase.defaults.length);
  const [mood, setMood] = useState<Mood>(start?.mood ?? TEMPLATES.showcase.defaults.mood);
  const [text, setText] = useState(start?.text ?? TEMPLATES.showcase.defaults.text);
  const [quality, setQuality] = useState<Quality>(start?.quality ?? "standard");
  const [topUp, setTopUp] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const cost = estimateOf({ length, quality });
  const short = cost > balance;
  const settings = (): VideoSettings => ({
    name: draft?.name && draft.name !== nameFrom({ idea: draft.idea, template: draft.template }) ? draft.name : nameFrom({ idea, template }),
    template,
    idea: idea.trim(),
    photos: photos.length,
    format,
    length,
    mood,
    text,
    quality,
  });

  /** A template fills the defaults; the seller can still change each one. */
  const pickTemplate = (t: TemplateId) => {
    setTemplate(t);
    const d = TEMPLATES[t].defaults;
    setFormat(d.format);
    setLength(d.length);
    setMood(d.mood);
    setText(d.text);
  };

  const checkIdea = () => {
    const words = idea.trim().split(/\s+/).filter(Boolean).length;
    if (idea.length > IDEA_MAX) return `Keep it under ${IDEA_MAX} characters.`;
    if (words < 3) return words ? "Add a few more words: what it shows and the mood." : "Say what the clip should show.";
    return null;
  };

  const create = () => {
    const err = checkIdea();
    setIdeaError(err);
    if (err) return revealField("vid-idea");
    if (short) return setTopUp(true);
    const id = videoActions.create(settings(), draft?.id);
    if (!id) return setTopUp(true);
    toast.success("Saella is making your clips", { description: `${credits(cost)} used` });
    // Replace, not push: Back from the video must not reopen a form that was already sent (a second Create).
    router.replace(`/create/videos/${id}`);
  };

  const saveDraft = () => {
    videoActions.saveDraft(settings(), draft?.id);
    toast.success("Draft saved");
    router.replace("/create/videos");
  };

  const addPhotos = (files: File[]) => {
    const ok = files.filter((f) => PHOTO_TYPES.includes(f.type) && f.size <= MAX_MB * 1024 * 1024);
    const room = MAX_PHOTOS - photos.length;
    const added = ok.slice(0, Math.max(0, room)).map((f) => ({ id: `${f.name}-${f.size}-${f.lastModified}`, name: f.name, url: URL.createObjectURL(f) }));
    setPhotos((p) => [...p, ...added.filter((a) => !p.some((x) => x.id === a.id))]);
    setPhotoError(
      ok.length < files.length ? `Use JPG, PNG or WebP, up to ${MAX_MB} MB.` : ok.length > room ? `Up to ${MAX_PHOTOS} photos.` : null
    );
  };

  return (
    <>
      <PageHeader
        title="New video"
        description="A short AI clip for a social post."
        breadcrumbs={[{ label: "Videos", href: "/create/videos" }]}
        actions={
          <Button variant="outline" size="sm" onClick={saveDraft}>
            Save draft
          </Button>
        }
      />
      <VideoSteps status="draft" />

      <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <Card>
            <CardHeader>
              <CardTitle id="vid-template">Template</CardTitle>
            </CardHeader>
            <CardContent>
              <RadioGroup
                aria-labelledby="vid-template"
                value={template}
                onValueChange={(v) => pickTemplate(v as TemplateId)}
                className="grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4"
              >
                {TEMPLATE_IDS.map((t) => {
                  const Icon = TEMPLATE_ICON[t];
                  return (
                    <FieldLabel key={t} htmlFor={`vid-t-${t}`} className="has-data-checked:ring-1 has-data-checked:ring-primary">
                      <Field orientation="horizontal">
                        <FieldContent>
                          <FieldTitle>
                            <Icon className="size-4 text-brand" aria-hidden />
                            {TEMPLATES[t].label}
                          </FieldTitle>
                          <FieldDescription>{TEMPLATES[t].blurb}</FieldDescription>
                        </FieldContent>
                        <RadioGroupItem value={t} id={`vid-t-${t}`} className="sr-only" />
                      </Field>
                    </FieldLabel>
                  );
                })}
              </RadioGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>The clip</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field data-invalid={!!ideaError || undefined}>
                <div className="flex items-baseline justify-between gap-3">
                  <FieldLabel htmlFor="vid-idea">What should it show?</FieldLabel>
                  <span className={cn("text-xs tabular-nums", idea.length > IDEA_MAX ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
                    {idea.length} / {IDEA_MAX}
                  </span>
                </div>
                <Textarea
                  id="vid-idea"
                  value={idea}
                  rows={3}
                  placeholder={TEMPLATES[template].sample}
                  aria-invalid={!!ideaError || undefined}
                  aria-describedby={ideaError ? "vid-idea-error" : undefined}
                  onChange={(e) => {
                    setIdea(e.target.value);
                    if (ideaError) setIdeaError(null);
                  }}
                  onBlur={() => idea.trim() && setIdeaError(checkIdea())}
                />
                {ideaError && <FieldError id="vid-idea-error">{ideaError}</FieldError>}
              </Field>

              <Field>
                <FieldLabel htmlFor="vid-photos">Product photos · optional</FieldLabel>
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  multiple
                  accept={PHOTO_TYPES.join(",")}
                  onChange={(e) => {
                    addPhotos(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
                <div className="flex flex-wrap items-center gap-3">
                  {photos.length > 0 && (
                    <AttachmentGroup aria-label="Product photos">
                      {photos.map((p) => (
                        <Attachment key={p.id} size="sm" className="pr-1">
                          <AttachmentMedia variant={p.url ? "image" : "icon"}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob URL) of a picked file */}
                            {p.url ? <img src={p.url} alt="" /> : <ImageIcon aria-hidden />}
                          </AttachmentMedia>
                          <span className="max-w-32 truncate text-sm" title={p.name}>
                            {p.name}
                          </span>
                          <AttachmentActions>
                            <AttachmentAction aria-label={`Remove ${p.name}`} onClick={() => setPhotos((x) => x.filter((y) => y.id !== p.id))}>
                              <XIcon />
                            </AttachmentAction>
                          </AttachmentActions>
                        </Attachment>
                      ))}
                    </AttachmentGroup>
                  )}
                  {photos.length < MAX_PHOTOS && (
                    <Button id="vid-photos" variant="outline" size="sm" className="w-fit" onClick={() => fileRef.current?.click()}>
                      <ImagePlusIcon data-icon="inline-start" />
                      Add photos
                    </Button>
                  )}
                </div>
                <FieldDescription>Your real product in the clips. Up to {MAX_PHOTOS}.</FieldDescription>
                {photoError && <FieldError>{photoError}</FieldError>}
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Look and sound</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label id="vid-format">Format</Label>
                <RadioGroup aria-labelledby="vid-format" value={format} onValueChange={(v) => setFormat(v as VideoFormat)} className="grid-cols-1 sm:grid-cols-3">
                  {FORMATS.map((f) => (
                    <FieldLabel key={f.id} htmlFor={`vid-f-${f.id}`} className="has-data-checked:ring-1 has-data-checked:ring-primary">
                      <Field orientation="horizontal" className="items-center!">
                        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center">
                          <span
                            className={cn(
                              "rounded-sm border-2 border-current text-muted-foreground",
                              f.id === "9:16" ? "h-7 w-4" : f.id === "1:1" ? "size-6" : "h-4 w-7"
                            )}
                          />
                        </span>
                        <FieldContent>
                          <FieldTitle className="tabular-nums">{f.id}</FieldTitle>
                          <FieldDescription>{f.fits}</FieldDescription>
                        </FieldContent>
                        <RadioGroupItem value={f.id} id={`vid-f-${f.id}`} className="sr-only" />
                      </Field>
                    </FieldLabel>
                  ))}
                </RadioGroup>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label id="vid-length">Length</Label>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    aria-labelledby="vid-length"
                    value={String(length)}
                    onValueChange={(v) => v && setLength(Number(v) as VideoLength)}
                    spacing={0}
                  >
                    {LENGTHS.map((l) => (
                      <ToggleGroupItem key={l} value={String(l)} className="px-4 tabular-nums">
                        {l} s
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="vid-music">Music</Label>
                  <Select value={mood} onValueChange={(v) => setMood(v as Mood)}>
                    <SelectTrigger id="vid-music" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MOODS.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="vid-text">On-screen text</FieldLabel>
                  <FieldDescription>Short lines, like the price or the offer.</FieldDescription>
                </FieldContent>
                <Switch id="vid-text" checked={text} onCheckedChange={setText} />
              </Field>
            </CardContent>
          </Card>
        </div>

        {/* Quality and price sit with the button they decide (one quality control, InVideo; the price on the button). */}
        <Card className="lg:sticky lg:top-4">
          <CardHeader>
            <CardTitle id="vid-quality">Quality</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <RadioGroup aria-labelledby="vid-quality" value={quality} onValueChange={(v) => setQuality(v as Quality)}>
              {(Object.keys(PER_CLIP) as Quality[]).map((q) => (
                <FieldLabel key={q} htmlFor={`vid-q-${q}`} className="has-data-checked:ring-1 has-data-checked:ring-primary">
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>{QUALITY_LABEL[q]}</FieldTitle>
                      <FieldDescription>{QUALITY_NOTE[q]}</FieldDescription>
                    </FieldContent>
                    <span className="shrink-0 text-sm font-medium tabular-nums">{credits(estimateOf({ length, quality: q }))}</span>
                    <RadioGroupItem value={q} id={`vid-q-${q}`} className="sr-only" />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>

            <div className="flex flex-col gap-2">
              <Button className="w-full" onClick={create}>
                Create · {credits(cost)}
              </Button>
              {short ? (
                <p className="text-sm text-warning-soft-foreground" role="status">
                  Not enough credits. You have {balance.toLocaleString("en-US")}.{" "}
                  <Button variant="link" className="h-auto border-0 p-0 font-medium text-foreground" onClick={() => setTopUp(true)}>
                    Top up credits
                  </Button>
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {clipCount(length)} clips ·{" "}
                  <Hint label="Approved clips are never charged again">
                    <span tabIndex={0} className="cursor-default">
                      a redo costs {credits(PER_CLIP[quality])}
                    </span>
                  </Hint>
                </p>
              )}
            </div>
            <p className="text-sm text-muted-foreground">You check each clip before Saella puts them together.</p>
          </CardContent>
        </Card>
      </div>

      <TopUpDialog open={topUp} onOpenChange={setTopUp} need={Math.max(0, cost - balance)} />
    </>
  );
}
