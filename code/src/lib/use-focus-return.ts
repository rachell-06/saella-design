"use client";

import { useRef } from "react";

/** Focus on a field that says what's missing: once it is on screen and no dialog over it is still closing. */
export function focusField(id: string, tries = 40) {
  window.setTimeout(() => {
    const el = document.getElementById(id);
    if (el && !document.querySelector("[role=alertdialog]")) el.focus();
    else if (tries) focusField(id, tries - 1);
  }, 50);
}

/** The button that opened the menu or popover `el` sits in. */
const openerOf = (el: HTMLElement | null, box: string) => {
  const id = el?.closest<HTMLElement>(box)?.id;
  return id ? document.querySelector<HTMLElement>(`[aria-controls="${id}"]`) : null;
};

// Where the focus was last. A table can redraw its row on the very click that opens the dialog, and the focus is on
// <body> by the time it opens.
let last: HTMLElement | null = null;
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (e) => {
    const el = e.target as HTMLElement;
    last = openerOf(el, "[role=menu]") ?? el;
  });
}

const nameOf = (el: HTMLElement) => el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "";

/** The element, or the one a table redrew in its place meanwhile: same tag, same name. */
function stillThere(el: HTMLElement | null) {
  if (!el || el.isConnected) return el;
  const name = nameOf(el);
  return name ? [...document.querySelectorAll<HTMLElement>(el.tagName)].find((x) => nameOf(x) === name) : null;
}

/**
 * Focus back to what opened a controlled dialog. Radix returns focus only to a `DialogTrigger`; dialogs opened from a
 * button elsewhere or a menu item (Buy credits, ⋯ › Edit) would drop focus on <body>. Spread the result on
 * `DialogContent`. A menu item that opened it is gone by then, so its menu's trigger takes the focus instead.
 * `fallback`: where focus goes when the opener itself is gone (a deleted row, a closed sheet); the page otherwise.
 */
export function useFocusReturn(fallback?: () => HTMLElement | null | undefined) {
  const from = useRef<HTMLElement | null>(null);
  // Opened from inside a popover: its trigger, for when the popover closed meanwhile.
  const popover = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      const active = document.activeElement as HTMLElement | null;
      const el = active === document.body && last && !last.isConnected ? last : active;
      // Opened from a menu: remember the menu's trigger (the item unmounts with the menu).
      from.current = openerOf(el, "[role=menu]") ?? el;
      popover.current = openerOf(el, "[data-slot=popover-content]");
    },
    onCloseAutoFocus: (e: Event) => {
      const took = (el?: HTMLElement | null) => {
        if (!el?.isConnected || el === document.body) return false;
        el.focus();
        return document.activeElement === el;
      };
      // Two dialogs closing together (Discard closes the form too): the outer one has put the focus back already.
      const settled = () => {
        const now = document.activeElement;
        return Boolean(now && now !== document.body && !(e.target as Node | null)?.contains(now));
      };
      if (
        took(stillThere(from.current)) ||
        took(popover.current) ||
        settled() ||
        took(fallback?.()) ||
        took(document.getElementById("page-content"))
      )
        e.preventDefault();
    },
  };
}
