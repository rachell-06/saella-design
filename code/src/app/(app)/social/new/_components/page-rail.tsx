"use client";

import { useState } from "react";
import { ChevronDownIcon, CircleAlertIcon, Layers2Icon, LockIcon, LockOpenIcon, TriangleAlertIcon } from "lucide-react";
import { SUPPORTED_NETWORKS, type SocialAccount, type SocialNetwork } from "@/lib/mock/social";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/saella/hint";
import { ListRow } from "@/components/saella/list-row";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { AccountAvatar } from "../../_components/shared";
import { brand } from "../../_components/rules";
import type { Look } from "./compose-model";

/** A page's name in the lists: the @handle where the network has one, else the page name. */
export const pageName = (a: Pick<SocialAccount, "name" | "handle">) => (a.handle ? `@${a.handle}` : a.name);

/** Rounded rows, no side bar: the list sits inside a card (sketch 2026-12-09). */
const ROW = "rounded-md py-2 pr-2 before:hidden";

/** Tree lines from the network mark to its pages, like the Accounts map and step 1 (designer 2026-12-09). */
const STEM = "pointer-events-none absolute left-[17px] z-10 border-l border-border";

/** A page's avatar in the rails: 20px, as Write's page list (designer 2026-12-10). */
const SMALL_AVATAR = "data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[9px]";

// The picked pages, grouped by network (Review & send's page list, designer 2026-12-09; like Write's rail 2026-12-10):
// each network a row (mark, name, a chevron that folds its pages, no animation; the row itself lights on hover and
// opens the network's first page, as Write's rows do, designer 2026-12-17), its pages under it on a tree
// line with their avatars; the selected page in `primary-subtle`; each row can end with a mark (left out, needs a pick).
export function PageRail({
  label,
  pages,
  selected,
  onSelect,
  markOf,
  className,
}: {
  label: string;
  pages: SocialAccount[];
  selected: number | null;
  onSelect: (id: number) => void;
  markOf?: (a: SocialAccount) => React.ReactNode;
  className?: string;
}) {
  const nets = SUPPORTED_NETWORKS.filter((n) => pages.some((a) => a.network === n));
  // Folded by default, as on Write (designer 2026-12-10); the chevron opens a network.
  const [opened, setOpened] = useState<SocialNetwork[]>([]);
  return (
    <nav aria-label={label} className={cn("flex flex-col gap-0.5", className)}>
      {nets.map((n) => {
        const list = pages.filter((a) => a.network === n);
        // The page shown stays in sight: its network can't fold away.
        const open = opened.includes(n) || list.some((a) => a.id === selected);
        // A folded network still shows its pages' first mark (left out, needs a pick).
        const mark = open ? null : (list.map((a) => markOf?.(a)).find(Boolean) ?? null);
        return (
          <section key={n} aria-label={brand(n)} className="flex flex-col gap-0.5">
            <div className="relative">
              {open && <span aria-hidden className={cn(STEM, "top-[calc(50%+8px)] -bottom-0.5")} />}
              <ListRow selected={false} onSelect={() => onSelect(list[0].id)} className={cn(ROW, "gap-2 pr-8 pl-2 text-sm text-muted-foreground")}>
                <NetworkIcon network={n} size={16} />
                <span className="min-w-0 truncate">{brand(n)}</span>
                {mark && <span className="ml-auto flex items-center">{mark}</span>}
              </ListRow>
              <FoldButton open={open} name={brand(n)} className="right-1.5" onToggle={() => setOpened((o) => (open ? o.filter((x) => x !== n) : [...o, n]))} />
            </div>
            {open &&
              list.map((a, j) => (
                <div key={a.id} className="relative">
                  <span aria-hidden className={cn(STEM, "-top-0.5 h-[calc(50%+2px)] w-2.5 rounded-bl-md border-b")} />
                  {j < list.length - 1 && <span aria-hidden className={cn(STEM, "top-0 -bottom-0.5")} />}
                  <ListRow selected={selected === a.id} onSelect={() => onSelect(a.id)} className={cn(ROW, "gap-2 pl-8")}>
                    <AccountAvatar name={a.name} kind={a.kind} className={SMALL_AVATAR} />
                    <span className={cn("min-w-0 flex-1 truncate text-sm", selected === a.id ? "font-medium text-foreground" : "text-muted-foreground")} title={pageName(a)}>
                      {pageName(a)}
                    </span>
                    {markOf?.(a)}
                  </ListRow>
                </div>
              ))}
          </section>
        );
      })}
    </nav>
  );
}

/** One picked network on Write's rail: `locked` = it has its own post; `empty` = every page of it has its own post, so
 *  its post goes nowhere; `look` = something there needs a look; `list`: its picked pages (name, `locked` = its own
 *  post, needs a look), shown under it. */
export type RailNet = {
  n: SocialNetwork;
  pages: number;
  locked: boolean;
  empty?: boolean;
  look: Look;
  list?: { id: number; name: string; locked: boolean; look: Look; account: SocialAccount }[];
};

/** What Write's rail opens: the shared post, a network's post, or a page's own post (page id). */
export type RailSel = "all" | SocialNetwork | number;

// Write's rail (designer 2026-12-09, network lock as in the live app; same build as Review's page list 2026-12-10;
// page locks 2026-12-17, approved draft "A · Lock"): "All networks" (the shared post) on its own row, a line, then each
// picked network as a row (mark, name, a warning when it needs a look, the fold chevron, the lock toggle) with its pages
// under it on a tree line, each with the same lock. A locked network has its own post; a locked page has its own post
// and opens in the editor; an unlocked page is read-only (it takes its network's post). A row nothing uses any more
// can't open and says why: "All networks" when every network has its own post, a network when every page has.
export function NetworkRail({
  nets,
  selected,
  onSelect,
  onLock,
  onPageLock,
  className,
}: {
  nets: RailNet[];
  selected: RailSel;
  onSelect: (s: RailSel) => void;
  /** The network's lock: true locks (its own post), false goes back to the shared post. */
  onLock: (n: SocialNetwork, lock: boolean) => void;
  /** A page's lock: true gives it its own post, false goes back to its network's post (asks). */
  onPageLock: (id: number, lock: boolean) => void;
  className?: string;
}) {
  const allOff = nets.length > 0 && nets.every((x) => x.locked || x.empty);
  // Each network's pages sit under it, folded by default (designer 2026-12-10); its chevron opens them.
  const [opened, setOpened] = useState<SocialNetwork[]>([]);
  return (
    <nav aria-label="Post for" className={cn("flex flex-col gap-0.5", className)}>
      {allOff ? (
        <Dimmed
          label="All networks"
          hint={nets.every((x) => x.empty) ? "Every page has its own post" : "Every network has its own post"}
          icon={<Layers2Icon aria-hidden className="size-4" />}
        />
      ) : (
        <ListRow
          selected={selected === "all"}
          onSelect={() => onSelect("all")}
          className={cn(ROW, "gap-2 px-2 text-sm", selected === "all" ? "font-medium" : "text-muted-foreground")}
        >
          <Layers2Icon aria-hidden className="size-4 shrink-0" />
          All networks
        </ListRow>
      )}
      <div aria-hidden className="my-1.5 border-t" />
      {nets.map((x) => {
        const on = selected === x.n;
        const list = x.list ?? [];
        // The page open in the editor stays in sight: its network can't fold away.
        const open = list.length > 0 && (opened.includes(x.n) || list.some((p) => p.id === selected));
        return (
          <section key={x.n} aria-label={brand(x.n)} className="flex flex-col gap-0.5">
            <div className="relative">
              {open && <span aria-hidden className={cn(STEM, "top-[calc(50%+8px)] -bottom-0.5")} />}
              {x.empty ? (
                <Dimmed label={brand(x.n)} hint="Every page has its own post" icon={<NetworkIcon network={x.n} size={16} />} />
              ) : (
                <ListRow selected={on} onSelect={() => onSelect(x.n)} className={cn(ROW, "gap-2 pr-15 pl-2")}>
                  <NetworkIcon network={x.n} size={16} />
                  <span className={cn("min-w-0 truncate text-sm", on ? "font-medium text-foreground" : "text-muted-foreground")}>{brand(x.n)}</span>
                  <span className="ml-auto flex shrink-0 items-center">
                    {/* Open, each page shows its own; folded (or no list), the network row carries it, as on Review. */}
                    {!open && <LookMark look={x.look} />}
                  </span>
                </ListRow>
              )}
              {list.length > 0 && (
                <FoldButton open={open} name={brand(x.n)} className="right-8" onToggle={() => setOpened((o) => (open ? o.filter((n) => n !== x.n) : [...o, x.n]))} />
              )}
              {/* The tip names what a click does, in the dialogs' words (designer 2026-12-10). */}
              <LockButton
                locked={x.locked}
                tip={x.locked ? `Unlock ${brand(x.n)}: use the shared post` : `Lock ${brand(x.n)}: write its own post`}
                onToggle={() => onLock(x.n, !x.locked)}
              />
            </div>
            {open && (
              <ul aria-label={`${brand(x.n)} pages`} className="flex flex-col gap-0.5">
                {list.map((p, k) => {
                  const body = (
                    <>
                      <AccountAvatar name={p.account.name} kind={p.account.kind} className={SMALL_AVATAR} />
                      <span className={cn("min-w-0 flex-1 truncate text-sm", selected === p.id ? "font-medium text-foreground" : "text-muted-foreground")} title={p.name}>
                        {p.name}
                      </span>
                      <LookMark look={p.look} />
                    </>
                  );
                  return (
                    <li key={p.id} className="relative">
                      <span aria-hidden className={cn(STEM, "-top-0.5 h-[calc(50%+2px)] w-2.5 rounded-bl-md border-b")} />
                      {k < list.length - 1 && <span aria-hidden className={cn(STEM, "top-0 -bottom-0.5")} />}
                      {p.locked ? (
                        // Its own post: the row opens it.
                        <ListRow selected={selected === p.id} onSelect={() => onSelect(p.id)} className={cn(ROW, "gap-2 pr-9 pl-8")}>
                          {body}
                        </ListRow>
                      ) : (
                        // Takes its network's post: read-only, what the network's post goes to.
                        <div className="flex items-center gap-2 py-2 pr-9 pl-8">{body}</div>
                      )}
                      <LockButton
                        locked={p.locked}
                        tip={p.locked ? `Unlock ${p.name}: use ${brand(x.n)}'s post` : `Lock ${p.name}: write its own post`}
                        onToggle={() => onPageLock(p.id, !p.locked)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </nav>
  );
}

/** The lock at the end of a network or page row: one look for both (designer 2026-12-17). Locked is plain to spot: a
 *  solid lock in ink (designer 2026-12-17: no brand, it competed with Next); open is a quiet outline. No motion at all (designer 2026-12-17): no fade, no press nudge, and
 *  centred without a transform. */
function LockButton({ locked, tip, onToggle }: { locked: boolean; tip: string; onToggle: () => void }) {
  return (
    <Hint label={tip}>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={tip}
        aria-pressed={locked}
        className={cn(
          "absolute inset-y-0 right-1.5 my-auto transition-none active:not-aria-[haspopup]:translate-y-0",
          locked ? "text-foreground hover:text-foreground" : "text-subtle-foreground"
        )}
        onClick={onToggle}
      >
        {locked ? <LockIcon className="transition-none [&_rect]:fill-current" /> : <LockOpenIcon className="transition-none" />}
      </Button>
    </Hint>
  );
}

/** A row that can't open: nothing goes there; the tooltip says why. */
function Dimmed({ label, hint, icon }: { label: string; hint: string; icon: React.ReactNode }) {
  return (
    <Hint label={hint}>
      <Button
        variant="ghost"
        aria-disabled
        className="h-auto w-full cursor-default justify-start gap-2 rounded-md border-0 py-2 pr-15 pl-2 font-normal text-muted-foreground opacity-60 hover:bg-transparent hover:text-muted-foreground"
      >
        {icon}
        {label}
      </Button>
    </Hint>
  );
}

/** The fold chevron on a network row (Write and Review): no animation, no tooltip (designer 2026-12-10). */
function FoldButton({ open, name, onToggle, className }: { open: boolean; name: string; onToggle: () => void; className?: string }) {
  // No tooltip (designer 2026-12-10): the chevron says it; the label names it for screen readers.
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={`${open ? "Hide" : "Show"} ${name} pages`}
      aria-expanded={open}
      className={cn(
        "absolute top-1/2 -translate-y-1/2 text-muted-foreground transition-none active:not-aria-[haspopup]:translate-y-[-50%] aria-expanded:bg-transparent hover:aria-expanded:bg-muted",
        className
      )}
      onClick={onToggle}
    >
      <ChevronDownIcon className={cn("transition-none", !open && "-rotate-90")} />
    </Button>
  );
}

/** Write's rail mark, in Review's colours (designer 2026-12-10): red ! when it can't go as is, amber ⚠ when Saella cut
 *  the text. */
function LookMark({ look }: { look: Look }) {
  if (look === "problem") return <CircleAlertIcon role="img" aria-label="Needs a fix" className="size-4 shrink-0 text-destructive-soft-foreground" />;
  if (look === "check") return <TriangleAlertIcon role="img" aria-label="Needs a look" className="size-4 shrink-0 text-warning-soft-foreground" />;
  return null;
}
