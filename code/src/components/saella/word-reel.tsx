import { cn } from "@/lib/utils";

/**
 * A word that rolls like a slot reel through `words` and stops on `final` (designer 2026-12-01, after 21st.dev's
 * "username reel"): the column ticks up one word at a time, each step a little slower than the one before, so every
 * word can be read and the last ones settle; a soft fade at the top and bottom while it rolls. Pure CSS (keyframes
 * written per reel, `.word-reel` in globals.css), so it starts with the page, not after hydration. The reel is as wide
 * as `final`; pick words of about its length (they centre on it and may spill a little into the spaces while rolling).
 * Screen readers get `final` only. Reduced motion: `final`, still.
 */

/** Wait before the first tick, ms. */
const WAIT = 150;
/** One tick: the first is FIRST ms, the last LAST ms, easing up in between. */
const FIRST = 130;
const LAST = 400;

function ticks(n: number): number[] {
  return Array.from({ length: n }, (_, i) => Math.round(FIRST + (LAST - FIRST) * (n > 1 ? (i / (n - 1)) ** 2 : 1)));
}

/** When a reel of `count` words (before `final`) has landed, ms after it mounts: for a TactileHighlight's delay. */
export function wordReelEnd(count: number): number {
  return WAIT + ticks(count).reduce((a, b) => a + b, 0);
}

export function WordReel({ words, final, className }: { words: string[]; final: string; className?: string }) {
  const reel = [...words, final];
  const steps = ticks(words.length);
  const total = steps.reduce((a, b) => a + b, 0);
  // Room each side while rolling: half of what the longest word has over `final` (about 0.55em a letter), plus a gap.
  const longest = Math.max(...words.map((w) => w.length));
  const pad = Math.round((Math.max(0, longest - final.length) * 0.28 + 0.15) * 100) / 100;
  // Keyframes for this reel: one stop per word, each step eased in and out (a tick, not a glide).
  const name = `word-reel-${words.length}-${final.replace(/[^a-z0-9]/gi, "")}`;
  const frames = steps
    .map((_, i) => {
      const at = steps.slice(0, i + 1).reduce((a, b) => a + b, 0);
      return `${((at / total) * 100).toFixed(2)}% { translate: -50% calc(${-(i + 1)} * 1lh); animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1); }`;
    })
    .join(" ");
  return (
    <span
      className={cn("word-reel", className)}
      style={{ animationDelay: `${WAIT + total}ms, ${WAIT + total - 250}ms`, "--reel-pad": `${pad}em` } as React.CSSProperties}
    >
      <style>{`@keyframes ${name} { 0% { translate: -50% 0; animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1); } ${frames} }`}</style>
      {/* Sizes the reel to the word it lands on. */}
      <span className="invisible">{final}</span>
      <span className="sr-only">{final}</span>
      <span
        aria-hidden
        className="word-reel-column"
        style={{ animation: `${name} ${total}ms linear ${WAIT}ms forwards`, "--reel-steps": reel.length - 1 } as React.CSSProperties}
      >
        {reel.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </span>
    </span>
  );
}
