"use client";

import { useEffect, useEffectEvent, useRef } from "react";

import { RIDER_BOX, SaellaRider } from "./saella-character";

// The agent page's intro (draft, designer 2026-12-01): Saella rides a flying envelope once around the page and comes to
// a stop, still on it, at her place over the question, where SaellaHover takes over (she never lands: designer
// 2026-12-01). Saella's job is email outreach: she rides what she delivers. Over the start view's main area, under
// nothing that can be clicked (pointer-events-none, overflow-hidden so nothing scrolls sideways). The path is built
// from the area's size at mount:
//   in from just off the left edge (upper third) → right, high over her place → down the right margin → left along
//   the space under the job lines → up the left margin → glides down into her place.
// Banking: a small turn into each curve (≤ 11°, from the sideways pull of the path), never `offset-rotate: auto`.
// Handoff: the flight ends with this rider's box exactly on the hover's (same drawing, same scale, bank 0, the hand up),
// so the swap is invisible; the hover's float and wave start from rest there.
// Any click, key or resize during it skips to the end. Reduced motion: no flight at all.

const FLY_MS = 3300;
/** The rider's drawn parts around the figure's origin, in figure units: head and envelope, without the speed lines. */
const ART = { left: -26, right: 66, top: -78, bottom: 52, cx: 20, cy: -13 };
const MAX_BANK = 11;

type Pt = [number, number];

/** Centripetal Catmull-Rom through the points (no cusps or loops at tight corners), as a dense polyline. */
function spline(pts: Pt[], perSeg = 48): Pt[] {
  const n = pts.length;
  const p = [
    [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]] as Pt,
    ...pts,
    [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]] as Pt,
  ];
  const knot = (a: Pt, b: Pt) => Math.max(1e-3, Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5);
  const mix = (a: Pt, b: Pt, ta: number, tb: number, t: number): Pt => {
    const k = (t - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const out: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    for (let j = 0; j < perSeg; j++) {
      const t = t1 + ((t2 - t1) * j) / perSeg;
      const a1 = mix(p0, p1, t0, t1, t);
      const a2 = mix(p1, p2, t1, t2, t);
      const a3 = mix(p2, p3, t2, t3, t);
      const b1 = mix(a1, a2, t0, t2, t);
      const b2 = mix(a2, a3, t1, t3, t);
      out.push(mix(b1, b2, t1, t2, t));
    }
  }
  out.push(pts[n - 1]);
  return out;
}

/** The flight's pace, as progress over time: in at a fair speed (she's still off screen), up to full speed, a steady
 *  loop, then a long slow-down into her place over the last quarter. */
function pace() {
  const speed = (t: number) =>
    t < 0.15 ? 0.6 + 0.4 * Math.sin(((t / 0.15) * Math.PI) / 2) : t < 0.72 ? 1 : 0.5 + 0.5 * Math.cos(((t - 0.72) / 0.28) * Math.PI);
  const steps = 600;
  const sum = [0];
  for (let i = 1; i <= steps; i++) sum.push(sum[i - 1] + speed((i - 0.5) / steps));
  return (t: number) => {
    const x = Math.max(0, Math.min(1, t)) * steps;
    const i = Math.min(steps - 1, Math.floor(x));
    return (sum[i] + (sum[i + 1] - sum[i]) * (x - i)) / sum[steps];
  };
}

/** The flight as keyframes: the rider's place, its bank, and how much of each set of speed lines shows. */
function flight(w: number, h: number, slot: Pt, u: number) {
  const [sx, sy] = slot;
  // Lanes for the figure's origin, so the drawn rider keeps inside the area and off the content column (max-w-2xl).
  const col = Math.min(336, w / 2 - 24);
  const minX = 12 - ART.left * u;
  const maxX = w - 12 - ART.right * u;
  const leftX = Math.max(minX, (sx - col) / 2 - ART.cx * u);
  const rightX = Math.min(maxX, (sx + col + w) / 2 - ART.cx * u);
  const topY = 12 - ART.top * u;
  const bottomY = h - 14 - ART.bottom * u;
  const pts: Pt[] = [
    [-(ART.right * u + 24), Math.max(topY + 70, h * 0.3)],
    [sx - 170, topY + 12],
    [sx + 170, topY],
    [rightX, Math.max(topY + 90, h * 0.42)],
    [rightX - 30, bottomY - 24],
    [sx, bottomY],
    [leftX + 30, bottomY - 34],
    [leftX, Math.max(topY + 80, h * 0.38)],
    [sx - 180, Math.max(topY + 24, sy - 90)],
    [sx, sy],
  ];
  const line = spline(pts);
  const len = [0];
  for (let i = 1; i < line.length; i++)
    len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = len[len.length - 1];
  const at = (s: number): Pt => {
    let lo = 0;
    let hi = len.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (len[mid] < s) lo = mid;
      else hi = mid;
    }
    const k = len[hi] === len[lo] ? 0 : (s - len[lo]) / (len[hi] - len[lo]);
    return [line[lo][0] + (line[hi][0] - line[lo][0]) * k, line[lo][1] + (line[hi][1] - line[lo][1]) * k];
  };
  const ease = pace();
  const N = 120;
  const pos = Array.from({ length: N + 1 }, (_, k) => at(ease(k / N) * total));
  // Velocity and the sideways pull (signed: + turning clockwise on screen, which banks clockwise).
  const vel = pos.map((_, k) => {
    const a = pos[Math.max(0, k - 1)];
    const b = pos[Math.min(N, k + 1)];
    return [b[0] - a[0], b[1] - a[1]] as Pt;
  });
  const pull = vel.map((v, k) => {
    const a = vel[Math.max(0, k - 1)];
    const b = vel[Math.min(N, k + 1)];
    const acc: Pt = [b[0] - a[0], b[1] - a[1]];
    const s = Math.hypot(v[0], v[1]);
    return s < 1e-3 ? 0 : (v[0] * acc[1] - v[1] * acc[0]) / s;
  });
  const most = Math.max(...pull.map(Math.abs)) || 1;
  const raw = pull.map((p) => (MAX_BANK * Math.tanh(p / (0.4 * most))) / Math.tanh(2.5));
  const bank = raw.map((_, k) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, k - 4); j <= Math.min(N, k + 4); j++) {
      sum += raw[j];
      n++;
    }
    return Math.max(-MAX_BANK, Math.min(MAX_BANK, sum / n));
  });
  bank[N] = 0;
  const fastest = Math.max(...vel.map((v) => Math.hypot(v[0], v[1]))) || 1;
  const trail = (k: number, dir: 1 | -1) => {
    const s = Math.hypot(vel[k][0], vel[k][1]);
    const along = s ? (dir * vel[k][0]) / s : 0;
    const clamp = (x: number) => Math.max(0, Math.min(1, x));
    return clamp((along - 0.55) * 2.5) * clamp((s / fastest - 0.3) * 2.5);
  };
  return { pos, bank, trail };
}

export function SaellaIntroFlight({
  target,
  onDone,
}: {
  /** The hovering Saella's svg (SaellaHover, hidden while this flies): where the flight ends. */
  target: React.RefObject<SVGSVGElement | null>;
  /** Arrived, skipped, or not played (reduced motion): show the hovering Saella. */
  onDone: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const riderRef = useRef<SVGSVGElement>(null);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    const box = boxRef.current;
    const rider = riderRef.current;
    const hover = target.current;
    if (!box || !rider || !hover || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done();
      return;
    }
    const b = box.getBoundingClientRect();
    const r = hover.getBoundingClientRect();
    const u = r.height / RIDER_BOX.h;
    if (!u || !b.width) {
      done();
      return;
    }
    const ox = -RIDER_BOX.x * u;
    const oy = -RIDER_BOX.y * u;
    const slot: Pt = [r.left - b.left + ox, r.top - b.top + oy];
    Object.assign(rider.style, {
      width: `${r.width}px`,
      height: `${r.height}px`,
      transformOrigin: `${ox + ART.cx * u}px ${oy + ART.cy * u}px`,
    });

    const { pos, bank, trail } = flight(b.width, b.height, slot, u);
    const anims: Animation[] = [];
    const run = (el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => {
      const a = el.animate(frames, { fill: "forwards", ...o });
      anims.push(a);
      return a;
    };
    const fly = run(
      rider,
      pos.map(([x, y], k) => ({ transform: `translate(${x - ox}px, ${y - oy}px) rotate(${bank[k].toFixed(2)}deg)` })),
      { duration: FLY_MS, id: "saella-fly" }
    );
    for (const g of rider.querySelectorAll<SVGGElement>(".saella-rider-trail")) {
      const dir = g.dataset.dir === "r" ? 1 : -1;
      run(g, pos.map((_, k) => ({ opacity: trail(k, dir) })), { duration: FLY_MS, id: "saella-trail" });
    }
    rider.style.visibility = "visible";
    fly.finished.then(() => done()).catch(() => {});

    const skip = () => done();
    const opts = { capture: true, passive: true } as const;
    window.addEventListener("pointerdown", skip, opts);
    window.addEventListener("keydown", skip, opts);
    window.addEventListener("resize", skip, opts);
    return () => {
      for (const a of anims) a.cancel();
      window.removeEventListener("pointerdown", skip, opts);
      window.removeEventListener("keydown", skip, opts);
      window.removeEventListener("resize", skip, opts);
    };
  }, [target]);

  return (
    <div ref={boxRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <SaellaRider ref={riderRef} state="fly" className="invisible absolute top-0 left-0" />
    </div>
  );
}
