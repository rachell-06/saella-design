"use client";

import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Hint } from "@/components/saella/hint";
import { TIKTOK_AUDITED, TIKTOK_PRIVACY, tiktokCreators, type SocialAccount } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { AccountAvatar } from "../../_components/shared";

/** One TikTok page's choices for this post (TikTok Content Sharing Guidelines, PRD-12 AC-SOC-P-11). Who can see it has
 *  no default; Comment, Duet and Stitch start off; disclosure starts off. */
export type TiktokChoice = {
  privacy: string | null;
  comment: boolean;
  duet: boolean;
  stitch: boolean;
  disclose: boolean;
  yourBrand: boolean;
  branded: boolean;
};
export const NEW_TIKTOK: TiktokChoice = { privacy: null, comment: false, duet: false, stitch: false, disclose: false, yourBrand: false, branded: false };

/** What still has to be picked before this page can post; null when it's ready. */
export function tiktokMissing(c: TiktokChoice): "privacy" | "disclose" | null {
  if (!c.privacy) return "privacy";
  if (c.disclose && !c.yourBrand && !c.branded) return "disclose";
  return null;
}

/** "By posting, you agree to …": the line above the main button while a TikTok page posts (not drafts). */
export const TIKTOK_MUSIC = "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en";
export const TIKTOK_BRANDED = "https://www.tiktok.com/legal/page/global/bc-policy/en";

const PRIVATE = "SELF_ONLY";
const BRANDED_PRIVATE = "Branded content can't be private";

// The TikTok card (designer 2026-12-08, Design PRD): every control TikTok asks for, in the order its guidelines list
// them, read from the creator's own settings each time it opens. Drafts carry the video only, so the choices hide.
export function TiktokCard({
  account,
  drafts,
  onDrafts,
  choice,
  onChange,
  showErrors,
}: {
  account: SocialAccount;
  drafts: boolean;
  onDrafts: (drafts: boolean) => void;
  choice: TiktokChoice;
  onChange: (c: TiktokChoice) => void;
  /** A send was tried: say what's still missing. */
  showErrors: boolean;
}) {
  const creator = tiktokCreators[account.id];
  const id = `tt-${account.id}`;
  const missing = showErrors && !drafts ? tiktokMissing(choice) : null;
  const set = (patch: Partial<TiktokChoice>) => onChange({ ...choice, ...patch });
  const label = choice.branded ? "Paid partnership" : choice.yourBrand ? "Promotional content" : null;
  const box = (key: "comment" | "duet" | "stitch", name: string, off?: boolean) => (
    <Hint key={key} label={off ? "Turned off in TikTok" : undefined}>
      <span className="flex items-center gap-2">
        <Checkbox id={`${id}-${key}`} checked={!off && choice[key]} disabled={off} onCheckedChange={(v) => set({ [key]: v === true })} />
        <Label htmlFor={`${id}-${key}`} className={cn("font-normal", off && "opacity-60")}>
          {name}
        </Label>
      </span>
    </Hint>
  );

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-center gap-2.5">
        <AccountAvatar name={account.name} kind={account.kind} />
        <span className="flex min-w-0 flex-col">
          <span id={`${id}-title`} className="text-sm font-medium">
            Post to TikTok
          </span>
          <span className="truncate text-xs text-muted-foreground">@{creator?.nickname ?? account.handle}</span>
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={1}
          aria-label="How to send"
          value={drafts ? "drafts" : "post"}
          onValueChange={(v) => v && onDrafts(v === "drafts")}
        >
          <ToggleGroupItem value="post">Post</ToggleGroupItem>
          <ToggleGroupItem value="drafts" disabled={account.noDrafts}>
            Send to TikTok drafts
          </ToggleGroupItem>
        </ToggleGroup>
        {account.noDrafts && (
          <p className="text-xs text-muted-foreground">
            To send drafts,{" "}
            <Link href="/social/accounts" className="text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
              reconnect this account
            </Link>
            .
          </p>
        )}
      </div>

      {drafts ? (
        <p className="text-sm text-muted-foreground">Only the video goes, without a caption. Finish and post it in the TikTok app.</p>
      ) : (
        <>
          <Field data-invalid={missing === "privacy" || undefined}>
            <FieldLabel htmlFor={`${id}-privacy`}>Who can see this video</FieldLabel>
            <Select value={choice.privacy ?? ""} onValueChange={(v) => set({ privacy: v })}>
              <SelectTrigger id={`${id}-privacy`} className="w-full" aria-invalid={missing === "privacy" || undefined}>
                <SelectValue placeholder="Pick one" />
              </SelectTrigger>
              <SelectContent>
                {TIKTOK_PRIVACY.map((o) => (
                  <SelectItem key={o.value} value={o.value} disabled={(!TIKTOK_AUDITED && o.value !== PRIVATE) || (o.value === PRIVATE && choice.branded)}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {missing === "privacy" ? (
              <FieldError>Pick who can see this video.</FieldError>
            ) : (
              !TIKTOK_AUDITED && <p className="text-xs text-muted-foreground">Only me for now, until TikTok approves Saella.</p>
            )}
          </Field>

          <div role="group" aria-label="Allow" className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-sm text-muted-foreground">Allow</span>
            {box("comment", "Comment", creator?.commentOff)}
            {box("duet", "Duet", creator?.duetOff)}
            {box("stitch", "Stitch", creator?.stitchOff)}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`${id}-disclose`} className="font-normal">
                Disclose video content
              </Label>
              <Switch
                id={`${id}-disclose`}
                checked={choice.disclose}
                onCheckedChange={(v) => set(v ? { disclose: true } : { disclose: false, yourBrand: false, branded: false })}
              />
            </div>
            {choice.disclose && (
              <div className="flex flex-col gap-2 pl-0.5">
                <span className="flex items-center gap-2">
                  <Checkbox id={`${id}-brand`} checked={choice.yourBrand} onCheckedChange={(v) => set({ yourBrand: v === true })} />
                  <Label htmlFor={`${id}-brand`} className="font-normal">
                    Your brand
                  </Label>
                </span>
                <Hint label={choice.privacy === PRIVATE ? BRANDED_PRIVATE : undefined}>
                  <span className="flex w-fit items-center gap-2">
                    <Checkbox
                      id={`${id}-branded`}
                      checked={choice.branded}
                      disabled={choice.privacy === PRIVATE}
                      onCheckedChange={(v) => set({ branded: v === true })}
                    />
                    <Label htmlFor={`${id}-branded`} className={cn("font-normal", choice.privacy === PRIVATE && "opacity-60")}>
                      Branded content
                    </Label>
                  </span>
                </Hint>
                {missing === "disclose" ? (
                  <FieldError>Pick at least one.</FieldError>
                ) : (
                  label && <p className="text-xs text-muted-foreground">Your video will be labeled as &lsquo;{label}&rsquo;.</p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
