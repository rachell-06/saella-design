"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import type { AccountKind, SocialNetwork } from "@/lib/mock/social";
import { useFocusReturn } from "@/lib/use-focus-return";
import { cn } from "@/lib/utils";
import { brand, NET_WHAT } from "../../_components/rules";
import { AccountAvatar } from "../../_components/shared";

/** A Page or account the login can manage. `blocked`: why it can't be added, said as the fix (PRD-12 AC-SOC-C-04). */
export type Candidate = { name: string; handle: string | null; blocked?: string };

/** What each mock login finds (the real list comes from the network after sign-in, AC-SOC-C-01). */
const FOUND: Partial<Record<SocialNetwork, Candidate[]>> = {
  facebook: [
    { name: "Northwind Saigon", handle: null },
    { name: "Northwind Pop-up Store", handle: null },
  ],
  linkedin: [
    { name: "Northwind Supply", handle: null },
    { name: "Northwind Export", handle: null, blocked: "Ask for Content Admin on this page" },
  ],
  instagram: [
    { name: "Northwind Glaze Lab", handle: "northwind.glazelab" },
    { name: "Linh Tran", handle: "linh.makes", blocked: "Switch to a Business or Creator account — no Facebook Page is needed" },
  ],
  threads: [{ name: "Northwind Glaze Lab", handle: "northwind.glazelab" }],
  tiktok: [{ name: "Northwind Glaze Lab", handle: "northwind.glazelab" }],
};

/** One short line on what the network needs, before the list (AC-SOC-C-04). */
const NEEDS: Partial<Record<SocialNetwork, string>> = {
  facebook: "Pick the Pages Saella can post to.",
  linkedin: "You need Content Admin on each page.",
  instagram: "Business or Creator accounts only.",
  threads: "Pick the profiles Saella can post to.",
  tiktok: "Posts stay private (Only me) until TikTok approves Saella.",
};

const KIND: Partial<Record<SocialNetwork, AccountKind>> = { facebook: "page", linkedin: "linkedin_org", instagram: "ig_business", threads: "threads_profile", tiktok: "tiktok_user" };

// After the network's sign-in (mock): every Page or account that login can manage, the person ticks the ones to add
// (designer 2026-12-08, Design PRD AC-SOC-C-01). Ones Saella can't use show why, unticked and greyed.
export function ConnectDialog({
  network,
  existing,
  onClose,
  onAdd,
}: {
  network: SocialNetwork | null;
  /** Names already in Saella for this network: not offered again. */
  existing: string[];
  onClose: () => void;
  onAdd: (picked: Candidate[], kind: AccountKind) => void;
}) {
  const focus = useFocusReturn();
  return (
    <Dialog open={network !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent {...focus} className="sm:max-w-md">
        {network && <Body key={network} network={network} existing={existing} onClose={onClose} onAdd={onAdd} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({
  network,
  existing,
  onClose,
  onAdd,
}: {
  network: SocialNetwork;
  existing: string[];
  onClose: () => void;
  onAdd: (picked: Candidate[], kind: AccountKind) => void;
}) {
  const found = (FOUND[network] ?? []).filter((c) => !existing.includes(c.name));
  const [ticked, setTicked] = useState<string[]>(() => found.filter((c) => !c.blocked).map((c) => c.name));
  const [tried, setTried] = useState(false);
  const what = NET_WHAT[network].endsWith("s") ? NET_WHAT[network] : `${NET_WHAT[network]}s`;
  const idOf = (name: string) => `cd-${name.replace(/\W+/g, "-")}`;
  const missing = tried && !ticked.length && found.length > 0;
  const add = () => {
    setTried(true);
    if (!ticked.length) {
      document.getElementById(idOf(found.find((c) => !c.blocked)?.name ?? ""))?.focus();
      return;
    }
    onAdd(
      found.filter((c) => ticked.includes(c.name)),
      KIND[network] ?? "page"
    );
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Add {brand(network)} {what}
        </DialogTitle>
        <DialogDescription>{NEEDS[network]}</DialogDescription>
      </DialogHeader>
      {found.length ? (
        <ul className="flex flex-col divide-y rounded-lg border">
          {found.map((c) => {
            const id = idOf(c.name);
            return (
              <li key={c.name} className="flex items-center gap-3 px-3 py-2.5">
                <Checkbox
                  id={id}
                  checked={!c.blocked && ticked.includes(c.name)}
                  disabled={!!c.blocked}
                  aria-invalid={(missing && !c.blocked) || undefined}
                  aria-describedby={missing && !c.blocked ? "cd-error" : undefined}
                  onCheckedChange={(v) => setTicked((t) => (v === true ? [...t, c.name] : t.filter((x) => x !== c.name)))}
                />
                <Label htmlFor={id} className={cn("flex min-w-0 flex-1 items-center gap-2.5 font-normal", c.blocked && "opacity-60")}>
                  <AccountAvatar name={c.name} kind={KIND[network]} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">{c.name}</span>
                    {c.handle && <span className="truncate text-sm text-muted-foreground">@{c.handle}</span>}
                  </span>
                </Label>
                {c.blocked && <span className="max-w-48 text-right text-xs text-warning-soft-foreground">{c.blocked}</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Everything this login manages is already in Saella.</p>
      )}
      {missing && <FieldError id="cd-error">Pick at least one.</FieldError>}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {found.length > 0 && <Button onClick={add}>{ticked.length > 1 ? `Add ${ticked.length}` : "Add"}</Button>}
      </DialogFooter>
    </>
  );
}
