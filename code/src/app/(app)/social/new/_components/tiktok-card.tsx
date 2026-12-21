"use client";

import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Hint } from "@/components/saella/hint";
import { TIKTOK_AUDITED, TIKTOK_PRIVACY, tiktokCreators, type SocialAccount } from "@/lib/mock/social";
import { cn } from "@/lib/utils";

/** One TikTok account's choices for this post (TikTok Content Sharing Guidelines, PRD-12 AC-SOC-P-11). Each account has
 *  its own. Who can see it has no default; Comment, Duet and Stitch start off; "Promotes a brand" (`disclose`) starts off. */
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

/** What still has to be picked before this account can post; null when it's ready. */
export function tiktokMissing(c: TiktokChoice): "privacy" | "disclose" | null {
  if (!c.privacy) return "privacy";
  if (c.disclose && !c.yourBrand && !c.branded) return "disclose";
  return null;
}

/** "By posting, you agree to …": TikTok's own policy names, linked to its pages. */
const TIKTOK_MUSIC = "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en";
const TIKTOK_BRANDED = "https://www.tiktok.com/legal/page/global/bc-policy/en";
/** Ink + medium, a light background on hover, never underlined. */
const INLINE_LINK = "font-medium text-foreground rounded-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50";

/** TikTok's required agreement (Content Sharing Guidelines; in the audit video 2026-12-03), under the send button
 *  whenever a TikTok account posts (designer 2026-12-09, was at the foot of each TikTok card). Names the Branded
 *  Content Policy too when an account picked Branded content. */
export function TiktokConsent({ branded, className }: { branded: boolean; className?: string }) {
  return (
    <p className={cn("text-sm text-muted-foreground", className)}>
      By posting, you agree to TikTok&apos;s{" "}
      {branded && (
        <>
          <a href={TIKTOK_BRANDED} target="_blank" rel="noopener noreferrer" className={INLINE_LINK}>
            Branded Content Policy
          </a>{" "}
          and{" "}
        </>
      )}
      <a href={TIKTOK_MUSIC} target="_blank" rel="noopener noreferrer" className={INLINE_LINK}>
        Music Usage Confirmation
      </a>
      .
    </p>
  );
}

const PRIVATE = "SELF_ONLY";

// The TikTok settings of one account (designer 2026-12-09, beside its phone preview on Review & send): every control
// TikTok asks for, in its guidelines' order, read from the creator's own settings. Drafts carry the video only, so the
// choices hide.
export function TiktokSettings({
  account,
  photo,
  drafts,
  onDrafts,
  choice,
  onChange,
  showErrors,
}: {
  account: SocialAccount;
  /** A photo post (no video): viewers can only comment (no Duet, no Stitch). */
  photo: boolean;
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
  const brandError = missing === "disclose" ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};
  const set = (patch: Partial<TiktokChoice>) => onChange({ ...choice, ...patch });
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
    <div className="flex flex-col gap-4">
      {/* Post, or the video alone into the creator's TikTok drafts (AC-SOC-P-09). */}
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
            Send to drafts
          </ToggleGroupItem>
        </ToggleGroup>
        {account.noDrafts && (
          <p className="text-sm text-muted-foreground">
            To send drafts,{" "}
            <Link href="/social/accounts" className={INLINE_LINK}>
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
              <SelectTrigger id={`${id}-privacy`} className="w-full" aria-invalid={missing === "privacy" || undefined} aria-describedby={missing === "privacy" ? `${id}-error` : undefined}>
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
              <FieldError id={`${id}-error`}>Pick who can see this video.</FieldError>
            ) : (
              !TIKTOK_AUDITED && <p className="text-sm text-muted-foreground">Only me for now, until TikTok approves Saella.</p>
            )}
          </Field>

          <div role="group" aria-labelledby={`${id}-allow`} className="flex flex-col gap-2">
            <span id={`${id}-allow`} className="text-sm font-medium">
              Viewers can
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {box("comment", "Comment", creator?.commentOff)}
              {/* A photo post takes comments only (TikTok guidelines). */}
              {!photo && box("duet", "Duet", creator?.duetOff)}
              {!photo && box("stitch", "Stitch", creator?.stitchOff)}
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="flex flex-col gap-0.5">
                <Label htmlFor={`${id}-disclose`}>Promotes a brand</Label>
                <span className="text-sm text-muted-foreground">TikTok adds a label to the video.</span>
              </span>
              <Switch
                id={`${id}-disclose`}
                checked={choice.disclose}
                onCheckedChange={(v) => set(v ? { disclose: true } : { disclose: false, yourBrand: false, branded: false })}
              />
            </div>
            {choice.disclose && (
              <div role="group" aria-label="Whose brand" className="flex flex-col gap-3">
                <span className="flex items-start gap-2">
                  <Checkbox id={`${id}-brand`} {...brandError} className="mt-0.5" checked={choice.yourBrand} onCheckedChange={(v) => set({ yourBrand: v === true })} />
                  <span className="flex flex-col gap-0.5">
                    <Label htmlFor={`${id}-brand`} className="font-normal">
                      Your brand
                    </Label>
                    <span className="text-sm text-muted-foreground">Labeled &ldquo;Promotional content&rdquo;</span>
                  </span>
                </span>
                <Hint label={choice.privacy === PRIVATE ? "Branded content can't be private" : undefined}>
                  <span className="flex w-fit items-start gap-2">
                    <Checkbox
                      id={`${id}-branded`}
                      {...brandError}
                      className="mt-0.5"
                      checked={choice.branded}
                      disabled={choice.privacy === PRIVATE}
                      onCheckedChange={(v) => set({ branded: v === true })}
                    />
                    <span className={cn("flex flex-col gap-0.5", choice.privacy === PRIVATE && "opacity-60")}>
                      <Label htmlFor={`${id}-branded`} className="font-normal">
                        Branded content
                      </Label>
                      <span className="text-sm text-muted-foreground">Paid by another brand. Can&apos;t be &ldquo;Only me&rdquo;.</span>
                    </span>
                  </span>
                </Hint>
                {missing === "disclose" && <FieldError id={`${id}-error`}>Pick at least one.</FieldError>}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
