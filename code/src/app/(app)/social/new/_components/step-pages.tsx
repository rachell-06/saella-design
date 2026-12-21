"use client";

import Link from "next/link";
import { InfoIcon, LockIcon, PlugIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Hint } from "@/components/saella/hint";
import { SUPPORTED_NETWORKS, type SocialAccount, type SocialCollection } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { blockedReason } from "../../_components/adapt";
import { NetworkIcon } from "../../_components/network-icon";
import { brand } from "../../_components/rules";
import { AccountAvatar } from "../../_components/shared";
import { CollectionPicker } from "./collection-picker";

// Step 1 · Pages (designer 2026-12-09): the collection every post needs and an optional name, then where it goes. Pages
// grouped by network with what each network takes; every connected page starts ticked. Next without a collection or a
// page says so under the field, never a dead button. No "Ask Saella" here: Saella's offer sits in the empty editor.
export function StepPages({
  accounts,
  picked,
  onToggle,
  onToggleAll,
  onFix,
  collections,
  collection,
  onCollection,
  onCreateCollection,
  collectionOpen,
  onCollectionOpen,
  title,
  onTitle,
  errors,
}: {
  accounts: readonly SocialAccount[];
  /** Picked page ids (only pages that can take a post count). */
  picked: number[];
  onToggle: (id: number, on: boolean) => void;
  onToggleAll: (ids: number[], on: boolean) => void;
  onFix: (id: number) => void;
  collections: readonly SocialCollection[];
  collection: number | null;
  onCollection: (id: number) => void;
  onCreateCollection: (name: string) => number;
  collectionOpen: boolean;
  onCollectionOpen: (o: boolean) => void;
  title: string;
  onTitle: (t: string) => void;
  /** Next was tried: what's missing. */
  errors: { collection: boolean; pages: boolean };
}) {
  const nets = SUPPORTED_NETWORKS.filter((n) => accounts.some((a) => a.network === n));
  const unconnected = SUPPORTED_NETWORKS.filter((n) => !accounts.some((a) => a.network === n));
  const usable = accounts.filter((a) => !blockedReason(a));
  const count = usable.filter((a) => picked.includes(a.id)).length;

  return (
    <div className="mx-auto flex w-full max-w-190 flex-col gap-4">
      <section aria-label="Post" className="flex flex-wrap gap-4 rounded-card border bg-card p-5">
        <Field data-invalid={errors.collection || undefined} className="flex-1 basis-64">
          <FieldLabel htmlFor="np-collection">Collection</FieldLabel>
          <CollectionPicker
            id="np-collection"
            collections={collections}
            value={collection}
            open={collectionOpen}
            onOpenChange={onCollectionOpen}
            invalid={errors.collection}
            describedBy="np-collection-error"
            onChange={onCollection}
            onCreate={onCreateCollection}
          />
          {errors.collection && <FieldError id="np-collection-error">Every post needs one.</FieldError>}
        </Field>
        <Field className="flex-1 basis-64">
          <FieldLabel htmlFor="np-name">
            Post name <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Input id="np-name" value={title} maxLength={80} placeholder="Only your team sees it, e.g. Kiln video" onChange={(e) => onTitle(e.target.value)} />
        </Field>
      </section>

      <section
        aria-labelledby="np-where"
        aria-describedby={errors.pages ? "np-pages-error" : undefined}
        className={cn("overflow-hidden rounded-card border bg-card", errors.pages && "border-destructive dark:border-destructive/50")}
      >
        <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
          <h2 id="np-where" className="font-heading text-base font-medium">
            Where to post
          </h2>
          {/* Tick every page at once (designer 2026-12-09), in line with each network's tick below. */}
          <span className="flex items-center gap-3">
            <Label htmlFor="np-all" className="font-normal text-muted-foreground tabular-nums">
              {count} {count === 1 ? "page" : "pages"} picked
            </Label>
            {usable.length >= 2 && (
              <Checkbox
                id="np-all"
                aria-label="All pages"
                checked={count === usable.length ? true : count ? "indeterminate" : false}
                onCheckedChange={(v) =>
                  onToggleAll(
                    usable.map((a) => a.id),
                    v === true
                  )
                }
              />
            )}
          </span>
        </div>
        {errors.pages && (
          <p id="np-pages-error" role="alert" className="px-5 pt-3 text-sm text-destructive-soft-foreground">
            Pick at least one page.
          </p>
        )}
        {nets.map((n, i) => {
          const pages = accounts.filter((a) => a.network === n);
          const open = pages.filter((a) => !blockedReason(a));
          const on = open.filter((a) => picked.includes(a.id));
          const allId = `np-all-${n}`;
          return (
            <div key={n} role="group" aria-label={brand(n)} className={cn("p-2", i > 0 && "border-t")}>
              <div className="relative flex items-center gap-2.5 px-3 py-2">
                {/* Tree lines like the Accounts map (designer 2026-12-09): a stem from the network icon to each page. */}
                <span aria-hidden className="absolute bottom-0 left-6 top-[calc(50%+12px)] border-l border-border" />
                <NetworkIcon network={n} size={24} />
                <span className="text-sm font-medium">{brand(n)}</span>
                {open.length >= 2 && (
                  <span className="ml-auto flex items-center">
                    <Checkbox
                      id={allId}
                      aria-label={`All ${brand(n)} pages`}
                      checked={on.length === open.length ? true : on.length ? "indeterminate" : false}
                      onCheckedChange={(v) =>
                        onToggleAll(
                          open.map((a) => a.id),
                          v === true
                        )
                      }
                    />
                  </span>
                )}
              </div>
              <ul className="flex flex-col">
                {pages.map((a) => {
                  const blocked = blockedReason(a);
                  const id = `np-acc-${a.id}`;
                  const sub = a.kind === "linkedin_member" ? "Profile" : a.handle ? `@${a.handle}` : null;
                  const tree = cn(
                    "relative flex items-center gap-3 py-1.5 pr-3 pl-11",
                    "before:absolute before:top-0 before:left-6 before:h-1/2 before:w-3.5 before:rounded-bl-md before:border-b before:border-l before:border-border",
                    "not-last:after:absolute not-last:after:inset-y-0 not-last:after:left-6 not-last:after:border-l not-last:after:border-border"
                  );
                  if (blocked?.kind === "permission")
                    // Lost its role on the page (designer 2026-12-09, option C): quiet, nothing to tick or press here; the
                    // reason on hover. Only a page admin on the network can fix it; Saella notices by itself.
                    return (
                      <li key={a.id} data-account={a.id} className={tree}>
                        <div className="flex min-w-0 flex-1 items-center gap-2.5 py-0.5">
                          <span className="relative shrink-0 opacity-60">
                            <AccountAvatar name={a.name} kind={a.kind} />
                            <span aria-hidden className="absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-muted text-muted-foreground ring-2 ring-card">
                              <LockIcon className="size-2.5 stroke-3" />
                            </span>
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm text-muted-foreground">{a.name}</span>
                            <span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
                              <span className="truncate">Not available · {brand(a.network)} access</span>
                              <Hint label={`${a.login.displayName} lost page access. Fix it in Accounts.`}>
                                <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={`Why ${a.name} is not available`}>
                                  <InfoIcon />
                                </Button>
                              </Hint>
                            </span>
                          </span>
                        </div>
                      </li>
                    );
                  if (blocked)
                    // A page Saella can't post to (designer 2026-12-09): one state, Disconnected, on a warm tint with the
                    // one fix where the checkbox sits, so the eye lands on the action. No dead checkbox.
                    return (
                      <li key={a.id} data-account={a.id} className={tree}>
                        <div className="-my-0.5 -mr-1.5 -ml-2 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg bg-warning-soft/60 py-1.5 pr-1.5 pl-2">
                          <AccountAvatar name={a.name} kind={a.kind} />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm">{a.name}</span>
                            <span className="truncate text-sm text-warning-soft-foreground">{blocked.text}</span>
                          </span>
                          <Button variant="outline" size="sm" className="shrink-0 bg-card" onClick={() => onFix(a.id)}>
                            <PlugIcon data-icon="inline-start" />
                            {blocked.fix}
                          </Button>
                        </div>
                      </li>
                    );
                  return (
                    <li key={a.id} data-account={a.id} className={cn(tree, "rounded-lg hover:bg-muted/60")}>
                      <Label htmlFor={id} className="flex min-w-0 flex-1 items-center gap-2.5 py-0.5 font-normal">
                        <AccountAvatar name={a.name} kind={a.kind} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm">{a.name}</span>
                          {sub && <span className="truncate text-sm text-muted-foreground">{sub}</span>}
                        </span>
                      </Label>
                      <Checkbox id={id} checked={picked.includes(a.id)} onCheckedChange={(v) => onToggle(a.id, v === true)} />
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {unconnected.map((n) => (
          <div key={n} className="flex items-center gap-2.5 border-t px-5 py-3.5">
            <NetworkIcon network={n} size={24} />
            <span className="flex-1 text-sm text-muted-foreground">{brand(n)} isn&apos;t connected yet.</span>
            <Button variant="outline" size="sm" asChild>
              <Link href="/social/accounts">Connect</Link>
            </Button>
          </div>
        ))}
      </section>
    </div>
  );
}
