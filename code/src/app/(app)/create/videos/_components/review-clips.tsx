"use client";

import { useState } from "react";
import { CheckIcon, MessageSquareTextIcon, PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { TopUpDialog } from "@/components/features/top-up-dialog";
import { Hint } from "@/components/saella/hint";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useCreditBalance } from "@/lib/mock/credits";
import { videoActions } from "@/lib/mock/video-store";
import { msLeft, perClip, type Clip, type Video } from "@/lib/mock/videos";
import { cn } from "@/lib/utils";
import { ClipFrame, clock, credits, revealField, timeLeft } from "./video-parts";

// Gate 1 (PRD topic2video JR-BR-01, adapted): every clip is approved before Saella puts the video together. Under each
// clip Approve / Redo (Krea's row); a redo costs one clip and never touches the approved ones. "Put it together" is
// never a silent disabled button: beside it, how many are approved; pressed early, it points at the clip left.

export function ReviewClips({ video: v }: { video: Video }) {
  const balance = useCreditBalance();
  const [nudge, setNudge] = useState<string | null>(null);
  const [topUpNeed, setTopUpNeed] = useState<number | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const total = v.clips.length;
  const approved = v.clips.filter((c) => c.state === "approved").length;
  const making = v.clips.filter((c) => c.state === "making").length;
  const waiting = v.clips.filter((c) => c.state === "ready");

  const putTogether = () => {
    const first = v.clips.find((c) => c.state !== "approved");
    if (first) {
      const n = v.clips.indexOf(first) + 1;
      setNudge(first.state === "making" ? `Clip ${n} is still being made.` : `Approve clip ${n} first, or redo it.`);
      revealField(`clip-${first.id}`, "nearest");
      return;
    }
    videoActions.putTogether(v.id);
    toast.success("Saella is putting your video together");
  };

  const redo = (c: Clip, note: string) => {
    if (!videoActions.redo(v.id, c.id)) {
      setTopUpNeed(perClip(v) - balance);
      return false;
    }
    setNudge(null);
    toast.success(`Making clip ${v.clips.indexOf(c) + 1} again`, { description: note.trim() ? `“${note.trim()}”` : undefined });
    return true;
  };

  return (
    // Fills the screen so the bar below sits at its bottom, under the floating agent button (as New post's footer).
    <div className="flex min-h-[calc(100svh-15.25rem)] flex-col gap-4 md:gap-6">
      <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {v.note && (
            <Alert variant="info">
              <MessageSquareTextIcon />
              <AlertTitle>Your note</AlertTitle>
              <AlertDescription>{v.note}</AlertDescription>
            </Alert>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Clips</CardTitle>
              {waiting.length > 1 && (
                <CardAction>
                  <Button variant="ghost" size="sm" onClick={() => videoActions.approveAll(v.id)}>
                    <CheckIcon data-icon="inline-start" />
                    Approve all
                  </Button>
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              <ul
                className={cn(
                  "grid gap-4",
                  v.format === "9:16" ? "grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]"
                )}
              >
                {v.clips.map((c, i) => (
                  <ClipCard key={c.id} video={v} clip={c} n={i + 1} onRedo={(note) => redo(c, note)} />
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle id="vid-music">Music</CardTitle>
          </CardHeader>
          <CardContent>
            {v.tracks.length ? (
              <RadioGroup aria-labelledby="vid-music" value={v.trackId ?? undefined} onValueChange={(t) => videoActions.pickTrack(v.id, t)} className="gap-1">
                {v.tracks.map((t) => (
                  <div
                    key={t.id}
                    className={cn("flex items-center gap-3 rounded-lg px-2 py-1.5", v.trackId === t.id && "bg-primary-subtle")}
                  >
                    <RadioGroupItem value={t.id} id={`trk-${t.id}`} />
                    <Label htmlFor={`trk-${t.id}`} className="flex-1 cursor-pointer font-normal">
                      {t.name}
                    </Label>
                    <span className="text-xs text-muted-foreground tabular-nums">{clock(v.length)}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={playing === t.id ? `Pause ${t.name}` : `Play ${t.name}`}
                      aria-pressed={playing === t.id}
                      onClick={() => setPlaying((p) => (p === t.id ? null : t.id))}
                    >
                      {playing === t.id ? <PauseIcon /> : <PlayIcon />}
                    </Button>
                  </div>
                ))}
              </RadioGroup>
            ) : (
              <p className="text-sm text-muted-foreground">No music for this video.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Way forward, stuck to the bottom like New post's step footer; the floating agent button lifts above it. */}
      <div data-sticky-actions="" className="sticky bottom-0 z-10 mt-auto flex flex-wrap items-center gap-3 border-t bg-background py-4">
        <span className="text-sm text-muted-foreground tabular-nums">{credits(v.used)} used</span>
        <span
          role="status"
          className={cn("ml-auto text-sm tabular-nums", nudge && approved < total ? "font-medium text-warning-soft-foreground" : "text-muted-foreground")}
        >
          {nudge && approved < total ? nudge : `${approved} of ${total} clips approved${making ? ` · ${making} still making` : ""}`}
        </span>
        <Button onClick={putTogether}>Put it together</Button>
      </div>

      <TopUpDialog open={topUpNeed !== null} onOpenChange={(o) => !o && setTopUpNeed(null)} need={Math.max(0, topUpNeed ?? 0)} />
    </div>
  );
}

function ClipCard({ video: v, clip: c, n, onRedo }: { video: Video; clip: Clip; n: number; onRedo: (note: string) => boolean }) {
  const pct = Math.floor(c.progress * 100);
  const approved = c.state === "approved";
  return (
    <li
      id={`clip-${c.id}`}
      tabIndex={-1}
      aria-label={`Clip ${n}`}
      className={cn(
        "flex flex-col gap-3 rounded-lg border p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        approved && "border-success/40"
      )}
    >
      <ClipFrame format={v.format} template={v.template} look={c.look} play={c.state !== "making"} className="w-full">
        {c.state === "making" && <span className="absolute inset-0 bg-card/60" aria-hidden />}
      </ClipFrame>
      <div className="flex flex-col gap-1 px-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium">Clip {n}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{c.seconds} s</span>
        </div>
        <p className="line-clamp-2 text-sm text-muted-foreground">{c.shot}</p>
      </div>
      <div className="mt-auto px-1 pb-1">
        {c.state === "making" ? (
          <div className="flex flex-col gap-1.5">
            <Progress value={pct} aria-label={`Clip ${n}`} />
            <span className="text-xs text-muted-foreground tabular-nums">
              {pct}% · {timeLeft(msLeft(c))}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {approved ? (
              <Hint label="Undo approval">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed
                  className="flex-1 bg-success-soft text-success-soft-foreground hover:bg-success-soft hover:text-success-soft-foreground"
                  onClick={() => videoActions.approve(v.id, c.id, false)}
                >
                  <CheckIcon data-icon="inline-start" />
                  Approved
                </Button>
              </Hint>
            ) : (
              <Button variant="outline" size="sm" aria-pressed={false} className="flex-1" onClick={() => videoActions.approve(v.id, c.id, true)}>
                <CheckIcon data-icon="inline-start" />
                Approve
              </Button>
            )}
            <RedoButton n={n} cost={perClip(v)} onRedo={onRedo} />
          </div>
        )}
      </div>
    </li>
  );
}

/** Redo with an optional note, the price on its button (PATTERNS 9.18: one object, the control carries the price). */
function RedoButton({ n, cost, onRedo }: { n: number; cost: number; onRedo: (note: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setNote("");
      }}
    >
      <Hint label={`Redo · ${credits(cost)}`}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Redo clip ${n}`}>
            <RotateCcwIcon />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="end" className="w-72">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (onRedo(note)) setOpen(false);
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor={`redo-${n}`}>What should change? · optional</Label>
            <Textarea id={`redo-${n}`} rows={2} value={note} placeholder="e.g. Closer on the product" onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button type="submit" size="sm" className="self-end">
            Redo · {credits(cost)}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
