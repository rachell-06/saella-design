"use client";

import { useState } from "react";
import { CalendarClockIcon, CircleAlertIcon, PencilIcon, SendIcon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DatePicker, TimePicker } from "@/components/saella/date-picker";
import { Hint } from "@/components/saella/hint";
import type { SocialAccount, SocialNetwork } from "@/lib/mock/social";
import { NetworkIcon } from "../../_components/network-icon";
import { PostPreview, type PreviewMedia } from "../../_components/post-preview";
import { brand } from "../../_components/rules";
import { BestTimeDialog } from "./best-time-dialog";
import { awayText, needsPick, pagesWord, type AwayPage, type PageRow, type PickedAt, type When } from "./compose-model";
import { PageRail, pageName } from "./page-rail";
import { NEW_TIKTOK, TiktokConsent, TiktokSettings, type TiktokChoice } from "./tiktok-card";

const NOTE_LINK = "-mx-1 h-auto rounded-sm border-0 px-1 py-0 text-sm font-medium text-foreground hover:bg-muted hover:no-underline";

/** One network's time on the When card: its pages share it. `error`: the time can't work; `clash`: its pages that
 *  already have a post then. */
export type NetTime = { n: SocialNetwork; pages: number; at: PickedAt; error: string | null; clash: SocialAccount[] };

export type WhenProps = {
  when: When;
  onWhen: (w: When) => void;
  /** Schedule: a time per network instead of one for every page. */
  perNet: boolean;
  onPerNet: (on: boolean) => void;
  shared: PickedAt;
  onShared: (at: PickedAt) => void;
  /** The one time can't work ("Pick a time in the future"). */
  sharedError: string | null;
  /** Each picked network, in order; in "Same time for all" only their clashes show. */
  nets: NetTime[];
  onNet: (n: SocialNetwork, at: PickedAt) => void;
  /** From the Best time heatmap (best-time-dialog.tsx): one time for all, or a time per network. */
  onBestAll: (at: PickedAt) => void;
  onBestPerNet: (times: Partial<Record<SocialNetwork, PickedAt>>) => void;
  /** A clash's fix: this network moves to its next best free time. */
  onBestOne: (n: SocialNetwork) => void;
  minDate: string;
  label: string;
  onSend: () => void;
  sending: boolean;
  /** Saella is still at work on the post: the button waits, the line under it says for what. */
  waiting?: string;
  /** Every page has a problem: the button goes to Write instead of sending. */
  stuck: boolean;
  /** Some pages are left out (a problem on Write): the button sends the rest. */
  partial: boolean;
  /** A TikTok account posts: TikTok's agreement line under the button; `branded` names the Branded Content Policy. */
  consent: { branded: boolean } | null;
};

// Step 3 · Review & send (designer 2026-12-09): the pages on the left (as on Write), the selected page's preview in the
// middle (TikTok: its phone beside its own settings), When on the right with the one send button.
export function StepReview({
  rows,
  sel,
  onSel,
  choices,
  onChoice,
  onDrafts,
  tried,
  aiMade,
  previewWhen,
  onFix,
  away,
  onFixAway,
  when,
}: {
  rows: PageRow[];
  sel: number | null;
  onSel: (id: number) => void;
  choices: Readonly<Record<number, TiktokChoice>>;
  onChoice: (id: number, c: TiktokChoice) => void;
  onDrafts: (id: number, on: boolean) => void;
  tried: boolean;
  aiMade: boolean;
  /** The time a page's preview shows: when it goes out. */
  previewWhen: (r: PageRow) => string;
  /** Back to Write on this page, to fix what blocks it. */
  onFix: (id: number) => void;
  /** Pages the post was for that can't take it now; `onFixAway` goes to Pages, where Connect is. */
  away: AwayPage[];
  onFixAway: () => void;
  when: WhenProps;
}) {
  const row = rows.find((r) => r.a.id === sel) ?? rows[0];
  const picks = rows.filter((r) => needsPick(r, choices));
  const out = rows.filter((r) => r.problems.length);

  const mark = (a: SocialAccount) => {
    const r = rows.find((x) => x.a.id === a.id)!;
    if (r.problems.length) return <CircleAlertIcon role="img" aria-label="Left out" className="size-4 shrink-0 text-destructive-soft-foreground" />;
    if (needsPick(r, choices)) return <span role="img" aria-label="Needs a pick" className="size-2 shrink-0 rounded-full bg-warning" />;
    return null;
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-label="Preview" className="flex min-w-0 items-start gap-4">
        <PageRail label="Pages in this post" pages={rows.map((r) => r.a)} selected={row?.a.id ?? null} onSelect={onSel} markOf={mark} className="sticky top-6 w-58 shrink-0 rounded-card border bg-card p-2" />

        {row && (
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {/* One warning line at most above the preview (designer 2026-12-09): this page's problem when it has one, else
                the summary. The rail's marks show which other pages are out. */}
            {row.problems.length > 0 ? (
              <p role="note" className="flex flex-wrap items-center gap-x-1.5 text-sm">
                <CircleAlertIcon aria-hidden className="size-4 shrink-0 text-destructive-soft-foreground" />
                {row.problems[0].text}.
                <Button variant="link" className={NOTE_LINK} onClick={() => onFix(row.a.id)}>
                  <PencilIcon data-icon="inline-start" />
                  Fix in Write
                </Button>
              </p>
            ) : (picks.length > 0 || out.length > 0 || away.length > 0) && (
              <div className="flex flex-col gap-1 text-sm">
                {picks.length > 0 && (
                  <p className="flex items-center gap-2">
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
                    {picks.length === 1 ? `${pageName(picks[0].a)} needs a pick.` : `${picks.length} TikTok accounts need a pick.`}
                  </p>
                )}
                {out.length > 0 && (
                  <p className="flex items-center gap-2">
                    <CircleAlertIcon aria-hidden className="size-4 shrink-0 text-destructive-soft-foreground" />
                    {out.length === 1 ? `${pageName(out[0].a)} is left out.` : `${out.length} pages are left out.`}
                    <Button variant="link" className={NOTE_LINK} onClick={() => onFix(out[0].a.id)}>
                      Fix it
                    </Button>
                  </p>
                )}
                {away.length > 0 && (
                  <p className="flex items-center gap-2">
                    <CircleAlertIcon aria-hidden className="size-4 shrink-0 text-destructive-soft-foreground" />
                    {awayText(away)}
                    {away.some((p) => p.fix) && (
                      <Button variant="link" className={NOTE_LINK} onClick={onFixAway}>
                        Fix it
                      </Button>
                    )}
                  </p>
                )}
              </div>
            )}

            {row.n === "tiktok" ? (
              // TikTok: a small phone beside this account's settings; too narrow, the settings go on top.
              <div className="flex flex-wrap-reverse overflow-hidden rounded-card border bg-card">
                <div className="flex flex-[1_0_12.5rem] items-start justify-center bg-muted/40 p-4">
                  <PostPreview
                    key={row.a.id}
                    network="tiktok"
                    name={row.a.name}
                    handle={row.a.handle}
                    kind={row.a.kind}
                    text={row.final}
                    media={row.adapted.media as PreviewMedia[]}
                    ago={previewWhen(row)}
                    compact
                  />
                </div>
                <div className="min-w-0 flex-[999_1_15rem] p-5">
                  <TiktokSettings
                    key={row.a.id}
                    account={row.a}
                    photo={!row.adapted.media.some((m) => m.kind === "video") && row.adapted.media.length > 0}
                    drafts={row.drafts}
                    onDrafts={(on) => onDrafts(row.a.id, on)}
                    choice={choices[row.a.id] ?? NEW_TIKTOK}
                    onChange={(c) => onChoice(row.a.id, c)}
                    showErrors={tried}
                  />
                </div>
              </div>
            ) : (
              <div className="flex justify-center rounded-card border bg-muted/40 p-7">
                <PostPreview
                  key={row.a.id}
                  network={row.n}
                  name={row.a.name}
                  handle={row.a.handle}
                  kind={row.a.kind}
                  text={row.final}
                  media={row.adapted.media as PreviewMedia[]}
                  ago={previewWhen(row)}
                  aiLabel={aiMade && row.adapted.media.length > 0}
                />
              </div>
            )}
          </div>
        )}
      </section>

      <WhenCard {...when} />
    </div>
  );
}

// When (designer 2026-12-09 sketch): Now or Schedule; Schedule at one time for every page or a time per network (pages
// of one network share one). Saella's free help: "Best time" on the open choice's row opens a heatmap of when people
// react most (designer 2026-12-17), on "All" for Same time for all, on the first network for A time per network
// (designer 2026-12-18: one dialog for both). A past time says so on its row; a page that already has a post then says so with a one-tap fix. Never a
// disabled button.
function WhenCard({
  when,
  onWhen,
  perNet,
  onPerNet,
  shared,
  onShared,
  sharedError,
  nets,
  onNet,
  onBestAll,
  onBestPerNet,
  onBestOne,
  minDate,
  label,
  onSend,
  sending,
  waiting,
  stuck,
  partial,
  consent,
}: WhenProps) {
  // The heatmap, opened from Same time for all ("all") or A time per network ("net").
  const [bestFrom, setBestFrom] = useState<"all" | "net" | null>(null);
  // "Fix in Write" only leads back there, so it never waits.
  const held = !!waiting && !stuck;
  const button = (
    <Button size="lg" className="w-full" disabled={sending || held} aria-busy={sending || held || undefined} onClick={onSend}>
      {sending || held ? <Spinner data-icon="inline-start" /> : stuck ? <PencilIcon data-icon="inline-start" /> : when === "now" ? <SendIcon data-icon="inline-start" /> : <CalendarClockIcon data-icon="inline-start" />}
      {label}
    </Button>
  );
  // Saella's free help sits on the open choice's own row (designer 2026-12-10); the same heatmap for both.
  const best = (from: "all" | "net") => (
    <Hint label="When people react most">
      <Button variant="ai" size="xs" className="ml-auto" onClick={() => setBestFrom(from)}>
        <SparklesIcon data-icon="inline-start" />
        Best time
      </Button>
    </Hint>
  );
  const clashLine = (t: NetTime, withNet: boolean) =>
    t.clash.length > 0 && (
      <div key={t.n} className="flex gap-1.5 text-sm">
        <span className="flex h-5 shrink-0 items-center gap-1">
          <TriangleAlertIcon className="size-4 text-warning-soft-foreground" aria-hidden />
          {withNet && <NetworkIcon network={t.n} size={14} />}
        </span>
        <p className="min-w-0">
          {withNet && <span className="sr-only">{brand(t.n)}: </span>}
          {t.clash.length === 1 ? pageName(t.clash[0]) : `${t.clash.length} pages`} {t.clash.length === 1 ? "has" : "have"} a post then.{" "}
          <Button variant="link" className={NOTE_LINK} onClick={() => onBestOne(t.n)}>
            Use best time
          </Button>
        </p>
      </div>
    );
  return (
    <aside aria-labelledby="np-when" className="sticky top-6 flex flex-col gap-3 rounded-card border bg-card p-5">
      <h2 id="np-when" className="font-heading text-base font-medium">
        When
      </h2>
      <Tabs value={when} onValueChange={(v) => onWhen(v as When)} className="gap-4">
        <TabsList variant="default" className="w-full">
          <TabsTrigger value="now">Now</TabsTrigger>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
        </TabsList>
        <TabsContent value="now" className="sr-only">
          Goes out right away.
        </TabsContent>
        <TabsContent value="schedule" className="flex flex-col gap-4">
          <RadioGroup value={perNet ? "net" : "same"} onValueChange={(v) => onPerNet(v === "net")} aria-label="Time" className="gap-4">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <RadioGroupItem value="same" id="np-same" />
                <Label htmlFor="np-same" className="font-normal">
                  Same time for all
                </Label>
                {!perNet && best("all")}
              </div>
              {!perNet && (
                <div className="flex flex-col gap-2 pl-6">
                  <Picker id="np-at" label="" at={shared} min={minDate} invalid={!!sharedError} onChange={onShared} />
                  {sharedError && <FieldError id="np-at-error">{sharedError}</FieldError>}
                  {nets.map((t) => clashLine(t, true))}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <RadioGroupItem value="net" id="np-net" />
                <Label htmlFor="np-net" className="font-normal">
                  A time per network
                </Label>
                {perNet && best("net")}
              </div>
              {perNet && (
                <ul aria-label="Time per network" className="flex flex-col gap-3 pl-6">
                  {nets.map((t) => (
                    <li key={t.n} className="flex flex-col gap-1.5">
                      <span className="flex items-center gap-2 text-sm">
                        <NetworkIcon network={t.n} size={14} />
                        <span className="font-medium">{brand(t.n)}</span>
                        <span className="text-muted-foreground">{pagesWord(t.pages)}</span>
                      </span>
                      <Picker id={`np-at-${t.n}`} label={`${brand(t.n)} `} at={t.at} min={minDate} invalid={!!t.error} onChange={(at) => onNet(t.n, at)} />
                      {t.error && <FieldError id={`np-at-${t.n}-error`}>{t.error}</FieldError>}
                      {clashLine(t, false)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </RadioGroup>
        </TabsContent>
      </Tabs>
      <Separator className="my-1" />
      {partial ? <Hint label="Pages with a problem are left out">{button}</Hint> : button}
      {waiting && (
        <p role="status" className="text-sm text-muted-foreground">
          {waiting}
        </p>
      )}
      {consent && <TiktokConsent branded={consent.branded} />}
      <BestTimeDialog
        open={bestFrom !== null}
        onOpenChange={(o) => !o && setBestFrom(null)}
        networks={nets.map((t) => t.n)}
        start={bestFrom ?? "all"}
        onUseAll={onBestAll}
        onUsePerNet={onBestPerNet}
      />
    </aside>
  );
}

/** A day and a time side by side; `label` names the network for screen readers ("Instagram date"). Its error line has
 *  the id `<id>-error`. */
function Picker({ id, label, at, min, invalid, onChange }: { id: string; label: string; at: PickedAt; min: string; invalid: boolean; onChange: (at: PickedAt) => void }) {
  const error = invalid ? `${id}-error` : undefined;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
      <DatePicker id={`${id}-date`} aria-describedby={error} aria-label={`${label}Date`} value={at.date} min={min} invalid={invalid} onChange={(date) => onChange({ ...at, date })} className="gap-1 px-2" />
      <Label htmlFor={id} className="sr-only">
        {label}Time
      </Label>
      <TimePicker id={id} aria-describedby={error} value={at.time} invalid={invalid} onChange={(time) => onChange({ ...at, time })} className="gap-1 pl-2" />
    </div>
  );
}
