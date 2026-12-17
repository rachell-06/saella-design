"use client";

import { useState } from "react";
import { CircleCheckIcon, DownloadIcon, ExternalLinkIcon } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/saella/copy-button";
import { DatePicker, TimePicker } from "@/components/saella/date-picker";
import { NetworkIcon } from "@/components/saella/network-icon";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatDateTime } from "@/lib/mock/campaigns";
import { TODAY } from "@/lib/mock/constants";
import { connectYoutube, useYoutubeChannel, videoActions } from "@/lib/mock/video-store";
import { FORMATS, NOW_MS, VISIBILITY, fileName, perClip, type Video, type YoutubeVisibility } from "@/lib/mock/videos";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { useFocusReturn } from "@/lib/use-focus-return";
import { cn } from "@/lib/utils";
import { THUMB_FIELD, THUMB_START, ThumbImage, ThumbnailPicker, thumbMissing, type Thumb } from "./thumbnail-picker";
import { ClipFrame, clock, credits, revealField } from "./video-parts";

// Step 4, Publish: post the video to YouTube through Saella (designer 2026-12-14; internal PRD T2V-06: private first,
// the AI disclosure, made for kids, then a time). The page's one solid button is here; "Use in a post" (other
// networks, through New post) sits in the header as outline. Download, the post text and the cost stay.
// YouTube is phase 2 in the Social PRD (AC-SOC-N-01): the channel is a mock; `?youtube=none` previews Connect.
// The form's button is "Review": a dialog shows the video as YouTube will, and publishing happens only there.

const TITLE_MAX = 100;
const DESC_MAX = 5000;

export function PublishView({ video: v }: { video: Video }) {
  const f = FORMATS.find((x) => x.id === v.format)!;
  const redos = v.clips.reduce((n, c) => n + c.redos, 0);
  const thumbCost = v.used - v.estimate - redos * perClip(v);
  const postText = [v.caption, v.hashtags.join(" ")].filter(Boolean).join("\n\n");

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
      <div className="flex flex-col gap-4 md:gap-6">
        <Card>
          <CardContent className="flex flex-col gap-3">
            <ClipFrame
              format={v.format}
              template={v.template}
              look={v.clips[0]?.look ?? 0}
              play
              className={cn(v.format === "9:16" ? "w-56" : v.format === "1:1" ? "w-72" : "w-md max-w-full")}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground tabular-nums">
                {f.w} × {f.h} · {v.length} s
              </span>
              <Button variant="outline" size="sm" onClick={() => toast.success("Download started", { description: fileName(v) })}>
                <DownloadIcon data-icon="inline-start" />
                Download
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Cost</CardTitle>
          </CardHeader>
          <CardContent>
            {/* One total, then what made it up (an "Estimate" beside the total read as a second bill). */}
            <p className="text-2xl font-normal tracking-title tabular-nums">{credits(v.used)}</p>
            {(redos > 0 || thumbCost > 0) && (
              <ul className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground tabular-nums">
                <li>Video · {credits(v.estimate)}</li>
                {redos > 0 && (
                  <li>
                    {redos} {redos === 1 ? "redo" : "redos"} · {credits(redos * perClip(v))}
                  </li>
                )}
                {thumbCost > 0 && <li>Thumbnail · {credits(thumbCost)}</li>}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <YoutubeCard video={v} postText={postText} />
        <Card>
          <CardHeader>
            <CardTitle>Post text</CardTitle>
            <CardDescription>For other networks, or copy it.</CardDescription>
            <CardAction>
              <CopyButton value={postText} label="Copy post text" />
            </CardAction>
          </CardHeader>
          <CardContent className="flex max-w-2xl flex-col gap-2 text-sm">
            <p>{v.caption}</p>
            <p className="text-muted-foreground">{v.hashtags.join(" ")}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** "Oct 28, 9:00 AM GMT+7" */
const when = (iso: string) => `${formatDateTime(iso)} ${WORKSPACE_TZ_LABEL}`;

function YoutubeCard({ video: v, postText }: { video: Video; postText: string }) {
  const channel = useYoutubeChannel();
  const [title, setTitle] = useState(v.name.slice(0, TITLE_MAX));
  const [desc, setDesc] = useState(postText);
  const [visibility, setVisibility] = useState<YoutubeVisibility>("private");
  const [ai, setAi] = useState(true);
  const [kids, setKids] = useState<"yes" | "no" | "">("");
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [thumb, setThumb] = useState<Thumb>(THUMB_START);
  const [tried, setTried] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);

  const head = (
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <NetworkIcon network="youtube" size={20} />
        {v.youtube ? "YouTube" : "Publish to YouTube"}
      </CardTitle>
    </CardHeader>
  );

  if (!channel)
    return (
      <Card>
        {head}
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">Connect your channel to post this video there.</p>
          <Button
            variant="outline"
            onClick={() => {
              connectYoutube();
              toast.success("YouTube channel connected");
            }}
          >
            Connect YouTube
          </Button>
        </CardContent>
      </Card>
    );

  if (v.youtube) {
    const y = v.youtube;
    const vis = VISIBILITY.find((x) => x.id === y.visibility)!.label;
    return (
      <Card>
        {head}
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-start gap-3 rounded-lg bg-success-soft p-3 text-success-soft-foreground">
            <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div className="flex flex-col gap-0.5 text-sm">
              <span className="font-medium">{y.at ? `Scheduled for ${when(y.at)}` : `On YouTube · ${vis}`}</span>
              <span>
                {y.at ? `Goes ${vis.toLowerCase()} then` : "Posted"} on {y.channel}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-medium" title={y.title}>
              {y.title}
            </span>
            <Button variant="ghost" size="sm" asChild>
              <a href={y.url} target="_blank" rel="noreferrer">
                Open on YouTube
                <ExternalLinkIcon data-icon="inline-end" />
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const at = mode === "schedule" && date && time ? new Date(`${date}T${time}:00+07:00`).toISOString() : null;
  // What still stops it, first one first: said next to the button, never a silently disabled one.
  const thumbGap = thumbMissing(thumb);
  const missing =
    [
      thumbGap,
      !title.trim() && "Add a title",
      (title.length > TITLE_MAX || desc.length > DESC_MAX) && "Shorten the text",
      !kids && "Choose Made for kids",
      mode === "schedule" && !at && "Pick a date and time",
      at && Date.parse(at) <= NOW_MS && "Pick a time later than now",
    ].find((x): x is string => !!x) ?? null;
  const fieldOf: Record<string, string> = {
    ...THUMB_FIELD,
    "Add a title": "yt-title",
    "Shorten the text": title.length > TITLE_MAX ? "yt-title" : "yt-desc",
    "Choose Made for kids": "yt-kids-yes",
    "Pick a date and time": "yt-date",
    "Pick a time later than now": "yt-time",
  };

  const check = () => {
    setTried(true);
    if (missing) {
      revealField(fieldOf[missing]);
      return;
    }
    setReview(true);
  };
  const publish = () => {
    setBusy(true);
    // Mock upload: a short wait, then it's on YouTube (private first unless another choice was made).
    window.setTimeout(() => {
      videoActions.publishYoutube(v.id, { channel: channel.name, title: title.trim(), visibility, at, ai, kids: kids === "yes" });
      setBusy(false);
      setReview(false);
      toast.success(at ? `Scheduled for ${when(at)}` : "Posted to YouTube");
    }, 1500);
  };

  return (
    <Card>
      {head}
      <CardContent>
        <form
          className="flex max-w-2xl flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <ThumbnailPicker video={v} thumb={thumb} onChange={setThumb} title={title} error={tried && thumbGap && thumbGap !== "Thumbnail still making" ? thumbGap : null} />

          <div className="flex flex-col gap-2">
            <Label htmlFor="yt-channel">Channel</Label>
            <Select value={channel.id}>
              <SelectTrigger id="yt-channel" className="w-full sm:w-80">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={channel.id}>
                  {channel.name} <span className="text-muted-foreground">{channel.handle}</span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Field data-invalid={(tried && (!title.trim() || title.length > TITLE_MAX)) || undefined}>
            <div className="flex items-baseline justify-between gap-3">
              <FieldLabel htmlFor="yt-title">Title</FieldLabel>
              <span className={cn("text-xs tabular-nums", title.length > TITLE_MAX ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
                {title.length} / {TITLE_MAX}
              </span>
            </div>
            <Input id="yt-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={(tried && !title.trim()) || undefined} />
            {tried && !title.trim() && <FieldError>Add a title.</FieldError>}
          </Field>

          <Field>
            <div className="flex items-baseline justify-between gap-3">
              <FieldLabel htmlFor="yt-desc">Description</FieldLabel>
              <span className={cn("text-xs tabular-nums", desc.length > DESC_MAX ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
                {desc.length.toLocaleString("en-US")} / {DESC_MAX.toLocaleString("en-US")}
              </span>
            </div>
            <Textarea id="yt-desc" rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} />
          </Field>

          <div className="flex flex-col gap-2">
            <Label id="yt-vis">Who can watch</Label>
            <RadioGroup aria-labelledby="yt-vis" value={visibility} onValueChange={(x) => setVisibility(x as YoutubeVisibility)} className="grid-cols-1 sm:grid-cols-3">
              {VISIBILITY.map((o) => (
                <FieldLabel key={o.id} htmlFor={`yt-v-${o.id}`} className="has-data-checked:ring-1 has-data-checked:ring-primary">
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>{o.label}</FieldTitle>
                      <FieldDescription>{o.note}</FieldDescription>
                    </FieldContent>
                    <RadioGroupItem value={o.id} id={`yt-v-${o.id}`} className="sr-only" />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </div>

          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="yt-ai">Made with AI</FieldLabel>
              <FieldDescription>YouTube tells viewers it was made with AI.</FieldDescription>
            </FieldContent>
            <Switch id="yt-ai" checked={ai} onCheckedChange={setAi} />
          </Field>

          <Field data-invalid={(tried && !kids) || undefined}>
            <Label id="yt-kids">Made for kids?</Label>
            <RadioGroup aria-labelledby="yt-kids" value={kids} onValueChange={(x) => setKids(x as "yes" | "no")} className="flex gap-6">
              {(["no", "yes"] as const).map((k) => (
                <div key={k} className="flex items-center gap-2">
                  <RadioGroupItem value={k} id={`yt-kids-${k}`} aria-invalid={(tried && !kids) || undefined} />
                  <Label htmlFor={`yt-kids-${k}`} className="font-normal">
                    {k === "yes" ? "Yes, it's for kids" : "No"}
                  </Label>
                </div>
              ))}
            </RadioGroup>
            {tried && !kids && <FieldError>YouTube needs an answer.</FieldError>}
          </Field>

          <div className="flex flex-col gap-2">
            <Label id="yt-when">When</Label>
            <div className="flex flex-wrap items-center gap-3">
              <ToggleGroup
                type="single"
                variant="outline"
                spacing={0}
                aria-labelledby="yt-when"
                value={mode}
                onValueChange={(x) => {
                  if (!x) return;
                  setMode(x as "now" | "schedule");
                  if (x === "schedule" && !date) setDate(nextDay(TODAY));
                }}
              >
                <ToggleGroupItem value="now" className="px-4">
                  Now
                </ToggleGroupItem>
                <ToggleGroupItem value="schedule" className="px-4">
                  Schedule
                </ToggleGroupItem>
              </ToggleGroup>
              {mode === "schedule" && (
                <>
                  <DatePicker id="yt-date" aria-label="Date" value={date} onChange={setDate} min={TODAY} className="w-40" />
                  <TimePicker id="yt-time" value={time} onChange={setTime} className="w-32" />
                  <span className="text-sm text-muted-foreground">{WORKSPACE_TZ_LABEL}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4">
            {missing && (
              <span role="status" className={cn("text-sm", tried ? "font-medium text-warning-soft-foreground" : "text-muted-foreground")}>
                {missing}
              </span>
            )}
            <Button type="submit">Review</Button>
          </div>
        </form>
      </CardContent>
      <ReviewDialog
        open={review}
        onOpenChange={(o) => !busy && setReview(o)}
        busy={busy}
        onPublish={publish}
        video={v}
        thumb={thumb}
        title={title.trim()}
        channel={channel.name}
        visibility={VISIBILITY.find((x) => x.id === visibility)!.label}
        at={at}
        ai={ai}
        kids={kids === "yes"}
      />
    </Card>
  );
}

/** The video as it will show on YouTube, and the one place that publishes. */
function ReviewDialog({
  open,
  onOpenChange,
  busy,
  onPublish,
  video: v,
  thumb,
  title,
  channel,
  visibility,
  at,
  ai,
  kids,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  busy: boolean;
  onPublish: () => void;
  video: Video;
  thumb: Thumb;
  title: string;
  channel: string;
  visibility: string;
  at: string | null;
  ai: boolean;
  kids: boolean;
}) {
  const focus = useFocusReturn();
  const rows: [string, string][] = [
    ["Who can watch", visibility],
    ["When", at ? `Scheduled for ${when(at)}` : "Now"],
    ["Made with AI", ai ? "Yes, shown to viewers" : "No"],
    ["Made for kids", kids ? "Yes" : "No"],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={!busy}
        onEscapeKeyDown={(e) => busy && e.preventDefault()}
        onInteractOutside={(e) => busy && e.preventDefault()}
        onOpenAutoFocus={(e) => {
          focus.onOpenAutoFocus();
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={focus.onCloseAutoFocus}
        tabIndex={-1}
      >
        <DialogHeader>
          <DialogTitle>Check before publishing</DialogTitle>
          <DialogDescription>This is how it shows on YouTube.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3">
            <div className="relative">
              <ThumbImage video={v} thumb={thumb} title={title} />
              <span className="absolute right-2 bottom-2 rounded bg-foreground/80 px-1 text-xs font-medium text-background tabular-nums">{clock(v.length)}</span>
            </div>
            <div className="flex items-start gap-3">
              <NetworkIcon network="youtube" size={32} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="line-clamp-2 font-medium">{title}</span>
                <span className="text-sm text-muted-foreground">{channel}</span>
              </div>
            </div>
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-t pt-4 text-sm">
            {rows.map(([k, val]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>
              Back to edit
            </Button>
          </DialogClose>
          <Button onClick={onPublish} disabled={busy} aria-busy={busy || undefined}>
            {busy && <Spinner data-icon="inline-start" />}
            {busy ? "Uploading…" : at ? "Schedule" : "Publish to YouTube"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const nextDay = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
