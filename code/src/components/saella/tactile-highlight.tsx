import { cn } from "@/lib/utils";

/**
 * Words with a solid block drawn behind them (designer 2026-12-01, after 21st.dev's "tactile highlight"): the orange
 * block sweeps in from the left, slightly tilted, and the words turn to the block's text colour exactly where it has
 * passed (a clipped copy on top, instead of the reference's mix-blend-difference, so the colours stay the theme's
 * primary / primary-foreground pair). Hover: the block tilts a little more and lifts, as if pressed with a finger.
 * `delay` (ms) holds the sweep, e.g. until a WordReel inside has landed. Reduced motion: the block is simply there.
 * `.tactile-hl` in globals.css.
 */
export function TactileHighlight({
  children,
  text,
  delay = 100,
  className,
}: {
  /** What shows under the block; may hold a moving part such as a WordReel. */
  children: React.ReactNode;
  /** The words as they read once settled, for the copy the block reveals. Defaults to `children` when it's a string. */
  text?: string;
  delay?: number;
  className?: string;
}) {
  return (
    <span className={cn("tactile-hl", className)} style={{ "--tactile-delay": `${delay}ms` } as React.CSSProperties}>
      <span aria-hidden className="tactile-hl-block" />
      <span className="tactile-hl-base">{children}</span>
      <span aria-hidden className="tactile-hl-ink">
        {text ?? children}
      </span>
    </span>
  );
}
