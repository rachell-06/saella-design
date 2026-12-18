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
import { isAiMedia, mediaNote, type Look, type OwnPost, type OwnPosts, type PagePosts, type PageRow } from "./compose-model";
import { NetworkRail, pageName, type RailSel } from "./page-rail";

/** A fix inside a note: neutral ink, no underline; a hover background shows it is clickable. */
const NOTE_LINK = "-mx-1 h-auto rounded-sm border-0 px-1 py-0 text-sm font-medium text-foreground hover:bg-foreground/5 hover:no-underline";

/** Where an edit lands: the shared post, one network, or one page's own post (page id). */
export type Where = RailSel;
/** Media Saella is making right now, and the posts it goes into ("shared" or a network). */
export type Making = { kind: SocialMedia["kind"]; slots: ("shared" | SocialNetwork)[] };

// Step 2 · Write (designer 2026-12-09, network lock as in the live app; page locks 2026-12-17). Left rail: "All
// networks" (the shared post), then each picked network with a lock toggle, its pages under it with the same lock. A
// network follows the shared post (Saella fits it, adapt.ts) until it is locked: then it has its own text and media.
// A page takes its network's version until it is locked: then it has its own, opened from its row. Editing a network
// that still follows asks first (the screen's confirm). What each network does with the post (drops a photo, needs a video, a cut to check) is said under the
// editor, with its fix. Saella's panel sits on the right (`aside`).
export function StepWrite({
  rows,
  sel,
  onSel,
  text,
  media,
  own,
  pageOwn,
  onEdit,
  onAddMedia,
  onLock,
  onPageLock,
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
  /** Pages with their own post, by page id. */
  pageOwn: PagePosts;
  /** An edit to the post shown: the shared one, a network's (one that follows the shared post asks to lock first), or a
   *  locked page's. */
  onEdit: (where: Where, edit: (p: OwnPost) => OwnPost) => void;
  /** Add a photo or video to the shared post or a network's (`kind`: only what a fix needs). */
  onAddMedia: (where: Where, kind?: SocialMedia["kind"]) => void;
  /** The rail's lock toggle and the header's button: true locks, false goes back to the shared post (asks). */
  onLock: (n: SocialNetwork, lock: boolean) => void;
  /** A page's lock: true gives it its own post, false goes back to its network's (asks). */
  onPageLock: (id: number, lock: boolean) => void;
  making: Making[];
  aiMade: boolean;
  onAiMade: (on: boolean) => void;
  onAccept: (n: SocialNetwork, text: string) => void;
  /** Next was tried with nothing written. */
  error: boolean;
  aside: React.ReactNode;
}) {
  const nets = [...new Set(rows.map((r) => r.n))];
  /** Rows that take their network's version (not a page's own post). */
  const following = rows.filter((r) => !r.pageOwn);
  // Networks that take the shared post: not locked, and some page still takes the network's version.
  const open = nets.filter((n) => !own[n] && following.some((r) => r.n === n));
  const page = typeof sel === "number" ? rows.find((r) => r.a.id === sel && r.pageOwn) : undefined;
  const net = page ? page.n : sel === "all" || typeof sel === "number" ? null : sel;
  // The rows the editor shows: the page open, or the network's pages that take its version.
  const netRows = page ? [page] : net ? following.filter((r) => r.n === net) : [];
  const first = netRows[0];
  const isOwn = !!page || (!!net && !!own[net]);
  const pageList = rows.filter((r) => r.pageOwn).map((r) => pageOwn[r.a.id]).filter(Boolean);
  // Media Saella made is labelled on its own (designer 2026-12-10, AC-SOC-P-06): networks ask for AI content to be
  // disclosed, so there is nothing to tick, only a note. Media the user brings keeps the choice.
  const ownList = [...Object.values(own), ...pageList];
  const saellaMade = media.some(isAiMedia) || ownList.some((o) => o?.media.some(isAiMedia));
  const hasContent = text.trim().length > 0 || media.length > 0 || ownList.some((p) => p!.text.trim() || p!.media.length);
  const anyMedia = media.length > 0 || ownList.some((p) => p!.media.length > 0);

  const shown = first ? first.adapted.text : text;
  const shownMedia = first ? first.adapted.media : media;
  const max = net ? NETWORK_RULES[net].maxText : Math.min(...(open.length ? open : nets).map((n) => NETWORK_RULES[n].maxText));
  // The tile Saella is making shows where it will land: this network's own post, or the shared one when the network
  // (or "All") follows it and takes that kind.
  // A page's own post never takes Saella's media (it changes only when the user edits it).
  const slot = page ? null : net && isOwn ? net : "shared";
  const takes = (k: SocialMedia["kind"]) => (net ? (k === "video" ? NETWORK_RULES[net].video : NETWORK_RULES[net].maxImages > 0) : true);
  const pending = slot ? making.filter((m) => m.slots.includes(slot) && takes(m.kind)) : [];
  const allDrafts = netRows.length > 0 && netRows.every((r) => r.drafts);
  // Red only where it blocks something written (designer 2026-12-17): a version with nothing in it stays quiet (no
  // "Nothing for X yet", no "needs a photo") until Next is tried; the empty box says it. The problems themselves still
  // count for Review and Send.
  const blank = (r: PageRow) => !r.drafts && !r.adapted.text.trim() && !r.adapted.media.length;
  const look = (r: PageRow): Look => (r.problems.length > 0 && (error || !blank(r)) ? "problem" : r.check ? "check" : null);
  const netLookOf = (n: SocialNetwork): Look => {
    const looks = rows.filter((r) => r.n === n).map(look);
    return looks.includes("problem") ? "problem" : looks.includes("check") ? "check" : null;
  };
  const sharedHas = text.trim().length > 0 || media.length > 0;
  const shownHas = shown.trim().length > 0 || shownMedia.length > 0;

  return (
    // Fills the height between the stepper and the footer (designer 2026-12-10: no empty space under the columns);
    // each column scrolls inside when it runs long: the rail, the editor column, Saella's panel.
    <div className="flex min-h-0 flex-1 items-stretch gap-6">
      <section aria-label="Post" className="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-card border bg-card">
        {/* w-64 (was w-60): page rows carry a lock too (2026-12-17), so names keep room. */}
        <div className="w-64 shrink-0 overflow-y-auto border-r">
          <NetworkRail
            nets={nets.map((n) => {
              const list = rows.filter((r) => r.n === n);
              return {
                n,
                pages: list.length,
                locked: !!own[n],
                empty: list.every((r) => r.pageOwn),
                look: netLookOf(n),
                list: list.map((r) => ({ id: r.a.id, name: pageName(r.a), locked: r.pageOwn, look: look(r), account: r.a })),
              };
            })}
            selected={sel}
            onSelect={onSel}
            onLock={onLock}
            onPageLock={onPageLock}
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
                aria-label={page ? `Post for ${pageName(page.a)}` : net ? `Post for ${brand(net)}` : "Shared post"}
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

          {net
            ? (shownHas || error) && (
                <NetNotes rows={netRows} own={isOwn} onAccept={onAccept} onAddMedia={(k) => onAddMedia(page ? page.a.id : isOwn ? net : "all", k)} />
              )
            : sharedHas && <SharedNotes rows={rows} own={own} media={media} onSel={onSel} onAddMedia={(k) => onAddMedia("all", k)} />}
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

/** Under the shared post, only for the networks that take it (designer 2026-12-17: a locked network or page shows its
 *  problem as the rail's red mark and in its own box, not here). Missing photos / videos are one note for all, with one
 *  fix; anything else is one note per network, worst first (can't go → a cut to check → media it drops). */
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
  const following = rows.filter((r) => !r.pageOwn);
  const nets = [...new Set(following.map((r) => r.n))];
  const open = nets.filter((n) => !own[n]);
  // Each open network's first problem; the missing-media ones share one note.
  const firsts = open.flatMap((n) => {
    const p = following.find((r) => r.n === n && r.problems.length)?.problems[0];
    return p ? [{ n, p }] : [];
  });
  const needMedia = firsts.filter((x) => x.p.add);
  const add = needMedia.some((x) => x.p.add === "video") ? "video" : "image";
  const notes = [
    ...(needMedia.length
      ? [
          <Note key="media" tone="problem">
            {needMedia.map((x) => `${x.p.text}.`).join(" ")}
            <Button variant="link" className={NOTE_LINK} onClick={() => onAddMedia(add)}>
              {add === "video" ? "Add a video" : "Add a photo"}
            </Button>
          </Note>,
        ]
      : []),
  ];
  notes.push(...open.flatMap((n) => {
    const of = following.filter((r) => r.n === n);
    const p = firsts.find((x) => x.n === n)?.p;
    if (p?.add) return [];
    if (p)
      return [
        <Note key={n} tone="problem">
          {p.text}.
          {p.fix !== "write" && (
            <Button variant="link" className={NOTE_LINK} onClick={() => onSel(n)}>
              Edit {brand(n)} text
            </Button>
          )}
        </Note>,
      ];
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
  }));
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
