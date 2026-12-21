"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, SearchIcon } from "lucide-react";
import { OPEN_SEARCH_EVENT, navItems, subPages } from "@/components/layout/app-sidebar";
import { SaellaAvatar } from "@/components/saella/saella-avatar";
import { TextHighlight } from "@/components/saella/text-highlight";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { requestLeave } from "@/lib/leave-guard";
import { useFocusReturn } from "@/lib/use-focus-return";
import { cn } from "@/lib/utils";

// Quick search (pattern from Studio Admin). Opens with Ctrl+K / ⌘K (Studio Admin uses J; K is what most tools use);
// openSearch() (the sidebar's search icon) opens it too. No visible box in the top bar. Lists pages from the sidebar plus common actions.
export function SearchCommand({
  onAskAgent,
  showTrigger = true,
  triggerClassName,
}: {
  onAskAgent?: () => void;
  showTrigger?: boolean;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  // What's typed: marks it in the results, and starts empty the next time.
  const [query, setQuery] = useState("");
  const router = useRouter();
  const focus = useFocusReturn();
  // What was picked runs once the search has closed and the focus is back where it was, so a page that then asks
  // "Save your changes?" returns to that field.
  const picked = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key?.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, []);

  const pick = (run: () => void) => {
    picked.current = run;
    setOpen(false);
  };
  const go = (href: string) =>
    pick(() => {
      if (requestLeave(href)) router.push(href);
    });

  return (
    <>
      {showTrigger && (
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className={cn("w-full max-w-64 justify-start font-normal text-subtle-foreground", triggerClassName)}
      >
        <SearchIcon data-icon="inline-start" />
        Search Saella…
        <KbdGroup className="ml-auto">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>
      )}
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search"
        description="Go to a page or run an action"
        contentProps={{
          onOpenAutoFocus: () => {
            setQuery("");
            focus.onOpenAutoFocus();
          },
          onCloseAutoFocus: (e) => {
            focus.onCloseAutoFocus(e);
            picked.current?.();
            picked.current = null;
          },
        }}
      >
        {/* Plain substring match, as in MultiSelect: cmdk's fuzzy one finds Insights for "hotel". */}
        <Command
          filter={(value, search, keywords = []) =>
            [value, ...keywords].some((x) => x.toLowerCase().includes(search.trim().toLowerCase())) ? 1 : 0
          }
        >
          <CommandInput placeholder="Search pages and actions…" value={query} onValueChange={setQuery} />
          <CommandList>
            {/* Nothing found, after Beautiful UI's SearchList (MIT): an icon, what happened, what to try. */}
            <CommandEmpty className="py-0">
              <Empty className="gap-3 border-0 py-8 md:py-8 animate-in fade-in duration-300 motion-reduce:animate-none">
                <EmptyHeader className="gap-1">
                  <EmptyMedia variant="icon">
                    <SearchIcon />
                  </EmptyMedia>
                  <EmptyTitle className="text-sm">No results</EmptyTitle>
                  <EmptyDescription>Try a page name, like “Campaigns”.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </CommandEmpty>
            <CommandGroup heading="Actions">
              <CommandItem onSelect={() => pick(() => onAskAgent?.())}>
                {/* The agent's face, as on the launcher (DESIGN.md §2: the agent is Saella, not ✨). */}
                <SaellaAvatar variant="nav" size={20} className="-mx-0.5" />
                <TextHighlight text="Ask the agent" query={query} />
              </CommandItem>
              <CommandItem onSelect={() => go("/campaigns/new")}>
                <PlusIcon />
                <TextHighlight text="New campaign" query={query} />
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Pages">
              {navItems.map((item) => (
                <CommandItem key={item.href} keywords={item.keywords} onSelect={() => go(item.href)}>
                  <item.icon />
                  <TextHighlight text={item.label} query={query} />
                </CommandItem>
              ))}
              {/* Tabs and sub-pages (CRM tabs, Settings pages), straight to the page asked for. */}
              {subPages.map((item) => (
                <CommandItem
                  key={`${item.parent}-${item.href}`}
                  value={`${item.label} ${item.parent}`}
                  keywords={item.keywords}
                  onSelect={() => go(item.href)}
                >
                  <item.icon />
                  <TextHighlight text={item.label} query={query} />
                  <span className="ml-auto text-xs text-muted-foreground">{item.parent}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
