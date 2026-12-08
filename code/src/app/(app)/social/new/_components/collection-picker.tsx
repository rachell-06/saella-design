"use client";

import { useState } from "react";
import { FolderIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ChipRemove } from "@/components/saella/chip-remove";
import type { SocialCollection } from "@/lib/mock/social";
import { SCROLL_POPOVER_LIST } from "@/lib/scroll";

// Collection as an optional tag (designer 2026-12-04): never a first step. The composer's toolbar button opens a list:
// pick one, or "New collection" which turns the popover into a small name form (Create / Cancel). Typing a new name in
// the search box offers "Create “name”" directly. Once picked, the button becomes a chip with × to remove it.
export function CollectionPicker({
  collections,
  value,
  onChange,
  onCreate,
}: {
  collections: readonly SocialCollection[];
  value: number | null;
  onChange: (id: number | null) => void;
  /** Makes a collection and returns its id. */
  onCreate: (name: string) => number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const current = collections.find((c) => c.id === value);
  const typed = query.trim();
  const sameName = (n: string) => collections.find((c) => c.name.toLowerCase() === n.trim().toLowerCase());

  const close = () => {
    setOpen(false);
    setQuery("");
    setCreating(false);
    setName("");
    setError(null);
  };
  const create = (raw: string) => {
    const n = raw.trim();
    if (!n) return setError("Name the collection.");
    const dup = sameName(n);
    // Same name already there: use it instead of making a twin.
    onChange(dup ? dup.id : onCreate(n));
    close();
  };

  if (current)
    return (
      // Picked: a plain label like the toolbar buttons beside it, not a tinted highlight (designer 2026-12-04).
      <span className="inline-flex h-7 max-w-64 items-center gap-1.5 rounded-md pr-0.5 pl-2 text-sm">
        <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate" title={current.name}>
          {current.name}
        </span>
        <ChipRemove label="Remove collection" onClick={() => onChange(null)} />
      </span>
    );

  return (
    <Popover open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" aria-expanded={open}>
          <FolderIcon data-icon="inline-start" />
          Add to collection
        </Button>
      </PopoverTrigger>
      {/* Opens upward: below it sits the footer with the main action, which the list used to cover. */}
      <PopoverContent side="top" align="start" className="w-72 p-0">
        {creating ? (
          <form
            className="flex flex-col gap-3 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              create(name);
            }}
          >
            <Field data-invalid={error ? true : undefined}>
              <FieldLabel htmlFor="new-collection">New collection</FieldLabel>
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
                      <span className="truncate">{typed ? `Create “${typed}”` : "New collection"}</span>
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
