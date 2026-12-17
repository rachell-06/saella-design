"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Command, CommandGroup, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// The composer's `/` commands and `@` mentions (after Beautiful UI's PromptBar, MIT): type `/` or `@` at the start of a
// word and a small menu opens above the composer, filtered by what follows. Focus stays in the textarea: ↑/↓ move,
// Enter or Tab picks, Esc closes; the textarea is the combobox. Rebuilt on the DS Popover + Command (cmdk).

export type PromptMenuItem = {
  /** Unique within its menu; for a command, its name after the slash ("find"). */
  value: string;
  label: string;
  /** The text that replaces the typed `/fi` or `@sum`, caret after it. */
  insert: string;
  icon?: LucideIcon;
};
export type PromptMenuGroup = { heading: string; items: PromptMenuItem[] };
export type PromptMenus = { commands: PromptMenuItem[]; mentions: PromptMenuGroup[] };

export type PromptToken = { kind: "command" | "mention"; query: string; start: number };

/** The `/word` or `@word` being typed right before the caret, if any. */
export function promptToken(before: string): PromptToken | null {
  const m = /(^|\s)([@/])([\w-]*)$/.exec(before);
  if (!m) return null;
  return { kind: m[2] === "@" ? "mention" : "command", query: m[3].toLowerCase(), start: m.index + m[1].length };
}

/** Every "@Name" the mention menu can insert, longest first (so a longer name wins over its own prefix). */
export function mentionTokens(menus: PromptMenus): string[] {
  return [...new Set(menus.mentions.flatMap((g) => g.items.map((i) => i.insert.trim())))].sort((a, b) => b.length - a.length);
}

/** The text in plain runs and known "@Name" mentions (a mention starts a word and ends at a space or punctuation). */
export function splitMentions(text: string, tokens: string[]): { text: string; mention: boolean }[] {
  if (!tokens.length || !text.includes("@")) return [{ text, mention: false }];
  const esc = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(?<=^|\\s)(?:${esc.join("|")})(?=$|[\\s.,!?;:])`, "g");
  const out: { text: string; mention: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), mention: false });
    out.push({ text: m[0], mention: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), mention: false });
  return out;
}

/** Untouched, each mention group shows its first few; typing searches all of them. */
const GROUP_PREVIEW = 4;

/** The rows that match the token, in groups (commands are one group without a heading). */
export function promptMatches(menus: PromptMenus, t: PromptToken): PromptMenuGroup[] {
  const q = t.query;
  if (t.kind === "command")
    return [{ heading: "", items: menus.commands.filter((c) => c.value.startsWith(q) || c.label.toLowerCase().includes(q)) }].filter((g) => g.items.length);
  return menus.mentions
    .map((g) => ({ ...g, items: q ? g.items.filter((i) => i.label.toLowerCase().includes(q)) : g.items.slice(0, GROUP_PREVIEW) }))
    .filter((g) => g.items.length);
}

/**
 * The menu itself, anchored to the composer's box (`children`) and opening above it, after Beautiful UI's PromptBar
 * menu (MIT): taller rows, one highlight that glides to the active row instead of each row lighting up on its own,
 * and an optional quiet footer line. `active` is the highlighted row's value (the composer moves it with the arrows);
 * hovering moves it too, and a click picks.
 */
export function PromptMenuPopover({
  open,
  kind,
  groups,
  active,
  menuId,
  onActive,
  onPick,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  kind: PromptToken["kind"];
  groups: PromptMenuGroup[];
  active: string;
  /** Marks the menu so the composer can point its combobox at the list and the highlighted row. */
  menuId: string;
  onActive: (value: string) => void;
  onPick: (item: PromptMenuItem) => void;
  onClose: () => void;
  /** A short line under the list, e.g. how to open this menu by typing. */
  footer?: string;
  children: React.ReactNode;
}) {
  // The gliding highlight: measured from the row cmdk marks selected, once it has marked it.
  const listRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; height: number; glide: boolean } | null>(null);
  const shape = groups.map((g) => `${g.heading}:${g.items.length}`).join("|");
  useLayoutEffect(() => {
    if (!open) return;
    const f = requestAnimationFrame(() => {
      const row = listRef.current?.querySelector<HTMLElement>("[cmdk-item][data-selected=true]");
      setBox((b) => (row ? { top: row.offsetTop, height: row.offsetHeight, glide: !!b } : null));
    });
    return () => cancelAnimationFrame(f);
  }, [open, active, shape]);
  // A fresh opening starts where the row is, without gliding in from the last place.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setBox(null);
  }
  return (
    <Popover open={open} onOpenChange={(o) => !o && onClose()} modal={false}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        data-prompt-menu={menuId}
        // Closing unmounts at once: no fade of an emptied list.
        className="w-72 gap-0 overflow-hidden p-0 duration-200 ease-emphasized data-closed:hidden"
        // Focus stays in the textarea: it types the filter and drives the keys.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        // A click back in the composer moves the caret (which may close the menu by itself); it isn't "outside".
        onInteractOutside={(e) => {
          if ((e.target as Element | null)?.closest("[data-slot=input-group]")) e.preventDefault();
        }}
      >
        <Command shouldFilter={false} value={active} onValueChange={onActive} className="rounded-lg!">
          <CommandList ref={listRef} label={kind === "command" ? "Commands" : "Mention"} className="relative max-h-72">
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-x-1 rounded-md bg-muted",
                box?.glide && "transition-[translate] duration-200 ease-emphasized motion-reduce:transition-none"
              )}
              style={{ top: 0, translate: `0 ${box?.top ?? 0}px`, height: box?.height ?? 0, opacity: box ? 1 : 0 }}
            />
            {groups.map((g) => (
              <CommandGroup key={g.heading || "commands"} heading={g.heading || undefined}>
                {g.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <CommandItem key={item.value} value={item.value} onSelect={() => onPick(item)} className="h-9 gap-2.5 data-selected:bg-transparent">
                      {Icon && <Icon aria-hidden className="text-muted-foreground" />}
                      <span className="min-w-0 truncate font-medium">{item.label}</span>
                      {kind === "command" && <CommandShortcut className="tracking-normal">/{item.value}</CommandShortcut>}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
          {footer && <p className="border-t px-3 py-2 text-xs text-muted-foreground">{footer}</p>}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
