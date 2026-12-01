"use client";

import { useSyncExternalStore } from "react";

// Whether the page content (app-shell's #page-content, the one scroll area of every screen) has scrolled from its top.
// A sticky block shows its bottom line only then (designer 2026-12-01, as Linear / Notion / GitHub): at the top the
// space under it already separates it; once content slides under it, the line marks where it ends.

const area = () => (typeof document === "undefined" ? null : document.getElementById("page-content"));

function subscribe(onChange: () => void) {
  const el = area();
  el?.addEventListener("scroll", onChange, { passive: true });
  return () => el?.removeEventListener("scroll", onChange);
}

export function usePageScrolled() {
  return useSyncExternalStore(subscribe, () => (area()?.scrollTop ?? 0) > 0, () => false);
}
