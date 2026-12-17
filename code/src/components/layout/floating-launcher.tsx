"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { AgentLauncher } from "@/components/layout/agent-panel";
import { cn } from "@/lib/utils";

// The floating "Ask the agent" bubble, movable (designer 2026-12-01: it covered the table's pagination). Bottom right
// by default. Press and drag it anywhere; on release it snaps to the nearer side (left or right) at the height it was
// dropped, so it never floats mid-page, and the place is remembered in this browser. A press without a drag is a
// click: it opens the agent. Keyboard users reach it by Tab as before; Alt+↑/↓ moves it up or down, Alt+←/→ to a side.
// It steps aside (designer 2026-12-15, QA: it covered pagers and the last row's "⋯"): when a control of the page sits
// under its spot, it slides to the nearest free height (up or down, at most REACH away), and back once the control is
// gone. Checked when the page settles (after a scroll, a resize or a change in the page), never while scrolling, so
// it doesn't chase the rows.
// In Settings (designer 2026-12-16: it covered the logo, the DNS statuses and the rows' "⋯") it tucks into the right
// edge, PEEK px showing, and slides out on hover or Tab.

type Spot = { side: "left" | "right"; bottom: number };
/** Right 32px (designer 2026-12-10: the spec's 20px sat too tight on the edge once it grew to 64px). Bottom 108px, back where it was (designer 2026-12-10): at the spec's 12px it
 *  covered the sticky footers (New post's Next) and pagers. Its top is 100svh − 172px (64px bubble)
 *  (lib/scroll.ts SCROLL_TWO_PANE stops above it). */
const DEFAULT: Spot = { side: "right", bottom: 108 };
/** Gap to the screen side. */
const EDGE = 32;
/** How much of it shows while tucked into the edge (px). */
const PEEK = 26;
/** Lowest it may be dropped. */
const MIN_BOTTOM = 12;
const KEY = "saella:launcher-spot";
/** Moves under this many pixels are still a click. */
const DRAG_FROM = 4;

// The saved spot as a tiny store: read after hydration (the server and the first paint use the default).
let saved: Spot | null = null;
const listeners = new Set<() => void>();
function read(): Spot {
  if (saved) return saved;
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (v && (v.side === "left" || v.side === "right") && typeof v.bottom === "number") saved = v;
  } catch {
    // storage blocked: the default
  }
  return saved ?? DEFAULT;
}
function write(spot: Spot) {
  saved = spot;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(spot));
  } catch {
    // storage blocked: kept for this visit only
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** What the bubble must not cover: anything on the page that is clicked or typed in. */
const CONTROL =
  'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"], [role="combobox"], [role="menuitem"]';
/** How far it may step aside, and in what steps (px). */
const REACH = 240;
const STEP = 8;
/** Wait for the page to settle before looking (ms). */
const SETTLE = 150;

/** A control in a list that scrolls on its own (a table's rows): the user can scroll it out from under the bubble. */
function inScrollingList(el: Element, page: HTMLElement) {
  for (let p = el.parentElement; p && p !== page; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight + 1) return true;
  }
  return false;
}

/** The nearest bottom to `base` where the bubble covers no control of the page. None free: the nearest where it covers
 *  only rows of a list that scrolls (never a pager or a footer button); else `base`. */
function freeBottom(base: number, box: HTMLElement): number {
  const page = document.getElementById("page-content");
  if (!page) return base;
  const r = box.getBoundingClientRect();
  const h = r.height;
  // The bubble is round: its centre, a ring inside and a ring 4px outside its edge (a little air around it), not its
  // box's empty corners.
  const cx = r.left + r.width / 2;
  const rad = Math.min(r.width, h) / 2;
  const ring = (k: number, n: number) => Array.from({ length: n }, (_, i) => [Math.cos((2 * i * Math.PI) / n) * k, Math.sin((2 * i * Math.PI) / n) * k]);
  const points = [[0, 0], ...ring(rad * 0.55, 8), ...ring(rad + 4, 20)];
  // 0 free, 1 only rows of a scrolling list, 2 a control that stays put.
  const cost = (bottom: number) => {
    const cy = window.innerHeight - bottom - h / 2;
    let worst = 0;
    for (const [dx, dy] of points)
      for (const el of document.elementsFromPoint(cx + dx, cy + dy)) {
        if (!page.contains(el) || !el.matches(CONTROL)) continue;
        if (!inScrollingList(el, page)) return 2;
        worst = 1;
      }
    return worst;
  };
  const max = window.innerHeight - h - 64;
  const tries: number[] = [];
  for (let d = 0; d <= REACH; d += STEP) for (const b of d ? [base + d, base - d] : [base]) if (b >= MIN_BOTTOM && b <= max) tries.push(b);
  // Nearest first, stopping at the first free spot: on most pages its own spot is free and one look is enough.
  let fallback: number | null = null;
  for (const b of tries) {
    const c = cost(b);
    if (c === 0) return b;
    if (c === 1 && fallback === null) fallback = b;
  }
  return fallback ?? base;
}

const clampBottom = (b: number, height: number) => Math.round(Math.min(Math.max(b, MIN_BOTTOM), window.innerHeight - height - 64));

/** `open`: the agent is open beside the page; the bubble stays mounted and fades out (data-open). */
export function FloatingLauncher({
  ref,
  onOpen,
  open = false,
}: {
  /** The bubble's button: app-shell puts focus back on it when the dock closes. */
  ref?: React.Ref<HTMLButtonElement>;
  onOpen: () => void;
  open?: boolean;
}) {
  const spot = useSyncExternalStore(subscribe, read, () => DEFAULT);
  // While dragging: the bubble's live top-left, free on the page.
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const suppress = useRef(false);
  // The height it stepped aside to (null: its own spot).
  const [aside, setAside] = useState<number | null>(null);

  useEffect(() => {
    if (open || drag) return;
    let timer = 0;
    const look = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        // A dialog or sheet over the page: the controls under it can't be clicked, nothing to step aside from.
        if (!box.current || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
        const b = freeBottom(spot.bottom, box.current);
        setAside(b === spot.bottom ? null : b);
      }, SETTLE);
    };
    look();
    const page = document.getElementById("page-content");
    const changes = new MutationObserver(look);
    if (page) changes.observe(page, { childList: true, subtree: true });
    // Capture: the tables and panes scroll on their own, not only the page.
    document.addEventListener("scroll", look, { capture: true, passive: true });
    window.addEventListener("resize", look);
    return () => {
      window.clearTimeout(timer);
      changes.disconnect();
      document.removeEventListener("scroll", look, { capture: true });
      window.removeEventListener("resize", look);
    };
  }, [spot.bottom, spot.side, open, drag]);
  const bottom = aside ?? spot.bottom;
  const tucked = usePathname().startsWith("/settings") && spot.side === "right" && !drag;

  // From the press on, the pointer is followed on the whole window (it leaves the bubble at once on a quick drag).
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const s = { px: e.clientX, py: e.clientY, x: r.left, y: r.top, w: r.width, h: r.height, moved: false };
    let last: { x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - s.px;
      const dy = ev.clientY - s.py;
      if (!s.moved && Math.hypot(dx, dy) < DRAG_FROM) return;
      s.moved = true;
      last = { x: s.x + dx, y: s.y + dy };
      setDrag(last);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (!s.moved || !last) return;
      // The click that ends a drag must not open the agent.
      suppress.current = true;
      window.setTimeout(() => (suppress.current = false), 0);
      const side = last.x + s.w / 2 < window.innerWidth / 2 ? "left" : "right";
      write({ side, bottom: clampBottom(window.innerHeight - last.y - s.h, s.h) });
      // Put where the user dropped it; it steps aside again only if something is under it there.
      setAside(null);
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!e.altKey) return;
    const h = box.current?.getBoundingClientRect().height ?? 64;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      // From where it shows (it may have stepped aside), not from its saved spot.
      write({ ...spot, bottom: clampBottom(bottom + (e.key === "ArrowUp" ? 48 : -48), h) });
      setAside(null);
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      write({ ...spot, side: e.key === "ArrowLeft" ? "left" : "right" });
    }
  };

  return (
    <div
      ref={box}
      // flex: no line box around the textless button (its baseline would add a descender gap under it).
      className={cn(
        "fixed z-40 flex touch-none select-none",
        // Faded out while the agent is open: it must not catch clicks meant for the chat under it.
        open && "pointer-events-none",
        drag ? "cursor-grabbing" : "transition-[left,right,bottom,translate] duration-200 ease-out motion-reduce:transition-none",
        // The strip after it keeps the hover while it slides out from under the pointer.
        tucked &&
          "translate-x-(--tuck) after:absolute after:inset-y-0 after:left-full after:w-8 hover:translate-x-0 has-[:focus-visible]:translate-x-0",
      )}
      // On the left it sits past the sidebar's icon rail, not on it.
      style={
        drag
          ? { left: drag.x, top: drag.y }
          : spot.side === "left"
            ? { left: `calc(var(--sidebar-width-icon, 3rem) + ${EDGE}px)`, bottom }
            : ({ right: EDGE, bottom, "--tuck": `calc(100% + ${EDGE - PEEK}px)` } as React.CSSProperties)
      }
      onPointerDown={onPointerDown}
      // A drag ends with a click on the button: swallow it, only a plain press opens the agent.
      onClickCapture={(e) => {
        if (!suppress.current) {
          // Tucked: pressed at the edge, it has slid out from under the pointer by now. Still a press on the bubble.
          if (e.target === e.currentTarget) onOpen();
          return;
        }
        e.stopPropagation();
        e.preventDefault();
      }}
      onKeyDown={onKeyDown}
    >
      <AgentLauncher ref={ref} onClick={onOpen} open={open} side={spot.side} className={cn(drag && "pointer-events-none")} />
    </div>
  );
}
