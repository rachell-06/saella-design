"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { AgentLauncher } from "@/components/layout/agent-panel";
import { cn } from "@/lib/utils";

// The floating "Ask the agent" bubble, movable (designer 2026-12-01: it covered the table's pagination). Bottom right
// by default. Press and drag it anywhere; on release it snaps to the nearer side (left or right) at the height it was
// dropped, so it never floats mid-page, and the place is remembered in this browser. A press without a drag is a
// click: it opens the agent. Keyboard users reach it by Tab as before; Alt+↑/↓ moves it up or down, Alt+←/→ to a side.

type Spot = { side: "left" | "right"; bottom: number };
/** Right 32px (designer 2026-12-10: the spec's 20px sat too tight on the edge once it grew to 64px). Bottom 108px, back where it was (designer 2026-12-10): at the spec's 12px it
 *  covered the sticky footers (New post's Next) and pagers. Its top is 100svh − 172px (64px bubble)
 *  (lib/scroll.ts SCROLL_TWO_PANE stops above it). */
const DEFAULT: Spot = { side: "right", bottom: 108 };
/** Gap to the screen side. */
const EDGE = 32;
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
      write({ ...spot, bottom: clampBottom(spot.bottom + (e.key === "ArrowUp" ? 48 : -48), h) });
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
      className={cn("fixed z-40 flex touch-none select-none",drag ? "cursor-grabbing" : "transition-[left,right,bottom] duration-200 ease-out motion-reduce:transition-none")}
      // On the left it sits past the sidebar's icon rail, not on it.
      style={
        drag
          ? { left: drag.x, top: drag.y }
          : spot.side === "left"
            ? { left: `calc(var(--sidebar-width-icon, 3rem) + ${EDGE}px)`, bottom: spot.bottom }
            : { right: EDGE, bottom: spot.bottom }
      }
      onPointerDown={onPointerDown}
      // A drag ends with a click on the button: swallow it, only a plain press opens the agent.
      onClickCapture={(e) => {
        if (!suppress.current) return;
        e.stopPropagation();
        e.preventDefault();
      }}
      onKeyDown={onKeyDown}
    >
      <AgentLauncher ref={ref} onClick={onOpen} open={open} side={spot.side} className={cn(drag && "pointer-events-none")} />
    </div>
  );
}
