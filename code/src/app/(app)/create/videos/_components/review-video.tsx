"use client";

import { useEffect, useState } from "react";
import { PauseIcon, PlayIcon, Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { videoActions } from "@/lib/mock/video-store";
import type { TemplateId, Video } from "@/lib/mock/videos";
import { cn } from "@/lib/utils";
import { ClipFrame, clock } from "./video-parts";

// Gate 2 (PRD topic2video: a person checks the finished video before it leaves). A player and a light timeline with
// three tracks: clips · music · text (ElevenLabs Studio, not a pro editor). A short list of what to look at; it
// doesn't block. Send back (with a note) returns to the clips; Approve makes it ready.

/** Mock on-screen lines, one per clip. */
const LINES: Record<TemplateId, string[]> = {
  showcase: ["New: speckled mug", "Sage and sand", "Made by hand", "Holds 350 ml", "Gift-ready box", "Shop the link"],
  promo: ["20% off vases", "This weekend only", "Best sellers", "In store and online", "Free gift wrap", "Ends Sunday"],
  behind: ["6 AM in the studio", "Shaped by hand", "Glazed one by one", "Kiln day", "Packed with care", "Thanks for watching"],
  tips: ["Bowls looking dull?", "Warm water, soft cloth", "No steel wool", "Dry them upright", "Good as new", "Save for later"],
};
const CHECKS = ["The product looks right", "Text is easy to read", "Music fits the mood", "Nothing odd in the clips"];
const LANE_TINTS = ["bg-chart-1/15", "bg-chart-2/15", "bg-chart-3/15", "bg-chart-4/15", "bg-chart-6/15"];

export function ReviewVideo({ video: v }: { video: Video }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");
  const len = v.length;
  const clipAt = Math.min(v.clips.length - 1, Math.floor(t / 5));
  const clip = v.clips[clipAt];
  const track = v.tracks.find((x) => x.id === v.trackId);
  const lines = LINES[v.template];

  // Mock playback: the playhead moves while Play is on and stops at the end.
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setT((x) => {
        const next = x + 0.1;
        if (next >= len) {
          setPlaying(false);
          return len;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, len]);

  const play = () => {
    if (!playing && t >= len) setT(0);
    setPlaying((p) => !p);
  };
  const seek = (s: number) => setT(Math.max(0, Math.min(len, s)));
  const pos = `${(t / len) * 100}%`;

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex justify-center rounded-lg bg-muted/40 py-4">
            <ClipFrame
              format={v.format}
              template={v.template}
              look={clip?.look ?? 0}
              className={cn(v.format === "9:16" ? "w-56" : v.format === "1:1" ? "w-80" : "w-full max-w-2xl")}
            >
              {v.text && (
                <span className="absolute inset-x-3 bottom-4 rounded-md bg-background/90 px-2 py-1 text-center text-sm font-medium text-foreground">
                  {lines[clipAt]}
                </span>
              )}
            </ClipFrame>
          </div>

          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon-sm" aria-label={playing ? "Pause" : "Play"} onClick={play}>
              {playing ? <PauseIcon /> : <PlayIcon />}
            </Button>
            <span className="w-24 shrink-0 text-sm text-muted-foreground tabular-nums">
              {clock(t)} / {clock(len)}
            </span>
            <Slider aria-label="Position" aria-valuetext={clock(t)} min={0} max={len} step={0.1} value={[t]} onValueChange={([x]) => seek(x)} />
          </div>

          {/* Light timeline: clips · music · text. A clip or a line jumps the player to it. */}
          <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5" aria-label="Timeline" role="group">
            <span className="flex h-8 items-center text-sm text-muted-foreground">Clips</span>
            <div className="relative row-span-3 flex flex-col gap-1.5">
              <div className="flex h-8 gap-0.5">
                {v.clips.map((c, i) => (
                  <Button
                    key={c.id}
                    variant="ghost"
                    aria-label={`Clip ${i + 1}, ${c.shot}`}
                    onClick={() => seek(i * 5)}
                    className={cn(
                      "h-8 min-w-0 flex-1 justify-start rounded-md px-2 text-xs font-medium text-foreground hover:text-foreground",
                      LANE_TINTS[c.look % LANE_TINTS.length],
                      i === clipAt && "ring-1 ring-foreground/30"
                    )}
                  >
                    {i + 1}
                  </Button>
                ))}
              </div>
              <div className="flex h-8 items-center truncate rounded-md bg-muted px-2 text-xs text-muted-foreground">
                {track ? track.name : "No music"}
              </div>
              <div className="flex h-8 gap-0.5">
                {v.text ? (
                  v.clips.map((c, i) => (
                    <Button
                      key={c.id}
                      variant="ghost"
                      onClick={() => seek(i * 5)}
                      className="h-8 min-w-0 flex-1 justify-start rounded-md border border-dashed border-input px-2 text-xs font-normal text-muted-foreground hover:bg-muted/50"
                    >
                      <span className="truncate">{lines[i]}</span>
                    </Button>
                  ))
                ) : (
                  <span className="flex h-8 items-center px-2 text-xs text-muted-foreground">No text</span>
                )}
              </div>
              <span aria-hidden className="pointer-events-none absolute -inset-y-1 w-0.5 rounded-full bg-brand" style={{ left: pos }} />
            </div>
            <span className="flex h-8 items-center text-sm text-muted-foreground">Music</span>
            <span className="flex h-8 items-center text-sm text-muted-foreground">Text</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Before you approve</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col gap-3">
            {CHECKS.filter((c) => (c !== "Text is easy to read" || v.text) && (c !== "Music fits the mood" || track)).map((c) => (
              <li key={c} className="flex items-center gap-2">
                <Checkbox
                  id={`chk-${c}`}
                  checked={checked.includes(c)}
                  onCheckedChange={(on) => setChecked((x) => (on ? [...x, c] : x.filter((y) => y !== c)))}
                />
                <Label htmlFor={`chk-${c}`} className="font-normal">
                  {c}
                </Label>
              </li>
            ))}
          </ul>
          <Separator />
          <div className="flex flex-col gap-2">
            <Button
              onClick={() => {
                videoActions.approveVideo(v.id);
                toast.success("Video approved");
              }}
            >
              Approve
            </Button>
            <Button variant="outline" onClick={() => setSending(true)}>
              <Undo2Icon data-icon="inline-start" />
              Send back
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={sending}
        onOpenChange={(o) => {
          setSending(o);
          if (!o) setNote("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send back to the clips?</DialogTitle>
            <DialogDescription>Approved clips stay. Redo the ones that need it.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="send-back-note">What should change? · optional</Label>
            <Textarea id="send-back-note" rows={3} value={note} placeholder="e.g. Clip 2 is too dark" onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSending(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                videoActions.sendBack(v.id, note);
                setSending(false);
                toast("Sent back to the clips");
              }}
            >
              Send back
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
