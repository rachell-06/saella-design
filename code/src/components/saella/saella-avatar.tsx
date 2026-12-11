import { cn } from "@/lib/utils";

// Saella avatar: the agent's face, ported from the designer's spec files (2026-12-10: saella-agent-bubble.html and
// saella-agent-nav-item.html). One drawing in a 60-unit box (centre 0,0, her shoulder at 11,22), two cuts:
//   bubble (52px): the floating "Ask the agent" button. Lashes, and a right arm that rises from the shoulder to wave.
//   nav (26px):    the sidebar's Agent item. No arm, no lashes, bigger eyes and thicker lines so she reads small.
// Every other place her face shows (agent header and messages, start page, Ctrl K, selection bar, setup) uses one of
// the two cuts at its own `size` (designer 2026-12-10): nav lines up to 32px, bubble lines (arm at rest) above.
// Layers as in the spec: the disc (peach, ink rim, her shoulders cut by it), then the arm, then the head, whose tuft
// breaks out of the disc's top. She keeps the brand colours in dark mode too (--saella-* in tokens.css).
// Motion lives in globals.css, keyed on the host: .saella-bubble[data-phase] (hello, wave), hover and focus;
// .saella-nav-item:hover. A CSS transform replaces a transform attribute, so the moving groups (head, tuft, arm, hand,
// eyes) sit inside the placing ones and turn around their own origin.

const INK = "var(--saella-ink)";
const FACE = "var(--saella-face)";
const LASH = "M-2 -0.9 Q-2.9 -1.5 -3.2 -3 M-2 -0.9 Q-3.4 -0.7 -4.1 -1.7";
const TUFT = "M-7 -55 C-13 -66 -7 -74 0 -69 C2 -76 13 -75 10.5 -65 C9.5 -61.5 8 -58 6 -55 Z";
const SHOULDERS = "M-13 0 C-13.5 -13 -9 -21 0 -21 C9 -21 13.5 -13 13 0 Z";

/** Sizes and line widths straight from the spec files. */
const CUTS = {
  bubble: { size: 52, rim: 2, shoulders: 2.1, tuft: 1.9, ears: 1.79, head: 2.13, glasses: 1.79, lash: 1.06, eye: 2.1, smile: 1.68 },
  nav: { size: 26, rim: 1.5, shoulders: 2.9, tuft: 2.55, ears: 2.4, head: 2.85, glasses: 2.4, lash: 0, eye: 2.7, smile: 2.25 },
} as const;

// The Button and the sidebar size every descendant svg without a size- class to 16px: the art carries one.
const ART = "saella-face-art size-full";

function Eye({ x, r, lash }: { x: number; r: number; lash: number }) {
  return (
    <g transform={`translate(${x} -38)`}>
      <g className="saella-face-eye">
        {lash > 0 && (
          <path
            transform={x > 0 ? "scale(-1 1)" : undefined}
            d={LASH}
            fill="none"
            stroke={INK}
            strokeWidth={lash}
            strokeLinecap="round"
          />
        )}
        <circle r={r} fill={INK} />
      </g>
    </g>
  );
}

export function SaellaAvatar({
  variant = "bubble",
  className,
  size,
  state,
  children,
}: {
  /** bubble: thin lines, the waving arm (floating button, big faces). nav: thick lines, no arm (small faces). */
  variant?: keyof typeof CUTS;
  className?: string;
  /** Pixel size; defaults to the cut's own (52 / 26). Lines scale with it. */
  size?: number;
  /** thinking: her head tilts side to side while the agent works. */
  state?: "idle" | "thinking";
  /** Overlays on the face, e.g. the bubble's "something new" dot. */
  children?: React.ReactNode;
}) {
  const c = CUTS[variant];
  const px = size ?? c.size;
  const rim = (c.rim * px) / c.size;
  return (
    <span
      aria-hidden
      data-variant={variant}
      data-state={state === "thinking" ? "thinking" : undefined}
      className={cn("saella-face relative block shrink-0", className)}
      style={{ width: px, height: px }}
    >
      <span className="saella-face-disc" style={{ borderWidth: rim }}>
        <svg
          viewBox="-30 -30 60 60"
          focusable="false"
          className={ART}
          style={{ left: -rim, top: -rim, width: px, height: px }}
        >
          <g transform="translate(0 37)">
            <path d={SHOULDERS} fill={FACE} stroke={INK} strokeWidth={c.shoulders} strokeLinejoin="round" />
          </g>
        </svg>
      </span>
      {variant === "bubble" && (
        <svg viewBox="-30 -30 60 60" focusable="false" className={ART}>
          <g transform="translate(11 22)">
            <g className="saella-face-arm">
              <path
                className="saella-face-line"
                d="M0 0 C4.5 -0.5 9.5 -4.5 11.5 -10.5"
                fill="none"
                stroke={INK}
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeDasharray="16.6 40"
              />
              <g className="saella-face-hand">
                <circle r="3.9" fill={FACE} stroke={INK} strokeWidth="1.9" />
              </g>
            </g>
          </g>
        </svg>
      )}
      <svg viewBox="-30 -30 60 60" focusable="false" className={ART}>
        <g transform="translate(0 16)">
          <g className="saella-face-head">
            <g transform="translate(0 21)">
              <g transform="translate(0 -55)">
                <g className="saella-face-tuft">
                  <path
                    transform="translate(0 55)"
                    d={TUFT}
                    fill="var(--saella-tuft)"
                    stroke={INK}
                    strokeWidth={c.tuft}
                    strokeLinejoin="round"
                  />
                </g>
              </g>
              <circle cx="-20" cy="-39" r="4.2" fill={FACE} stroke={INK} strokeWidth={c.ears} />
              <circle cx="20" cy="-39" r="4.2" fill={FACE} stroke={INK} strokeWidth={c.ears} />
              <ellipse cx="0" cy="-40" rx="20" ry="19.5" fill={FACE} stroke={INK} strokeWidth={c.head} />
              <circle cx="-8" cy="-38" r="6.5" fill={FACE} stroke={INK} strokeWidth={c.glasses} />
              <circle cx="8" cy="-38" r="6.5" fill={FACE} stroke={INK} strokeWidth={c.glasses} />
              <path d="M-1.5 -38.5 H1.5" fill="none" stroke={INK} strokeWidth={c.glasses} />
              <Eye x={-8} r={c.eye} lash={c.lash} />
              <Eye x={8} r={c.eye} lash={c.lash} />
              <path d="M-3.2 -28.5 Q0 -25.5 3.2 -28.5" fill="none" stroke={INK} strokeWidth={c.smile} strokeLinecap="round" />
            </g>
          </g>
        </g>
      </svg>
      {children}
    </span>
  );
}
