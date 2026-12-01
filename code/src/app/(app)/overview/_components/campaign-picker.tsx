"use client";

// Overview filters (user request 2026-11-12: workspaces can have many campaigns, so it needs search; designer
// 2026-12-01: templates and senders get the same picker). Single-pick combobox on shadcn Popover + Command, the same
// pattern as the shared MultiSelect: search box always on top, "All …" pinned first, plain substring match, ✓ on the
// current one. Enter picks, Esc closes.

import { useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type PickerItem = {
  id: string;
  name: string;
  /** A muted second line under the name (a template's campaign when the list spans campaigns). */
  sub?: string;
};

/** One Overview filter: "All <noun>" or one item. `noun` is plural and lower case ("campaigns"). */
export function FilterPicker({
  items,
  value,
  onChange,
  noun,
  label,
}: {
  items: PickerItem[];
  /** Item id, or null for all. */
  value: string | null;
  onChange: (id: string | null) => void;
  noun: string;
  /** The trigger's accessible name ("Campaign"). */
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const current = items.find((c) => c.id === value);
  const all = `All ${noun}`;
  const pick = (id: string | null) => {
    onChange(id);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          className="w-52 justify-between font-normal"
        >
          <span className="truncate">{current?.name ?? all}</span>
          <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        {/* Plain substring match on the name: cmdk's default fuzzy match lists unrelated names. */}
        <Command filter={(item, search) => (item.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0)}>
          <CommandInput placeholder={`Search ${noun}`} />
          <CommandList>
            <CommandEmpty>No {noun} match</CommandEmpty>
            <CommandGroup>
              <CommandItem value={all} data-checked={value === null} onSelect={() => pick(null)}>
                {all}
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup>
              {items.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.name} ${c.sub ?? ""} ${c.id}`}
                  data-checked={c.id === value}
                  onSelect={() => pick(c.id)}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{c.name}</span>
                    {c.sub && <span className="truncate text-xs text-muted-foreground">{c.sub}</span>}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function CampaignPicker({
  campaigns,
  value,
  onChange,
}: {
  campaigns: { id: string; name: string }[];
  /** Campaign id, or null for all campaigns. */
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  return <FilterPicker items={campaigns} value={value} onChange={onChange} noun="campaigns" label="Campaign" />;
}
