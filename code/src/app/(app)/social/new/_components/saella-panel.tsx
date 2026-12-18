"use client";

import { useRef, useState } from "react";
import { ArrowUpIcon, CircleAlertIcon, LightbulbIcon, LockIcon, PaperclipIcon, RotateCcwIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AttachmentGroup } from "@/components/ui/attachment";
import { Field, FieldError } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupTextarea } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Hint } from "@/components/saella/hint";
import type { SentFile } from "@/components/features/agent-chat/data";
import { FileAttachment } from "@/components/features/agent-chat/file-attachment";
import type { SocialMedia, SocialNetwork } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import type { Tone } from "../../_components/draft";
import { NetworkIcon } from "../../_components/network-icon";
import { brand } from "../../_components/rules";

/** A fix inside a line: neutral ink, no underline; a hover background shows it is clickable. */
const NOTE_LINK = "-mx-1 h-auto rounded-sm border-0 px-1 py-0 text-sm font-medium text-foreground hover:bg-foreground/5 hover:no-underline";

/** What Saella's work costs (designer 2026-12-09): the text, a picture, a video. */
export const CREDITS = { write: 1, image: 3, video: 10 } as const;
export const creditsWord = (n: number) => `${n} ${n === 1 ? "credit" : "credits"}`;

/** The quick changes Saella offers once it has written (designer 2026-12-09). */
export const QUICK_CHANGES = ["Shorter", "Friendlier", "More excited", "Add a question"] as const;
export type QuickChange = (typeof QUICK_CHANGES)[number];

/** Reference photos for Saella to follow (designer 2026-12-10): up to 3, the same checks as the Templates writer. */
const MAX_REFS = 3;
const REF_MAX = 4 * 1024 * 1024;
const REF_TYPES = "image/png,image/jpeg,image/gif,image/webp";

/** A picture or a video Saella can make with the text: shown when a network it writes for takes it. `made`: one is in
 *  the post, so it offers another instead. */
export type MediaAsk = { show: boolean; on: boolean; made: boolean; busy: boolean };

export type SaellaAi = {
  brief: string;
  onBrief: (b: string) => void;
  /** Write was pressed with nothing (or too little) to go on. */
  briefError: string | null;
  /** Saella fills the brief from the collection and the best recent post (free). */
  onSuggest: () => void;
  tone: Tone;
  onTone: (t: Tone) => void;
  /** The picked networks: who Saella writes for (all by default); `locked` ones get their own text. */
  nets: { n: SocialNetwork; on: boolean; locked: boolean }[];
  onFor: (on: SocialNetwork[]) => void;
  forError: boolean;
  image: MediaAsk;
  video: MediaAsk;
  onMedia: (kind: SocialMedia["kind"], on: boolean) => void;
  /** Make another picture or video where the last one sits (same cost). */
  onAnother: (kind: SocialMedia["kind"]) => void;
  /** What Write costs now: the text, plus a picture or video when ticked. */
  cost: number;
  writing: boolean;
  onWrite: () => void;
  /** Saella has written: the changes show. */
  written: boolean;
  /** Where a change goes: "the shared post", "Instagram's own post". */
  changeTo: string;
  /** The change being made ("Shorter", or the user's words), while Saella works. */
  changing: string | null;
  onChange: (change: string) => void;
  /** What one change costs. */
  changeCost: number;
  onStartOver: () => void;
  /** Not enough credits for the last ask: how many more it needs. */
  short: number | null;
  onTopUp: () => void;
};

// Saella's panel on Write (designer 2026-12-09; prompt-first 2026-12-10). One box says what the post is about, with
// reference photos (paperclip), "Suggest an idea" (bulb) and Write inside it (designer 2026-12-17, option B: the box and
// Write are the panel's one focus; Write's peach is its only tint). Under it, "Add a
// picture" (made from the words and the reference photos), then the networks it writes for as icons. No tone, no video
// here (designer 2026-12-10); Write says what it costs (designer 2026-12-16). As tall as the post card beside it. Once Saella wrote: quick changes, the
// user's own words, Start over.
export function SaellaPanel({ ai }: { ai: SaellaAi }) {
  const [ask, setAsk] = useState("");
  const [empty, setEmpty] = useState(false);
  const [refs, setRefs] = useState<SentFile[]>([]);
  const [refError, setRefError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busy = ai.changing !== null;
  const hasInput = !!ai.brief.trim() || refs.length > 0;
  const ownWords = busy && !QUICK_CHANGES.includes(ai.changing as QuickChange);
  const picked = ai.nets.filter((x) => x.on).map((x) => x.n);
  const making = ai.image.busy ? "image" : ai.video.busy ? "video" : null;

  const takeRef = (f: File | undefined) => {
    if (!f) return;
    if (!REF_TYPES.split(",").includes(f.type)) return setRefError(`${f.name} isn't a photo.`);
    if (f.size > REF_MAX) return setRefError(`${f.name} is over 4 MB.`);
    setRefError(null);
    setRefs((r) => [...r, { name: f.name, kind: "image" as const, bytes: f.size, url: URL.createObjectURL(f) }].slice(-MAX_REFS));
  };

  return (
    <aside aria-labelledby="np-saella" className="flex min-h-0 w-80 shrink-0 flex-col gap-5 self-stretch overflow-y-auto rounded-card border bg-card p-5">
      <h2 id="np-saella" className="flex items-center gap-2 font-heading text-base font-medium">
        <SparklesIcon className="size-4 text-brand" aria-hidden />
        Saella writes
      </h2>

      <Field data-invalid={ai.briefError || refError ? true : undefined} className="gap-2">
        <InputGroup className="shadow-card">
          {/* Hidden file input opened by the paperclip (DESIGN.md §2 Control). */}
          <input
            ref={fileRef}
            type="file"
            accept={REF_TYPES}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              takeRef(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {refs.length > 0 && (
            <InputGroupAddon align="block-start" className="min-w-0">
              <AttachmentGroup className="max-w-full">
                {refs.map((f, i) => (
                  <FileAttachment
                    key={`${f.name}-${i}`}
                    file={f}
                    className="max-w-60"
                    onRemove={() => {
                      if (f.url) URL.revokeObjectURL(f.url);
                      setRefs((r) => r.filter((_, j) => j !== i));
                    }}
                  />
                ))}
              </AttachmentGroup>
            </InputGroupAddon>
          )}
          <InputGroupTextarea
            id="np-brief"
            aria-label="What's it about?"
            value={ai.brief}
            rows={4}
            placeholder="What's it about? e.g. New Ember mugs, 15% off this week"
            className="max-h-48 min-h-24"
            aria-invalid={ai.briefError ? true : undefined}
            aria-describedby={ai.briefError || refError ? "np-brief-error" : undefined}
            onChange={(e) => ai.onBrief(e.target.value)}
            // A pasted image becomes a reference, as in the Templates writer.
            onPaste={(e) => {
              const img = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
              if (!img) return;
              e.preventDefault();
              takeRef(img);
            }}
          />
          <InputGroupAddon align="block-end" className={cn("gap-0.5 px-1.5", !hasInput && "[&_button]:text-muted-foreground/70")}>
            <Hint label="Add a reference photo">
              <InputGroupButton size="icon-sm" aria-label="Add a reference photo" onClick={() => fileRef.current?.click()}>
                <PaperclipIcon />
              </InputGroupButton>
            </Hint>
            <Hint label="Suggest an idea">
              <InputGroupButton size="icon-sm" aria-label="Suggest an idea" onClick={ai.onSuggest}>
                <LightbulbIcon />
              </InputGroupButton>
            </Hint>
            {/* Write in the box's corner. Quiet until there is something to go on; still pressable: an empty Write says
                what is missing. The price shows only once Write can charge (designer 2026-12-17). */}
            <Button
              size="sm"
              variant={hasInput ? "ai" : "ghost"}
              className={cn("ml-auto", !hasInput && "text-muted-foreground")}
              disabled={ai.writing}
              aria-busy={ai.writing || undefined}
              onClick={ai.onWrite}
            >
              {ai.writing ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
              {ai.written ? "Write again" : "Write it"}
              {hasInput && ` · ${creditsWord(ai.cost)}`}
            </Button>
          </InputGroupAddon>
        </InputGroup>
        {(ai.briefError || refError) && <FieldError id="np-brief-error">{ai.briefError ?? refError}</FieldError>}
      </Field>

      {/* Picture first, right under the box it is made from (designer 2026-12-10); then who it writes for. */}
      <div className="flex flex-col gap-4">
        {/* A picture or not (designer 2026-12-10, no video here): Saella makes it from the words and the reference
            photos, if any. */}
        {ai.image.show &&
          (ai.image.made ? (
            <Button variant="ghost" size="xs" className="-ml-2 self-start font-normal text-muted-foreground" disabled={ai.image.busy} onClick={() => ai.onAnother("image")}>
              <RotateCcwIcon data-icon="inline-start" />
              Make another picture
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Switch id="np-make-image" size="sm" checked={ai.image.on} onCheckedChange={(on) => ai.onMedia("image", on)} />
              <Label htmlFor="np-make-image" className="font-normal">
                Add a picture
              </Label>
            </div>
          ))}
        {/* Who it writes for (designer 2026-12-10: bare icons didn't look pressable): a "Write for" label and one
            toggle tag per network with its logo and name (designer 2026-12-17, option B: no peach, the logos bring the
            colour): on = thin outline, ink; off = no outline, muted text, faded logo. */}
        <div className="flex flex-col gap-2">
          <span id="np-for" className="text-sm font-medium">
            Write for
          </span>
          <div role="group" aria-labelledby="np-for" className="flex flex-wrap gap-1.5">
            {ai.nets.map((x) => (
              <Hint key={x.n} label={x.locked ? `${brand(x.n)} has its own post` : x.on ? `Skip ${brand(x.n)}` : `Write for ${brand(x.n)}`}>
                <Button
                  variant="outline"
                  size="xs"
                  aria-pressed={x.on}
                  aria-describedby={ai.forError ? "np-for-error" : undefined}
                  className={cn(
                    "rounded-full px-2.5",
                    x.on ? "text-foreground" : "border-transparent font-normal text-muted-foreground shadow-none [&_svg]:opacity-50 [&_svg]:grayscale",
                  )}
                  onClick={() => ai.onFor(x.on ? picked.filter((n) => n !== x.n) : [...picked, x.n])}
                >
                  <NetworkIcon network={x.n} size={14} />
                  {brand(x.n)}
                  {x.locked && <LockIcon data-icon="inline-end" className="text-foreground [&_rect]:fill-current" aria-label="Own post" />}
                </Button>
              </Hint>
            ))}
          </div>
        </div>
      </div>
      {ai.forError && <FieldError id="np-for-error">Pick at least one network.</FieldError>}
      {making && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner />
          Making a {making === "video" ? "video" : "picture"}…
        </p>
      )}
      {ai.short !== null && <NoCredits short={ai.short} onTopUp={ai.onTopUp} />}

      {ai.written && (
        <>
          <Separator />
          <div className="flex flex-col gap-3">
            {/* The price once, for every button and the box below (designer 2026-12-16). Three levels (designer
                2026-12-17): the heading in ink, the quick changes as light-outline tags (plainly pressable, lighter than
                Write for's), Start over last and muted. */}
            <h3 className="text-sm font-medium">
              Want a change? <span className="font-normal text-muted-foreground">· {creditsWord(ai.changeCost)}</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHANGES.map((c) => (
                <Button
                  key={c}
                  variant="outline"
                  size="xs"
                  className="rounded-full border-border/70 font-normal shadow-none"
                  disabled={busy}
                  aria-busy={ai.changing === c || undefined}
                  onClick={() => ai.onChange(c)}
                >
                  {ai.changing === c && <Spinner data-icon="inline-start" />}
                  {c}
                </Button>
              ))}
            </div>
            <form
              className="flex flex-col gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!ask.trim()) {
                  setEmpty(true);
                  e.currentTarget.querySelector("input")?.focus();
                  return;
                }
                ai.onChange(ask.trim());
                setAsk("");
              }}
            >
              <InputGroup>
                <InputGroupInput
                  aria-label={`Your change, goes to ${ai.changeTo}`}
                  value={ask}
                  placeholder="Or say it, e.g. add the price"
                  aria-invalid={empty || undefined}
                  aria-describedby={empty ? "np-change-error" : undefined}
                  onChange={(e) => {
                    setAsk(e.target.value);
                    setEmpty(false);
                  }}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton type="submit" size="icon-xs" aria-label="Apply" disabled={busy} aria-busy={ownWords || undefined}>
                    {ownWords ? <Spinner /> : <ArrowUpIcon />}
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {empty && <FieldError id="np-change-error">Say what to change.</FieldError>}
            </form>
            <Button variant="ghost" size="xs" className="mt-1 -ml-2 self-start font-normal text-muted-foreground" onClick={ai.onStartOver}>
              <RotateCcwIcon data-icon="inline-start" />
              Start over
            </Button>
          </div>
        </>
      )}
    </aside>
  );
}

function NoCredits({ short, onTopUp }: { short: number; onTopUp: () => void }) {
  return (
    <p role="alert" className="flex flex-wrap items-center gap-x-1.5 text-sm">
      <CircleAlertIcon className="size-4 shrink-0 text-destructive-soft-foreground" aria-hidden />
      Not enough credits. You need {short} more.
      <Button variant="link" className={NOTE_LINK} onClick={onTopUp}>
        Top up credits
      </Button>
    </p>
  );
}
