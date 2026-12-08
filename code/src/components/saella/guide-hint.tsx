"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

// Where to click next, after a Get started step sends the user to a page (designer 2026-12-08): the step's link carries
// `?guide=<step>`; on arrival a small ink note points at the one control to use, and that control gets a ring. "Got it",
// Esc or a click on the control ends it, and `guide` leaves the URL. The control is found by its visible words, so the
// pages need no markup of their own. Nothing found within a few seconds: nothing shows.

type Coach = { path: string; target: string; text: string };

/** One per Get started step that opens a page (setup-progress.ts STEPS); the words a step's control starts with. */
const COACH: Record<string, Coach> = {
  company: { path: "/settings/workspace", target: "Generate", text: "Click Generate to fill this in from your website." },
  campaign: { path: "/campaigns", target: "New campaign", text: "Click New campaign to start one." },
  template: { path: "/templates", target: "New template", text: "Click New template to write your first email." },
  domain: { path: "/settings/domain", target: "Show DNS record", text: "Open each record, then add it at your DNS host." },
  send: { path: "/batches/new", target: "Select a campaign", text: "Pick your campaign to start the send." },
};

/** The link a step opens: its page, with the note to show there. */
export const guideHref = (key: string, href: string) => (COACH[key] ? `${href}${href.includes("?") ? "&" : "?"}guide=${key}` : href);

const RING = ["ring-2", "ring-primary", "ring-offset-2", "ring-offset-background"];

function findTarget(words: string): HTMLElement | null {
  const els = document.querySelectorAll<HTMLElement>("main button, main a, main [role=combobox]");
  for (const el of els) {
    const name = (el.innerText || el.getAttribute("aria-label") || "").trim();
    if (name.startsWith(words) && el.offsetParent !== null) return el;
  }
  return null;
}

export function GuideHint() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const key = params.get("guide");
  const coach = key ? COACH[key] : undefined;
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);

  const end = useCallback(() => {
    setTarget(null);
    const next = new URLSearchParams(params.toString());
    next.delete("guide");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  }, [params, pathname, router]);

  // Find the control once the page has drawn it (up to ~4s).
  useEffect(() => {
    if (!coach || pathname !== coach.path) return;
    let tries = 0;
    const t = window.setInterval(() => {
      const el = findTarget(coach.target);
      if (el || ++tries > 40) {
        window.clearInterval(t);
        if (el) {
          el.scrollIntoView({ block: "center", behavior: "smooth" });
          setTarget(el);
        }
      }
    }, 100);
    return () => window.clearInterval(t);
  }, [coach, pathname]);

  // Ring the control, follow it on scroll / resize, end on its click or Esc.
  useEffect(() => {
    if (!target) return;
    target.classList.add(...RING);
    const place = () => setBox(target.getBoundingClientRect());
    place();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && end();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey);
    target.addEventListener("click", end);
    return () => {
      target.classList.remove(...RING);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
      target.removeEventListener("click", end);
    };
  }, [target, end]);

  if (!coach || !target || !box) return null;
  // Under the control, its left edge kept on screen; a small arrow points up at it.
  const left = Math.min(Math.max(box.left, 16), window.innerWidth - 296);
  return (
    <div
      role="status"
      className="fixed z-50 w-70 rounded-lg bg-foreground p-3 text-sm text-background shadow-lg animate-in fade-in slide-in-from-top-1 motion-reduce:animate-none"
      style={{ top: box.bottom + 12, left }}
    >
      <span
        aria-hidden
        className="absolute -top-1.5 size-3 rotate-45 bg-foreground"
        style={{ left: Math.min(Math.max(box.left + box.width / 2 - left - 6, 12), 264) }}
      />
      <p className="leading-snug">{coach.text}</p>
      <div className="mt-2 flex justify-end">
        <Button size="sm" variant="ghost" className="h-7 px-2 text-background hover:bg-background/15 hover:text-background" onClick={end}>
          Got it
        </Button>
      </div>
    </div>
  );
}
