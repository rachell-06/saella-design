"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

// Saella on her envelope (draft, designer 2026-12-01): the brand character from the LP (Saella LP Chibi.tsx,
// BRAND_CHARACTER: heart bun in brand color, round glasses, 2 lashes, flat white, no grey shading) with the legs of
// 03 Brand/saella-character-wave.png, seated on a closed envelope, for the agent's start page. Saella's job is email
// outreach: she rides what she delivers. Colors follow the theme through THEME (below): ink = currentColor,
// fill = --char-fill, limbs (drawn on the page) = --char-limb, bun and seal = brand.
// Two uses of one drawing (SaellaRider):
//   fly:   the intro (saella-intro-flight.tsx): she rides in around the page, speed lines behind her, waving twice.
//   hover: SaellaHover, over the question: she never lands (designer 2026-12-01). The envelope and she float up and down
//          together over a soft shadow that shrinks as they rise; she blinks, waves now and then (the arm rises, waves,
//          rests on the envelope's edge again), looks down at the composer while the user types (no waving then), and
//          cheers (a hop on her seat, hand wiggling, a grin) when a job is picked or she is clicked.
// The arms change pose by morphing their path (CSS `d`; Safari jumps instead). All motion is off with reduced motion:
// she sits on the envelope in place, hand up.
// Units: origin at the bottom centre of the body; the head is ~40 wide. Arms are drawn from the shoulder (0,0) and the
// left one is the right one mirrored, so one table of paths serves both.

const INK = "currentColor";
const FILL = "var(--char-fill)";
const LIMB = "var(--char-limb)";
// Light: ink = foreground, fill = background. Dark: never a negative (LP visual-direction §9): keep the light head, body
// and envelope with dark ink on them, and draw the limbs, speed lines and shadow light so they show on the dark page.
// Same as the sign-in character ((auth)/_components/saella-character.tsx).
const THEME =
  "text-foreground [--char-fill:var(--background)] [--char-limb:currentColor] dark:text-background dark:[--char-fill:var(--foreground)] dark:[--char-limb:var(--foreground)]";
const SW = 1.9;
const BUN = "M-7 -55 C-13 -66 -7 -74 0 -69 C2 -76 13 -75 10.5 -65 C9.5 -61.5 8 -58 6 -55 Z";
const LASH = "M-2 -0.9 Q-2.9 -1.5 -3.2 -3 M-2 -0.9 Q-3.4 -0.7 -4.1 -1.7";
const SMILE = "M-3.2 -28.5 Q0 -25.5 3.2 -28.5";
const GRIN = "M-3.8 -29.2 Q0 -22.6 3.8 -29.2";

/** One arm from the shoulder: the line (same commands in every pose so it can morph) and the hand's centre. */
const ARM = {
  // Down to the envelope's top edge, the hand gripping it.
  hold: { d: "M0 0 C4 3.5 7.5 8 7.6 12.4", hand: [7.6, 16] },
  wave: { d: "M0 1 C12 -3 18 -18 19 -32", hand: [19, -36] },
  cheer: { d: "M0 -1.5 C5 -9 10 -15 12 -26", hand: [13, -30] },
} as const;
type Pose = keyof typeof ARM;

// The hover's wave loop: the hand up and one wave, then a rest on the envelope's edge (the CSS durations match:
// globals.css, `saella-rider` hover rules).
const WAVE_MS = 1900;
const REST_MS = 2600;

function Arm({ pose, side }: { pose: Pose; side: "r" | "l" }) {
  const { d, hand } = ARM[pose];
  return (
    <g transform={side === "r" ? "translate(11 -15)" : "translate(-11 -15) scale(-1 1)"} className={`saella-char-arm-${side}`}>
      <g className="saella-char-swing">
        <path d={d} style={{ d: `path("${d}")` }} stroke={LIMB} strokeWidth={1.7} strokeLinecap="round" className="saella-char-morph" />
        <circle
          r={3.8}
          fill={FILL}
          stroke={LIMB}
          strokeWidth={1.6}
          style={{ transform: `translate(${hand[0]}px, ${hand[1]}px)` }}
          className="saella-char-morph"
        />
      </g>
    </g>
  );
}

/** The head: bun, ears, face, glasses, eyes (they blink, and look down while the user types), mouth. */
function Head({ grin = false }: { grin?: boolean }) {
  return (
    <>
      <path d={BUN} fill="var(--brand)" stroke={INK} strokeWidth={1.7} strokeLinejoin="round" />
      <circle cx={-20} cy={-39} r={4.2} fill={FILL} stroke={INK} strokeWidth={1.6} />
      <circle cx={20} cy={-39} r={4.2} fill={FILL} stroke={INK} strokeWidth={1.6} />
      <ellipse cy={-40} rx={20} ry={19.5} fill={FILL} stroke={INK} strokeWidth={SW} />
      <g fill={FILL} stroke={INK} strokeWidth={1.6}>
        <circle cx={-8} cy={-38} r={6.5} />
        <circle cx={8} cy={-38} r={6.5} />
        <path d="M-1.5 -38.5 H1.5" fill="none" />
      </g>
      {/* eyes: lashes + dots; they look down together and blink */}
      <g className="saella-char-look">
        {[-1, 1].map((side) => (
          // The CSS blink replaces an SVG transform attribute, so the place and the blink sit on separate groups.
          <g key={side} transform={`translate(${side * 8} -38)`}>
            <g className="saella-char-eye">
              <path transform={`scale(${-side} 1)`} d={LASH} stroke={INK} strokeWidth={0.85} strokeLinecap="round" />
              <circle r={2.1} fill={INK} />
            </g>
          </g>
        ))}
      </g>
      <path
        d={grin ? GRIN : SMILE}
        style={{ d: `path("${grin ? GRIN : SMILE}")` }}
        fill={grin ? INK : "none"}
        stroke={INK}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="saella-char-morph"
      />
    </>
  );
}

/** The body: a rounded bell, bottom edge at y 0. */
function Body() {
  return (
    <path
      d="M-13 0 C-13.5 -13 -9 -21 0 -21 C9 -21 13.5 -13 13 0 Z"
      fill={FILL}
      stroke={INK}
      strokeWidth={SW}
      strokeLinejoin="round"
    />
  );
}

/** The rider's box, figure units; the figure's origin (bottom centre of the body) sits at (-x, -y) inside it. It holds
 *  every motion: the float and the cheer's hop lift the bun to y≈-90, the speed lines reach x -47 and 89, the shadow
 *  y≈60. Keep all motion inside it, no overflow-visible: Chrome leaves stale paint where an animated SVG child drew
 *  outside the svg's box. */
export const RIDER_BOX = { x: -50, y: -92, w: 144, h: 156 } as const;
const RIDER_VIEWBOX = `${RIDER_BOX.x} ${RIDER_BOX.y} ${RIDER_BOX.w} ${RIDER_BOX.h}`;
// The envelope (designer 2026-12-01): ~1.8x her width, flap as a V, a heart seal like her bun at the flap's point.
const ENV = { x: -22, y: 0.5, w: 86, h: 50 };
const SEAL = "M0 3.4 C-4.4 0.6 -5.4 -2.2 -3.7 -3.5 C-2.3 -4.5 -0.6 -3.7 0 -2.3 C0.6 -3.7 2.3 -4.5 3.7 -3.5 C5.4 -2.2 4.4 0.6 0 3.4 Z";

/** Saella seated on the top edge of a closed envelope: thighs forward over it, shins hanging over the front, the left
 *  hand gripping the edge, the right one waving, cheering or resting on the edge (`pose`). `state`: `fly` shows the
 *  speed lines (`.saella-rider-trail`, their opacity driven by the flight) and waves twice; `hover` floats over its
 *  shadow and runs the hover's CSS; `away` is hidden, in place (the hover while the intro flies). */
export function SaellaRider({
  state,
  pose = "wave",
  looking = false,
  className,
  ...props
}: {
  state: "fly" | "hover" | "away";
  pose?: Pose;
  /** The user is typing: eyes down on the composer. */
  looking?: boolean;
} & React.ComponentProps<"svg">) {
  const v = ENV.x + ENV.w / 2;
  return (
    <svg
      aria-hidden
      viewBox={RIDER_VIEWBOX}
      fill="none"
      data-state={state}
      data-pose={pose}
      data-looking={looking || undefined}
      className={cn("saella-rider", THEME, className)}
      {...props}
    >
      {/* shadow: stays put while she floats; shrinks and fades as she rises */}
      <g className="saella-rider-ground">
        <ellipse className="saella-rider-shadow" cx={v} cy={58} rx={30} ry={2.8} fill="color-mix(in oklch, var(--char-limb) 10%, transparent)" />
      </g>
      <g className="saella-rider-float">
        {/* speed lines: the right-hand set trails her when she flies left */}
        {[1, -1].map((dir) => (
          <g
            key={dir}
            data-dir={dir > 0 ? "r" : "l"}
            transform={dir > 0 ? undefined : `translate(${2 * v} 0) scale(-1 1)`}
            className="saella-rider-trail"
            stroke={LIMB}
            strokeWidth={1.6}
            strokeLinecap="round"
            opacity={0}
          >
            <path d="M-29 14 H-41" />
            <path d="M-27 25.5 H-47" />
            <path d="M-29 37 H-38" />
          </g>
        ))}
        <rect {...{ x: ENV.x, y: ENV.y, width: ENV.w, height: ENV.h }} rx={3.5} fill={FILL} stroke={INK} strokeWidth={SW} />
        <path
          d={`M${ENV.x + 1.2} ${ENV.y + 1.5} L${v} 28 L${ENV.x + ENV.w - 1.2} ${ENV.y + 1.5}`}
          stroke={INK}
          strokeWidth={1.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d={SEAL} transform={`translate(${v} 28.6)`} fill="var(--brand)" stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
        {/* she hops on her seat in the cheer; the envelope stays */}
        <g className="saella-rider-hop">
          {/* legs: hips at the body's edge, knees just over the envelope's top, shins swinging below them; drawn on the
              envelope, not the page, so in ink (dark: dark on the light envelope) */}
          <g stroke={INK} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
            {[-1, 1].map((side) => (
              <g key={side}>
                <path d={`M${side * 5.5} -1 L${side * 9} 3.6`} />
                <g transform={`translate(${side * 9} 3.6)`}>
                  <g className={side < 0 ? "saella-rider-shin" : "saella-rider-shin saella-rider-shin-r"}>
                    <path d={`M0 0 L${side * -0.6} 14.4 L${side * 4.4} 15.6`} />
                  </g>
                </g>
              </g>
            ))}
          </g>
          <Body />
          <Head grin={pose === "cheer"} />
          <Arm side="l" pose="hold" />
          <Arm side="r" pose={pose} />
        </g>
      </g>
    </svg>
  );
}

/** The box SaellaHover fills, figure units: the standing Saella's old box (h-49.5 on the page), so the layout under it
 *  is the same. The rider's origin sits at HOVER in it: the envelope centred, its shadow at the box's foot. */
const SLOT = { w: 90, h: 126 };
const HOVER = { x: 24, y: 66 };
const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;

/** Saella hovering on her envelope over the agent page's question. Hidden (`arrived` false) while the intro flies the
 *  same drawing in to this exact place (saella-intro-flight.tsx, `target`); the loops start when she arrives. */
export function SaellaHover({
  arrived,
  looking = false,
  cheerKey,
  className,
  ref,
}: {
  arrived: boolean;
  looking?: boolean;
  /** Changes when something worth a cheer happens (a job picked). */
  cheerKey?: number;
  className?: string;
  /** The rider's svg: where the intro's flight ends. */
  ref?: React.Ref<SVGSVGElement>;
}) {
  const [cheering, setCheering] = useState(false);
  const [seenKey, setSeenKey] = useState(cheerKey);
  if (cheerKey !== seenKey) {
    setSeenKey(cheerKey);
    setCheering(true);
  }
  useEffect(() => {
    if (!cheering) return;
    const t = window.setTimeout(() => setCheering(false), 1300);
    return () => window.clearTimeout(t);
  }, [cheering]);
  // The wave loop, from her arrival: she arrives with the hand up (as the flight's rider), waves, rests it, waves again.
  // Not with reduced motion: the hand stays up.
  const [waving, setWaving] = useState(true);
  useEffect(() => {
    if (!arrived || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let up = true;
    let t = 0;
    const step = () => {
      t = window.setTimeout(() => {
        up = !up;
        setWaving(up);
        step();
      }, up ? WAVE_MS : REST_MS);
    };
    step();
    return () => window.clearTimeout(t);
  }, [arrived]);

  const pose: Pose = cheering ? "cheer" : waving && !looking ? "wave" : "hold";
  return (
    <div className={cn("relative aspect-[90/126]", className)}>
      <SaellaRider
        ref={ref}
        state={arrived ? "hover" : "away"}
        pose={pose}
        looking={looking}
        className="pointer-events-none absolute"
        style={{
          left: pct(HOVER.x + RIDER_BOX.x, SLOT.w),
          top: pct(HOVER.y + RIDER_BOX.y, SLOT.h),
          width: pct(RIDER_BOX.w, SLOT.w),
          height: pct(RIDER_BOX.h, SLOT.h),
        }}
        onClick={() => setCheering(true)}
      />
    </div>
  );
}
