"use client";

import { useEffect, useState } from "react";
import { ChevronRightIcon, ChevronsUpDownIcon, CircleDashedIcon, EllipsisVerticalIcon, FolderIcon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { SocialCollection, SocialNetwork, SocialPost } from "@/lib/mock/social";
import { socialActions } from "@/lib/mock/social-store";
import { cn } from "@/lib/utils";
import { useFocusReturn } from "@/lib/use-focus-return";
import { NOW_MS, phaseOf, whenOf, whenShort } from "./model";
import { activeTab } from "./shared";

/** Posts shown per collection before "Show all N posts". */
const POST_LIMIT = 5;

/** A collection's posts by time, earliest first (designer 2026-12-09: today's posts that went out sit above the ones
 *  still to go), drafts without a time last. A post just made leads, highlighted. */
function ordered(posts: SocialPost[], highlight: number | null) {
  const at = (p: SocialPost) => Date.parse(whenOf(p)!);
  const timed = posts.filter((p) => whenOf(p)).sort((a, b) => at(a) - at(b));
  const all = [...timed, ...posts.filter((p) => !whenOf(p))];
  const i = all.findIndex((p) => p.id === highlight);
  if (i > 0) all.unshift(...all.splice(i, 1));
  return all;
}

/** What the Collections tab's Filter checks (designer 2026-12-09): "Has" posts coming up, drafts, or no posts. */
export type CollectionHas = "upcoming" | "drafts" | "empty";
export const COLLECTION_HAS: { value: CollectionHas; label: string }[] = [
  { value: "upcoming", label: "Posts coming up" },
  { value: "drafts", label: "Drafts" },
  { value: "empty", label: "No posts" },
];
export type CollectionSort = "next" | "name" | "added";
export const COLLECTION_SORTS: { value: CollectionSort; label: string }[] = [
  { value: "next", label: "Next post" },
  { value: "name", label: "Name" },
  { value: "added", label: "Recently added" },
];
export type CollectionQuery = { text: string; has: CollectionHas[]; networks: SocialNetwork[]; sort: CollectionSort };

/** A post still to go out, and when (the "Next post" sort and date). */
const nextAt = (posts: readonly SocialPost[]) =>
  posts
    .filter((p) => phaseOf(p) === "upcoming" && whenOf(p) && Date.parse(whenOf(p)!) >= NOW_MS)
    .map((p) => whenOf(p)!)
    .sort()[0];

/** One collection's facts for the Filter: each "Has" it answers, and the networks its posts go to. */
export function collectionFacts(c: SocialCollection, posts: readonly SocialPost[]) {
  const own = posts.filter((p) => p.collectionId === c.id);
  const has: Record<CollectionHas, boolean> = {
    upcoming: own.some((p) => phaseOf(p) === "upcoming"),
    drafts: own.some((p) => phaseOf(p) === "draft"),
    empty: own.length === 0,
  };
  return { has, networks: new Set(own.flatMap((p) => p.targets.map((t) => t.network))) };
}

/** The collections a search, the Filter and a sort leave, in order. Several "Has" or networks: any of them. */
export function pickCollections(collections: readonly SocialCollection[], posts: readonly SocialPost[], q: CollectionQuery) {
  const text = q.text.trim().toLocaleLowerCase();
  const kept = collections.filter((c) => {
    if (text && !c.name.toLocaleLowerCase().includes(text)) return false;
    const f = collectionFacts(c, posts);
    return (!q.has.length || q.has.some((h) => f.has[h])) && (!q.networks.length || q.networks.some((n) => f.networks.has(n)));
  });
  // Newest first: the store adds a collection at the end.
  const added = [...kept].reverse();
  if (q.sort === "added") return added;
  if (q.sort === "name") return added.sort((a, b) => a.name.localeCompare(b.name));
  // Next post: soonest first; collections with nothing on the way after, newest first.
  const next = new Map(added.map((c) => [c.id, nextAt(posts.filter((p) => p.collectionId === c.id))]));
  return added.sort((a, b) => {
    const x = next.get(a.id);
    const y = next.get(b.id);
    if (x && y) return Date.parse(x) - Date.parse(y);
    return x ? -1 : y ? 1 : 0;
  });
}

/** The one date a collection's row shows: its next post on the way, else when its last post went out. */
function dateLine(posts: SocialPost[]) {
  const times = (keep: (p: SocialPost) => boolean) => posts.filter((p) => whenOf(p) && keep(p)).map((p) => whenOf(p)!);
  const next = nextAt(posts);
  if (next) return `Next post ${whenShort(next)}`;
  const last = times((p) => phaseOf(p) !== "draft" && Date.parse(whenOf(p)!) < NOW_MS)
    .sort()
    .at(-1);
  return last ? `Last post ${whenShort(last)}` : null;
}

// Posts › Collections (designer 2026-12-08): every collection as a card, the way Campaigns lists campaigns
// (campaign-group.tsx, after Studio Admin's infrastructure page): chevron + name + "(N posts)", the next or last post
// date on the right, a ghost "New post" in it; open, its posts as List rows (each with its day, no day headers).
// Cards start closed; one just made, or holding a post just made, opens. Searched, filtered ("Has", Network) and
// sorted from the tab's toolbar (designer 2026-12-09).
export function CollectionsView({
  collections,
  query,
  onClearQuery,
  posts,
  highlight,
  focus,
  renderRow,
  onNewPost,
  naming,
  onNamingChange,
  onCreated,
}: {
  collections: readonly SocialCollection[];
  /** The toolbar's search, Filter and sort. */
  query: CollectionQuery;
  /** "Clear filters" when nothing matches: search and Filter go, the sort stays. */
  onClearQuery: () => void;
  posts: readonly SocialPost[];
  /** A post just made: its collection opens, the row leads its card. */
  highlight: number | null;
  /** A collection just made: its card opens. */
  focus: number | null;
  renderRow: (p: SocialPost) => React.ReactNode;
  onNewPost: (collectionId: number) => void;
  naming: boolean;
  onNamingChange: (open: boolean) => void;
  onCreated: (id: number) => void;
}) {
  const lit = posts.find((p) => p.id === highlight)?.collectionId ?? null;
  const [openIds, setOpenIds] = useState<Set<number>>(() => new Set([focus, lit].filter((x): x is number => x !== null)));
  const [full, setFull] = useState<Set<number>>(() => new Set());
  // The card's ⋯ (designer 2026-12-08): Rename, Delete.
  // The collection stays set after its dialog closes, so the closing dialog keeps its name.
  const [renaming, setRenaming] = useState<SocialCollection | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleting, setDeleting] = useState<SocialCollection | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // A collection or post made while the tab is open: its card opens (adjusted while rendering, not in an effect).
  const [seen, setSeen] = useState({ focus, lit });
  if (seen.focus !== focus || seen.lit !== lit) {
    setSeen({ focus, lit });
    const add = [focus !== seen.focus ? focus : null, lit !== seen.lit ? lit : null].filter((x): x is number => x !== null);
    if (add.length) setOpenIds((s) => new Set([...s, ...add]));
  }
  useEffect(() => {
    if (focus) document.getElementById(`soc-col-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [focus]);
  const setOpen = (id: number, open: boolean) =>
    setOpenIds((s) => {
      const next = new Set(s);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });

  const list = pickCollections(collections, posts, query);

  return (
    <>
      {collections.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderIcon />
            </EmptyMedia>
            <EmptyTitle>No collections yet</EmptyTitle>
            <EmptyDescription>Group posts for a launch, a sale or a season.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={() => onNamingChange(true)}>
              <PlusIcon data-icon="inline-start" />
              Add collection
            </Button>
          </EmptyContent>
        </Empty>
      ) : list.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>No collections match</EmptyTitle>
            <EmptyDescription>Try other words or filters.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={onClearQuery}>
              Clear filters
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div data-enter-list className="flex flex-col gap-4">
          {list.map((c) => {
            const own = ordered(
              posts.filter((p) => p.collectionId === c.id),
              highlight
            );
            const count = own.length;
            const drafts = own.filter((p) => phaseOf(p) === "draft").length;
            const date = dateLine(own);
            const limited = !full.has(c.id) && count > POST_LIMIT;
            return (
              <Collapsible
                key={c.id}
                id={`soc-col-${c.id}`}
                open={openIds.has(c.id)}
                onOpenChange={(o) => setOpen(c.id, o)}
                className="group/card flex scroll-mt-4 flex-col overflow-hidden rounded-card border bg-card py-3 text-card-foreground data-[state=open]:gap-3 data-[state=open]:pb-0"
              >
                <div className="flex items-center gap-3 px-4">
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className="group/trigger -ml-2 h-auto min-w-0 justify-start gap-2 px-2 py-1 hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent"
                    >
                      <ChevronRightIcon className="text-muted-foreground transition-transform group-data-[state=open]/trigger:rotate-90 motion-reduce:transition-none" />
                      <span className="flex min-w-0 items-baseline gap-1.5 text-left">
                        <span className="truncate leading-none font-medium">{c.name}</span>
                        <span className="shrink-0 text-sm font-normal text-muted-foreground tabular-nums">
                          ({count} {count === 1 ? "post" : "posts"}
                          {drafts > 0 && ` · ${drafts} ${drafts === 1 ? "draft" : "drafts"}`})
                        </span>
                      </span>
                    </Button>
                  </CollapsibleTrigger>
                  {date && <span className="ml-auto shrink-0 text-sm text-muted-foreground tabular-nums">{date}</span>}
                  {/* Closed cards show New post and ⋯ on hover or keyboard focus (or while the menu is open); open cards
                      always (as Campaigns). */}
                  <div
                    className={cn(
                      "flex shrink-0 items-center gap-2 transition-opacity",
                      !date && "ml-auto",
                      "group-data-[state=closed]/card:opacity-0 group-hover/card:opacity-100! group-focus-within/card:opacity-100!",
                      "has-aria-expanded:opacity-100! [@media(hover:none)]:opacity-100!"
                    )}
                  >
                    <Button variant="ghost" size="sm" onClick={() => onNewPost(c.id)}>
                      <PlusIcon data-icon="inline-start" />
                      New post
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="icon-sm" aria-label={`Actions for ${c.name}`}>
                          <EllipsisVerticalIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-40">
                        <DropdownMenuItem
                          onSelect={() => {
                            setRenaming(c);
                            setRenameOpen(true);
                          }}
                        >
                          <PencilIcon />
                          Rename
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => {
                            setDeleting(c);
                            setDeleteOpen(true);
                          }}
                        >
                          <Trash2Icon />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
                <CollapsibleContent className="overflow-hidden duration-300 ease-emphasized [--radix-accordion-content-height:var(--radix-collapsible-content-height)] data-open:animate-accordion-down data-closed:animate-accordion-up motion-reduce:animate-none">
                  {count === 0 ? (
                    <div className="flex min-h-24 items-center justify-center gap-2 border-t bg-muted/50 p-4">
                      <CircleDashedIcon aria-hidden className="size-4" />
                      <p className="text-sm font-medium">No posts in this collection</p>
                    </div>
                  ) : (
                    <ul aria-label={`Posts in ${c.name}`} className="border-t">
                      {(limited ? own.slice(0, POST_LIMIT) : own).map(renderRow)}
                    </ul>
                  )}
                  {limited && (
                    <div className="border-t px-3 py-1">
                      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setFull((s) => new Set(s).add(c.id))}>
                        <ChevronsUpDownIcon data-icon="inline-start" />
                        Show all {count} posts
                      </Button>
                    </div>
                  )}
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>
      )}
      <NameCollectionDialog
        open={naming}
        onOpenChange={onNamingChange}
        names={collections.map((c) => c.name)}
        onSave={(name) => {
          const id = socialActions.addCollection(name);
          toast.success(`Collection “${name}” created`);
          onCreated(id);
        }}
      />
      {renaming && (
        // Keyed by the collection and its name: the field starts with its current name each time.
        <NameCollectionDialog
          key={`${renaming.id}:${renaming.name}`}
          open={renameOpen}
          onOpenChange={setRenameOpen}
          current={renaming.name}
          names={collections.filter((c) => c.id !== renaming.id).map((c) => c.name)}
          onSave={(name) => {
            if (name === renaming.name) return;
            socialActions.renameCollection(renaming.id, name);
            toast.success(`Renamed to “${name}”`);
          }}
        />
      )}
      {deleting && (
        <DeleteCollectionDialog
          key={deleting.id}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          collection={deleting}
          count={posts.filter((p) => p.collectionId === deleting.id).length}
          others={collections.filter((c) => c.id !== deleting.id)}
          onNewCollection={() => onNamingChange(true)}
        />
      )}
    </>
  );
}

/** Delete a collection. Every post belongs to one (designer 2026-12-09): its posts move to another collection, picked
 *  here, before it goes. The only collection, with posts, can't go: the dialog says so and offers New collection. */
function DeleteCollectionDialog({
  open,
  onOpenChange,
  collection,
  count,
  others,
  onNewCollection,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collection: SocialCollection;
  count: number;
  others: readonly SocialCollection[];
  onNewCollection: () => void;
}) {
  const [moveTo, setMoveTo] = useState<string | undefined>(undefined);
  const [missing, setMissing] = useState(false);
  const focus = useFocusReturn(activeTab);
  const stuck = count > 0 && others.length === 0;
  const posts = `${count} ${count === 1 ? "post" : "posts"}`;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setMoveTo(undefined);
          setMissing(false);
        }
      }}
    >
      <AlertDialogContent {...focus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{stuck ? `Can't delete “${collection.name}” yet` : `Delete collection “${collection.name}”?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {stuck
              ? `Its ${posts} need another collection. Make one first.`
              : count
                ? "Every post needs a collection."
                : "It has no posts."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {count > 0 && !stuck && (
          <Field data-invalid={missing || undefined}>
            <FieldLabel htmlFor="soc-move-to">Move {posts} to</FieldLabel>
            <Select
              value={moveTo}
              onValueChange={(v) => {
                setMoveTo(v);
                setMissing(false);
              }}
            >
              <SelectTrigger id="soc-move-to" className="w-full" aria-invalid={missing || undefined} aria-describedby={missing ? "soc-move-to-error" : undefined}>
                <SelectValue placeholder="Select a collection" />
              </SelectTrigger>
              <SelectContent>
                {others.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {missing && <FieldError id="soc-move-to-error">Pick where the posts go.</FieldError>}
          </Field>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep collection</AlertDialogCancel>
          {stuck ? (
            <AlertDialogAction onClick={onNewCollection}>
              <PlusIcon data-icon="inline-start" />
              Add collection
            </AlertDialogAction>
          ) : (
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                // Never a dead button: no pick says so under the field, the dialog stays.
                if (count && !moveTo) {
                  e.preventDefault();
                  setMissing(true);
                  document.getElementById("soc-move-to")?.focus();
                  return;
                }
                const target = others.find((c) => String(c.id) === moveTo);
                socialActions.removeCollection(collection.id, target?.id);
                toast.success(`Deleted “${collection.name}”`, target ? { description: `${posts} moved to “${target.name}”.` } : undefined);
              }}
            >
              {count ? "Move posts and delete" : "Delete collection"}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Name a new collection (the composer's collection picker makes one too), or rename one (`current`). Empty, or a
 *  name already used, is said, not saved. */
function NameCollectionDialog({
  open,
  onOpenChange,
  current,
  names,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Renaming: the collection's name now. */
  current?: string;
  names: string[];
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(current ?? "");
  const [error, setError] = useState<string | null>(null);
  const focus = useFocusReturn(activeTab);
  const fieldId = current === undefined ? "soc-new-collection" : "soc-rename-collection";
  const fail = (text: string) => {
    setError(text);
    document.getElementById(fieldId)?.focus();
  };
  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setName(current ?? "");
      setError(null);
    }
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent {...focus} className="sm:max-w-sm">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim();
            if (!n) return fail("Name the collection.");
            if (names.some((x) => x.toLowerCase() === n.toLowerCase())) return fail("You already have a collection with this name.");
            onSave(n);
            close(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>{current === undefined ? "Add collection" : "Rename collection"}</DialogTitle>
            {current === undefined ? (
              <DialogDescription>Group posts for a launch, a sale or a season.</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">Give this collection a new name.</DialogDescription>
            )}
          </DialogHeader>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor={fieldId}>Name</FieldLabel>
            <Input
              id={fieldId}
              value={name}
              placeholder="e.g. Spring sale"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
            {error && <FieldError id={`${fieldId}-error`}>{error}</FieldError>}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit">{current === undefined ? "Create" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
