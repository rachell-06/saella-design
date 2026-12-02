"use client";

import { useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CURRENT_VERSION, RELEASES } from "@/lib/mock/releases";
import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { formatDay } from "@/lib/time";
import { useFocusReturn } from "@/lib/use-focus-return";

// What's new (help menu "?"): the releases, newest first, in a Sheet from the right: reading beside the page, no task
// to finish (PATTERNS 9.9). Real entries from the PRD's Versions tab (lib/mock/releases.ts). The first is the version
// the app runs, marked "Current".
// Unread: until the user opens this panel on the current version, the "?" button and its menu item carry an orange dot
// (useWhatsNewUnread). The last version seen is kept in localStorage; without storage (private window, blocked) the
// dot shows until opened in this tab, and everything still renders.

const SEEN_KEY = "saella:whats-new-seen";
let seenHere: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
};

function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) ?? seenHere;
  } catch {
    return seenHere;
  }
}

function markSeen() {
  seenHere = CURRENT_VERSION;
  try {
    localStorage.setItem(SEEN_KEY, CURRENT_VERSION);
  } catch {}
  listeners.forEach((l) => l());
}

/** True while the current release hasn't been opened. False on the server and the first render (no dot flash). */
export function useWhatsNewUnread() {
  return useSyncExternalStore(subscribe, () => readSeen() !== CURRENT_VERSION, () => false);
}

/** "Area: change" → the area in bold. */
function Item({ text }: { text: string }) {
  const i = text.indexOf(": ");
  if (i < 0) return <li>{text}</li>;
  return (
    <li>
      <span className="font-medium">{text.slice(0, i)}:</span> {text.slice(i + 2)}
    </li>
  );
}

export function WhatsNewSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const focusReturn = useFocusReturn();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="flex w-full flex-col gap-0 sm:max-w-md"
        tabIndex={-1}
        // Nothing to type: focus the panel itself, and opening it is what marks the release as seen.
        onOpenAutoFocus={(e) => {
          focusReturn.onOpenAutoFocus();
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
          markSeen();
        }}
        onCloseAutoFocus={focusReturn.onCloseAutoFocus}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>What&apos;s new</SheetTitle>
          <SheetDescription className="sr-only">Saella updates, newest first</SheetDescription>
        </SheetHeader>
        <div className={SCROLL_SHEET_BODY}>
          <ol className="flex flex-col">
            {RELEASES.map((r, i) => (
              <li key={r.version} className="flex flex-col gap-2 border-b p-4 last:border-b-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold tabular-nums">v{r.version}</h3>
                  {i === 0 && <Badge variant="secondary">Current</Badge>}
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">{formatDay(r.date)}</span>
                </div>
                <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-foreground marker:text-muted-foreground">
                  {r.items.map((t) => (
                    <Item key={t} text={t} />
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </SheetContent>
    </Sheet>
  );
}
