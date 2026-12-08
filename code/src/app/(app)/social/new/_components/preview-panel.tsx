"use client";

import { CheckIcon, CircleAlertIcon, ImageIcon, PencilIcon, PlusIcon, SparklesIcon, TriangleAlertIcon, VideoIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Hint } from "@/components/saella/hint";
import type { SocialAccount, SocialNetwork } from "@/lib/mock/social";
import { useFocusReturn } from "@/lib/use-focus-return";
import { SCROLL_STICKY_SIDE } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import type { Adapted, Problem } from "../../_components/adapt";
import { NetworkIcon } from "../../_components/network-icon";
import { PostPreview, type PreviewMedia } from "../../_components/post-preview";
import { brand, NETWORK_RULES, textLength } from "../../_components/rules";
import { NEW_TIKTOK, TiktokCard, type TiktokChoice } from "./tiktok-card";

/** `check`: Saella cut some of the words to fit this network and the user hasn't kept or edited it yet. `drafts`: every
 *  page of this network goes to TikTok drafts, so only the video goes (no caption to preview, check or edit). */
export type NetworkRow = { n: SocialNetwork; adapted: Adapted; final: string; problems: Problem[]; check: boolean; pages: SocialAccount[]; drafts?: boolean };

// The composer's right column (designer 2026-12-04): the post as each picked network shows it, one network at a time
// behind its mark. A network with a problem carries a red dot on its tab, and its fix sits above the preview; a network
// whose text Saella cut carries an amber dot until the user keeps the cut or edits it (QC 2026-12-07, AC-SOC-P-02).
// One network's text is edited in a modal (designer 2026-12-07; was a box under the preview, a long scroll down the
// page): `opened[n]` opens it, Save applies, Cancel / Esc keep the text as it was.
export function PreviewPanel({
  rows,
  hasContent,
  active,
  onActive,
  overrides,
  onOverride,
  opened,
  onOpened,
  onPickMedia,
  onAddPages,
  onAccept,
  tiktokDrafts,
  onTiktokDraft,
  tiktok,
  onTiktok,
  tried,
  aiMade,
  when = "Just now",
}: {
  rows: NetworkRow[];
  hasContent: boolean;
  /** The network shown; falls back to the first one. */
  active: SocialNetwork | null;
  onActive: (n: SocialNetwork) => void;
  overrides: Partial<Record<SocialNetwork, string>>;
  /** The user's own words for one network; null goes back to Saella's version. */
  onOverride: (n: SocialNetwork, text: string | null) => void;
  opened: Partial<Record<SocialNetwork, boolean>>;
  onOpened: (n: SocialNetwork, open: boolean) => void;
  onPickMedia: (kind: "image" | "video", n: SocialNetwork) => void;
  onAddPages: () => void;
  /** The user keeps Saella's shortened text for this network (the text they saw). */
  onAccept: (n: SocialNetwork, text: string) => void;
  /** TikTok pages set to "Send to TikTok drafts" instead of posting (PRD-12 AC-SOC-P-09), by account id. */
  tiktokDrafts: readonly number[];
  onTiktokDraft: (accountId: number, drafts: boolean) => void;
  /** Each TikTok page's choices on its TikTok card (AC-SOC-P-11), by account id. */
  tiktok: Readonly<Record<number, TiktokChoice>>;
  onTiktok: (accountId: number, c: TiktokChoice) => void;
  /** A send was tried: the TikTok card says what's missing. */
  tried: boolean;
  /** The media is marked as made with AI: Instagram's preview shows its label (AC-SOC-P-06). */
  aiMade: boolean;
  /** The time the previews show: when it goes out ("Tomorrow, 9:00 AM"), or "Just now" for Publish now (L7). */
  when?: string;
}) {
  const cur = rows.find((r) => r.n === active) ?? rows[0];
  const ready = rows.filter((r) => !r.problems.length && !r.check).length;
  const editRow = hasContent ? rows.find((r) => opened[r.n]) : undefined;

  return (
    <aside aria-labelledby="np-preview" className={cn("flex min-w-0 flex-col gap-3 rounded-card border bg-card p-4 lg:sticky lg:top-4", SCROLL_STICKY_SIDE)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="np-preview" className="font-heading text-base font-medium">
          Preview
        </h2>
        {hasContent && rows.length > 1 && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {ready} of {rows.length} ready
          </span>
        )}
      </div>

      {!cur ? (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-muted/40 px-4 py-10 text-center">
          <p className="text-sm text-muted-foreground">Add pages to see how it looks</p>
          <Button variant="outline" size="sm" onClick={onAddPages}>
            <PlusIcon data-icon="inline-start" />
            Add pages
          </Button>
        </div>
      ) : !hasContent ? (
        <p className="rounded-lg bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">Start writing, or use Write with Saella.</p>
      ) : (
        <Tabs value={cur.n} onValueChange={(v) => onActive(v as SocialNetwork)} className="gap-3">
          <TabsList aria-label="Networks">
            {rows.map((r) => (
              <TabsTrigger
                key={r.n}
                value={r.n}
                aria-label={r.problems.length ? `${brand(r.n)}, needs a fix` : r.check ? `${brand(r.n)}, check the shortened text` : brand(r.n)}
                className="flex-none px-2"
              >
                {/* The hint sits on the mark, not the tab: a tooltip trigger would take over the tab's data-state. */}
                <Hint label={brand(r.n)}>
                  <span className="relative">
                    <NetworkIcon network={r.n} size={20} className="size-5" />
                    {(r.problems.length > 0 || r.check) && (
                      <span
                        aria-hidden
                        className={cn("absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-card", r.problems.length ? "bg-destructive" : "bg-warning")}
                      />
                    )}
                  </span>
                </Hint>
              </TabsTrigger>
            ))}
          </TabsList>
          {rows.map(({ n, adapted, final, problems, check, pages, drafts }) => {
            const edited = overrides[n] !== undefined;
            // While the cut waits for the user it is said in its own line above, not again in the notes.
            const pending = check && !problems.length;
            const notes = pending ? adapted.notes.filter((x) => x !== adapted.cut) : adapted.notes;
            return (
              <TabsContent key={n} value={n} className="flex flex-col gap-3">
                {/* TikTok: the TikTok card per page (AC-SOC-P-09/11): how to send, who can see it, what others may do
                    with it, and the disclosure; read from the creator's own settings. */}
                {n === "tiktok" &&
                  pages.map((a) => (
                    <TiktokCard
                      key={a.id}
                      account={a}
                      drafts={tiktokDrafts.includes(a.id)}
                      onDrafts={(on) => onTiktokDraft(a.id, on)}
                      choice={tiktok[a.id] ?? NEW_TIKTOK}
                      onChange={(c) => onTiktok(a.id, c)}
                      showErrors={tried}
                    />
                  ))}
                {problems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-destructive-soft-foreground">
                    <CircleAlertIcon className="size-4 shrink-0" aria-hidden />
                    <span className="mr-1">{problems[0].text}</span>
                    {problems
                      .filter((p) => p.add)
                      .map((p) => (
                        <Button key={p.text} variant="outline" size="sm" onClick={() => onPickMedia(p.add!, n)}>
                          {p.add === "video" ? <VideoIcon data-icon="inline-start" /> : <ImageIcon data-icon="inline-start" />}
                          {p.add === "video" ? "Add video" : "Add photo"}
                        </Button>
                      ))}
                    {problems.some((p) => p.fix === "shorten the text" || p.fix === "edit the text") && (
                      <Button variant="outline" size="sm" onClick={() => onOpened(n, true)}>
                        <PencilIcon data-icon="inline-start" />
                        {problems.some((p) => p.fix === "shorten the text") ? "Shorten text" : "Edit text"}
                      </Button>
                    )}
                  </div>
                )}
                {pending && adapted.cut && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-warning-soft-foreground">
                    <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
                    <span className="mr-1">Saella {adapted.cut.text}. Check it.</span>
                    <Button variant="outline" size="sm" onClick={() => onAccept(n, adapted.text)}>
                      <CheckIcon data-icon="inline-start" />
                      Keep it
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onOpened(n, true)}>
                      <PencilIcon data-icon="inline-start" />
                      Edit
                    </Button>
                  </div>
                )}
                <div className="rounded-lg bg-muted/40 p-3">
                  <PostPreview
                    network={n}
                    kind={pages[0].kind}
                    name={pages[0].name}
                    handle={pages[0].handle}
                    text={final}
                    media={adapted.media as PreviewMedia[]}
                    ago={when}
                    aiLabel={aiMade && adapted.media.length > 0}
                  />
                </div>
                {/* A draft has no caption to edit; its TikTok card says so (AC-SOC-P-09). */}
                {!drafts && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      {edited ? (
                        // Edited for this network only (AC-SOC-P-01): marked, with the way back.
                        <>
                          <Badge variant="secondary">Customised</Badge>
                          <Button variant="link" className="h-auto border-0 p-0 text-sm" onClick={() => onOverride(n, null)}>
                            Use Saella&apos;s version
                          </Button>
                        </>
                      ) : (
                        notes.length > 0 && (
                          <>
                            <SparklesIcon className="size-3.5 shrink-0 text-brand" aria-hidden />
                            <span className="min-w-0">
                              Saella{" "}
                              {notes.map((x, i) => (
                                <span key={x.text}>
                                  {i > 0 && ", "}
                                  {/* The network's rule on hover, so the line stays short. */}
                                  <Hint label={x.why}>
                                    <span tabIndex={x.why ? 0 : undefined} className={cn(x.why && "underline decoration-dotted underline-offset-2")}>
                                      {x.text}
                                    </span>
                                  </Hint>
                                </span>
                              ))}
                            </span>
                          </>
                        )
                      )}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => onOpened(n, true)}>
                      <PencilIcon data-icon="inline-start" />
                      Edit content
                    </Button>
                  </div>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}

      <EditTextDialog
        // A fresh draft each time it opens on a network.
        key={editRow?.n ?? "none"}
        row={editRow}
        edited={!!editRow && overrides[editRow.n] !== undefined}
        onClose={() => editRow && onOpened(editRow.n, false)}
        onSave={(t) => {
          if (!editRow) return;
          // The text changes in the composer at once (it goes out with the post), so no spinner; the toast says it took
          // (designer 2026-12-07: Save closed with no word).
          if (t !== editRow.final) {
            onOverride(editRow.n, t);
            toast.success(`${brand(editRow.n)} text updated`);
          } else if (editRow.check) {
            // Saved as Saella cut it: that's keeping the cut.
            onAccept(editRow.n, editRow.adapted.text);
            toast.success(`Kept Saella's ${brand(editRow.n)} text`);
          }
          onOpened(editRow.n, false);
        }}
        onReset={() => {
          if (!editRow) return;
          onOverride(editRow.n, null);
          onOpened(editRow.n, false);
          toast.success(`${brand(editRow.n)} is back to Saella's version`);
        }}
      />
    </aside>
  );
}

/** One network's own text, in a modal: the box, its count against the network's limit, Save. */
function EditTextDialog({
  row,
  edited,
  onClose,
  onSave,
  onReset,
}: {
  row: NetworkRow | undefined;
  /** The user already has their own words for this network: offer Saella's version back. */
  edited: boolean;
  onClose: () => void;
  onSave: (text: string) => void;
  onReset: () => void;
}) {
  const [text, setText] = useState(row?.final ?? "");
  const focusReturn = useFocusReturn();
  if (!row) return null;
  const b = brand(row.n);
  const max = NETWORK_RULES[row.n].maxText;
  const over = textLength(text) > max;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" {...focusReturn}>
        <DialogHeader>
          <DialogTitle>Edit {b} text</DialogTitle>
          <DialogDescription>Only the {b} version changes. Your main text stays.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Textarea
            aria-label={`${b} text`}
            aria-invalid={over || undefined}
            value={text}
            className="max-h-[50vh] min-h-40"
            onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
            onChange={(e) => setText(e.target.value)}
          />
          <span className={cn("self-end text-xs tabular-nums", over ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
            {textLength(text).toLocaleString("en-US")} / {max.toLocaleString("en-US")} characters
          </span>
        </div>
        <DialogFooter>
          {edited && (
            <Button variant="ghost" className="sm:mr-auto" onClick={onReset}>
              Use Saella&apos;s version
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave(text)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
