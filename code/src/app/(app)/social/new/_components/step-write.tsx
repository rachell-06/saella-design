"use client";

import { CheckIcon, CircleAlertIcon, PlusIcon, SparklesIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { Hint } from "@/components/saella/hint";
import type { SocialMedia, SocialNetwork } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { brand, NETWORK_RULES, textLength } from "../../_components/rules";
import { MediaTile } from "../../_components/shared";
import { isAiMedia, mediaNote, netLook, rowLook, type OwnPost, type OwnPosts, type PageRow } from "./compose-model";
import { NetworkRail, pageName } from "./page-rail";

/** A fix inside a note: neutral ink, no underline; a hover background shows it is clickable. */
const NOTE_LINK = "-mx-1 h-auto rounded-sm border-0 px-1 py-0 text-sm font-medium text-foreground hover:bg-foreground/5 hover:no-underline";

/** Where an edit lands: the shared post, or one network. */
export type Where = "all" | SocialNetwork;
/** Media Saella is making right now, and the posts it goes into ("shared" or a network). */
export type Making = { kind: SocialMedia["kind"]; slots: ("shared" | SocialNetwork)[] };

// Step 2 · Write (designer 2026-12-09, network lock as in the live app). Left rail: "All networks" (the shared post),
// then each picked network with a lock toggle. A network follows the shared post (Saella fits it, adapt.ts) until it
// is locked: then it has its own text and media. Editing a network that still follows asks first (the screen's
// confirm). What each network does with the post (drops a photo, needs a video, a cut to check) is said under the
// editor, with its fix. Saella's panel sits on the right (`aside`).
export function StepWrite({
  rows,
  sel,
  onSel,
  text,
  media,
  own,
  onEdit,
  onAddMedia,
  onLock,
  making,
  aiMade,
  onAiMade,
  onAccept,
  error,
  aside,
}: {
  rows: PageRow[];
  sel: Where;
  onSel: (s: Where) => void;
  /** The shared post. */
  text: string;
  media: SocialMedia[];
  own: OwnPosts;
  /** An edit to the post shown: the shared one, or a network's (one that follows the shared post asks to lock first). */
  onEdit: (where: Where, edit: (p: OwnPost) => OwnPost) => void;
  /** Add a photo or video to the shared post or a network's (`kind`: only what a fix needs). */
  onAddMedia: (where: Where, kind?: SocialMedia["kind"]) => void;
  /** The rail's lock toggle and the header's button: true locks, false goes back to the shared post (asks). */
  onLock: (n: SocialNetwork, lock: boolean) => void;
  making: Making[];
  aiMade: boolean;
  onAiMade: (on: boolean) => void;
  onAccept: (n: SocialNetwork, text: string) => void;
  /** Next was tried with nothing written. */
  error: boolean;
  aside: React.ReactNode;
}) {
  const nets = [...new Set(rows.map((r) => r.n))];
  const open = nets.filter((n) => !own[n]);
  const net = sel === "all" ? null : sel;
  const netRows = net ? rows.filter((r) => r.n === net) : [];
  const first = netRows[0];
  const isOwn = !!net && !!own[net];
  // Media Saella made is labelled on its own (designer 2026-12-10, AC-SOC-P-06): networks ask for AI content to be
  // disclosed, so there is nothing to tick, only a note. Media the user brings keeps the choice.
  const saellaMade = media.some(isAiMedia) || Object.values(own).some((o) => o?.media.some(isAiMedia));
  const ownList = Object.values(own);
  const hasContent = text.trim().length > 0 || media.length > 0 || ownList.some((p) => p!.text.trim() || p!.media.length);
  const anyMedia = media.length > 0 || ownList.some((p) => p!.media.length > 0);

  const shown = first ? first.adapted.text : text;
  const shownMedia = first ? first.adapted.media : media;
  const max = net ? NETWORK_RULES[net].maxText : Math.min(...(open.length ? open : nets).map((n) => NETWORK_RULES[n].maxText));
  // The tile Saella is making shows where it will land: this network's own post, or the shared one when the network
  // (or "All") follows it and takes that kind.
  const slot = net && isOwn ? net : "shared";
  const takes = (k: SocialMedia["kind"]) => (net ? (k === "video" ? NETWORK_RULES[net].video : NETWORK_RULES[net].maxImages > 0) : true);
  const pending = making.filter((m) => m.slots.includes(slot) && takes(m.kind));
  const allDrafts = netRows.length > 0 && netRows.every((r) => r.drafts);

  return (
    // Fills the height between the stepper and the footer (designer 2026-12-10: no empty space under the columns);
    // each column scrolls inside when it runs long: the rail, the editor column, Saella's panel.
    <div className="flex min-h-0 flex-1 items-stretch gap-6">
      <section aria-label="Post" className="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-card border bg-card">
        <div className="w-60 shrink-0 overflow-y-auto border-r">
          <NetworkRail
            nets={nets.map((n) => {
              const list = rows.filter((r) => r.n === n);
              return {
                n,
                pages: list.length,
                locked: !!own[n],
                look: netLook(rows, n),
                list: list.map((r) => ({ id: r.a.id, name: pageName(r.a), look: rowLook(r), account: r.a })),
              };
            })}
            selected={sel}
            onSelect={onSel}
            onLock={onLock}
            className="p-3"
          />
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
          {/* No line above the box (designer 2026-12-10): the rail says where it goes and which networks are locked;
              lock / unlock lives there too. */}

          <div
            className={cn(
              // Grows with its photos, never less than its content: the column scrolls, the bar at its foot stays whole.
              "flex min-h-72 flex-[1_0_auto] flex-col overflow-hidden rounded-lg border border-input bg-background",
              error && !hasContent && "border-destructive dark:border-destructive/50"
            )}
          >
            {allDrafts ? (
              <p className="px-3 py-4 text-sm text-muted-foreground">Goes to TikTok drafts: the video only, no caption.</p>
            ) : (
              <Textarea
                id="np-text"
                aria-label={net ? `Post for ${brand(net)}` : "Shared post"}
                aria-invalid={(error && !hasContent) || undefined}
                aria-describedby={error && !hasContent ? "np-text-error" : undefined}
                value={shown}
                placeholder="Write your post here…"
                // Fills the column down to the footer and scrolls inside when the words run longer (designer 2026-12-10).
                className="min-h-40 flex-1 resize-none overflow-y-auto rounded-none border-0 bg-transparent shadow-none field-sizing-fixed focus-visible:ring-0 dark:bg-transparent"
                onChange={(e) => {
                  const v = e.target.value;
                  onEdit(sel, (p) => ({ ...p, text: v }));
                }}
              />
            )}

            {(shownMedia.length > 0 || pending.length > 0) && (
              <ul aria-label="Media" className="flex flex-wrap gap-2.5 px-3 pb-3">
                {shownMedia.map((m, i) => (
                  <li key={`${m.url}-${i}`} className="relative size-22 overflow-hidden rounded-lg border">
                    <MediaTile media={m} className="size-full" />
                    {isAiMedia(m) && (
                      <Hint label="Made by Saella">
                        <span tabIndex={0} className="absolute bottom-1 left-1 flex size-5 items-center justify-center rounded-full bg-background">
                          <SparklesIcon aria-label="Made by Saella" className="size-3 text-brand" />
                        </span>
                      </Hint>
                    )}
                    <Button
                      variant="secondary"
                      size="icon-xs"
                      aria-label="Remove"
                      className="absolute top-1 right-1 rounded-full"
                      onClick={() => onEdit(sel, (p) => ({ ...p, media: p.media.filter((_, j) => j !== i) }))}
                    >
                      <XIcon />
                    </Button>
                  </li>
                ))}
                {pending.map((m) => (
                  <li
                    key={m.kind}
                    role="status"
                    aria-label={m.kind === "video" ? "Saella is making a video" : "Saella is making a picture"}
                    className="flex size-22 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-primary-subtle text-xs text-muted-foreground"
                  >
                    <Spinner className="text-brand" />
                    {m.kind === "video" ? "Video…" : "Picture…"}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between gap-3 border-t px-2 py-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => onAddMedia(sel)}>
                  <PlusIcon data-icon="inline-start" />
                  Photo or video
                </Button>
                {/* Only when there is media to mark (AC-SOC-P-06). */}
                {saellaMade ? (
                  <Hint label="Networks show it as made with AI">
                    <span tabIndex={0} className="flex items-center gap-1.5 px-2 text-sm text-muted-foreground">
                      <SparklesIcon aria-hidden className="size-3.5 text-brand" />
                      AI label added
                    </span>
                  </Hint>
                ) : (
                  anyMedia && (
                    <Hint label="Tick if AI made it. Networks show a label.">
                      <span className="flex items-center gap-2 px-2">
                        <Checkbox id="np-ai" checked={aiMade} onCheckedChange={(v) => onAiMade(v === true)} />
                        <Label htmlFor="np-ai" className="font-normal">
                          Made with AI
                        </Label>
                      </span>
                    </Hint>
                  )
                )}
              </div>
              <span className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums">
                {textLength(shown).toLocaleString("en-US")} / {max.toLocaleString("en-US")}
              </span>
            </div>
          </div>
          {error && !hasContent && <FieldError id="np-text-error">Write something, or let Saella write it.</FieldError>}

          {hasContent &&
            (net ? (
              <NetNotes rows={netRows} own={isOwn} onAccept={onAccept} onAddMedia={(k) => onAddMedia(isOwn ? net : "all", k)} />
            ) : (
              <SharedNotes rows={rows} own={own} media={media} onSel={onSel} onAddMedia={(k) => onAddMedia("all", k)} />
            ))}
        </div>
      </section>

      {aside}
    </div>
  );
}

/** One note under the editor: the icon carries the level; words and the fix stay ink. */
function Note({ tone, children }: { tone: "problem" | "check" | "info"; children: React.ReactNode }) {
  const Icon = tone === "check" ? TriangleAlertIcon : CircleAlertIcon;
  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm",
        tone === "problem" ? "bg-destructive-soft" : tone === "check" ? "bg-warning-soft" : "bg-muted/60"
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "problem" ? "text-destructive-soft-foreground" : tone === "check" ? "text-warning-soft-foreground" : "text-muted-foreground"
        )}
      />
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">{children}</span>
    </div>
  );
}

/** Under the shared post: one note per network at most, worst first (can't go → a cut to check → media it drops). A
 *  network with its own post only says when it can't go, with a way to it. */
function SharedNotes({
  rows,
  own,
  media,
  onSel,
  onAddMedia,
}: {
  rows: PageRow[];
  own: OwnPosts;
  media: SocialMedia[];
  onSel: (s: Where) => void;
  onAddMedia: (kind?: SocialMedia["kind"]) => void;
}) {
  const nets = [...new Set(rows.map((r) => r.n))];
  const open = nets.filter((n) => !own[n]);
  const notes = nets.flatMap((n) => {
    const of = rows.filter((r) => r.n === n);
    const bad = of.find((r) => r.problems.length);
    if (bad) {
      const p = bad.problems[0];
      return [
        <Note key={n} tone="problem">
          {p.text}.
          {p.add && !own[n] ? (
            <Button variant="link" className={NOTE_LINK} onClick={() => onAddMedia(p.add)}>
              {p.add === "video" ? "Add a video" : "Add a photo"}
            </Button>
          ) : (
            p.fix !== "write" || own[n] ? (
              <Button variant="link" className={NOTE_LINK} onClick={() => onSel(n)}>
                {own[n] ? `Open ${brand(n)}` : `Edit ${brand(n)} text`}
              </Button>
            ) : null
          )}
        </Note>,
      ];
    }
    if (own[n]) return [];
    const cut = of.find((r) => r.check);
    if (cut)
      return [
        <Note key={n} tone="check">
          Saella shortened the {brand(n)} text.
          <Button variant="link" className={NOTE_LINK} onClick={() => onSel(n)}>
            Check it
          </Button>
        </Note>,
      ];
    const note = mediaNote(n, media, of[0].adapted.media, open);
    return note ? [<Note key={n} tone="info">{note}</Note>] : [];
  });
  return notes.length ? <div className="flex flex-col gap-2">{notes}</div> : null;
}

/** On one network: what still blocks its pages (each problem once), or the cut to keep. */
function NetNotes({
  rows,
  own,
  onAccept,
  onAddMedia,
}: {
  rows: PageRow[];
  own: boolean;
  onAccept: (n: SocialNetwork, text: string) => void;
  onAddMedia: (kind?: SocialMedia["kind"]) => void;
}) {
  const problems = [...new Map(rows.flatMap((r) => r.problems).map((p) => [p.text, p])).values()];
  if (problems.length)
    return (
      <div className="flex flex-col gap-2">
        {problems.map((p) => (
          <Note key={p.text} tone="problem">
            {p.text}.
            {p.add && (
              <Button variant="link" className={NOTE_LINK} onClick={() => onAddMedia(p.add)}>
                {p.add === "video" ? "Add a video" : "Add a photo"}
              </Button>
            )}
          </Note>
        ))}
      </div>
    );
  const cut = !own ? rows.find((r) => r.check && r.adapted.cut) : undefined;
  if (cut)
    return (
      <Note tone="check">
        Saella {cut.adapted.cut!.text}. Check it.
        <Button variant="link" className={NOTE_LINK} onClick={() => onAccept(cut.n, cut.adapted.text)}>
          <CheckIcon data-icon="inline-start" />
          Keep it
        </Button>
      </Note>
    );
  return null;
}
