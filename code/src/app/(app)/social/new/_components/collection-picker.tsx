"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, FolderIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SocialCollection } from "@/lib/mock/social";
import { SCROLL_POPOVER_LIST } from "@/lib/scroll";
import { cn } from "@/lib/utils";

// Every post belongs to a collection (designer 2026-12-09, was an optional tag since 2026-12-04). A field on New post's
// Pages step: it opens a list to pick one, or "New collection" which turns the popover into a small name form (Create /
// Cancel). Typing a new name in the search box offers "Create “name”" directly. Once picked, the field shows its name
// and opens the same list to change it; there is no way back to none. `invalid`: Next or a save was tried without one
// (the error line sits under the field, `FieldError` in the step).
export function CollectionPicker({
  id,
  collections,
  value,
  onChange,
  onCreate,
  open,
  onOpenChange,
  invalid = false,
  describedBy,
}: {
  id?: string;
  collections: readonly SocialCollection[];
  value: number | null;
  onChange: (id: number) => void;
  /** Makes a collection and returns its id. */
  onCreate: (name: string) => number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const current = collections.find((c) => c.id === value);
  const typed = query.trim();
  const sameName = (n: string) => collections.find((c) => c.name.toLowerCase() === n.trim().toLowerCase());
  const missing = invalid && !current;

  const close = () => {
    onOpenChange(false);
    setQuery("");
    setCreating(false);
    setName("");
    setError(null);
  };
  // Scrolling the step closes the list (designer 2026-12-10: it stayed open over the sticky header while the field slid
  // under it). Scrolling inside the list itself is fine.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && e.target !== document && (e.target as Element).closest?.("[data-slot=popover-content]")) return;
      closeRef.current();
    };
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [open]);
  const create = (raw: string) => {
    const n = raw.trim();
    if (!n) return setError("Name the collection.");
    const dup = sameName(n);
    // Same name already there: use it instead of making a twin.
    onChange(dup ? dup.id : onCreate(n));
    close();
  };

  return (
    <Popover open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <PopoverTrigger asChild>
        {/* Looks like the other fields of the step: white, light border, the value or a placeholder, ⌄ at the end. */}
        <Button
          id={id}
          variant="outline"
          aria-expanded={open}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? describedBy : undefined}
          className="h-9 w-full justify-between px-3 font-normal"
        >
          <span className="flex min-w-0 items-center gap-2">
            <FolderIcon className="text-muted-foreground" aria-hidden />
            <span className={cn("truncate", !current && "text-placeholder")} title={current?.name}>
              {current ? current.name : "Pick a collection"}
            </span>
          </span>
          <ChevronDownIcon className="text-muted-foreground" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
          {creating ? (
            <form
              className="flex flex-col gap-3 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                create(name);
              }}
            >
              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor="new-collection">Add collection</FieldLabel>
                <Input
                  id="new-collection"
                  autoFocus
                  value={name}
                  placeholder="e.g. Spring sale"
                  aria-invalid={error ? true : undefined}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError(null);
                  }}
                />
                {error && <FieldError>{error}</FieldError>}
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setCreating(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="outline" size="sm">
                  Create
                </Button>
              </div>
            </form>
          ) : (
            <Command>
              <CommandInput placeholder="Find a collection" value={query} onValueChange={setQuery} />
              <CommandList className={SCROLL_POPOVER_LIST}>
                {!typed && <CommandEmpty>No collections yet.</CommandEmpty>}
                <CommandGroup>
                  {collections.map((c) => (
                    <CommandItem
                      key={c.id}
                      value={c.name}
                      data-checked={c.id === value || undefined}
                      onSelect={() => {
                        onChange(c.id);
                        close();
                      }}
                    >
                      <FolderIcon />
                      <span className="truncate">{c.name}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                {!sameName(typed) && (
                  <>
                    <CommandSeparator />
                    <CommandGroup forceMount>
                      {/* Always visible (designer 2026-12-04). With a new name typed it creates at once; otherwise it
                          opens the name form, so the click always does something you can see. */}
                      <CommandItem
                        value={`__create ${typed}`}
                        forceMount
                        onSelect={() => {
                          if (typed) return create(typed);
                          setCreating(true);
                        }}
                      >
                        <PlusIcon />
                        <span className="truncate">{typed ? `Create “${typed}”` : "Add collection"}</span>
                      </CommandItem>
                    </CommandGroup>
                  </>
                )}
              </CommandList>
            </Command>
          )}
      </PopoverContent>
    </Popover>
  );
}
