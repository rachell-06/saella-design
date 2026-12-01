"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { AgentLauncher } from "@/components/layout/agent-panel";
import { cn } from "@/lib/utils";

// The floating "Ask the agent" bubble, movable (designer 2026-12-01: it covered the table's pagination). Bottom right
// by default. Press and drag it anywhere; on release it snaps to the nearer side (left or right) at the height it was
// dropped, so it never floats mid-page, and the place is remembered in this browser. A press without a drag is a
// click: it opens the agent. Keyboard users reach it by Tab as before; Alt+↑/↓ moves it up or down, Alt+←/→ to a side.

type Spot = { side: "left" | "right"; bottom: number };
const DEFAULT: Spot = { side: "right", bottom: 24 };
const EDGE = 24;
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

const clampBottom = (b: number, height: number) => Math.round(Math.min(Math.max(b, EDGE), window.innerHeight - height - 64));

export function FloatingLauncher({ onOpen }: { onOpen: () => void }) {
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
    const h = box.current?.getBoundingClientRect().height ?? 48;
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
      className={cn("fixed z-40 touch-none select-none", drag ? "cursor-grabbing" : "transition-[left,right,bottom] duration-200 ease-out motion-reduce:transition-none")}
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
      <AgentLauncher onClick={onOpen} className={cn(drag && "pointer-events-none")} />
    </div>
  );
}
