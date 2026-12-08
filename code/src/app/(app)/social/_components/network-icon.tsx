import { useId } from "react";
import { cn } from "@/lib/utils";
import type { SocialNetwork } from "@/lib/mock/social";

// Network marks in their own brand colours (user decision 2026-11-11: the one exception to DESIGN.md's one-colour
// icon rule; only for the networks themselves, never as decoration). Every network is the same shape (user decision
// 2026-11-11): a circle in the brand colour (Instagram keeps its gradient) with a white glyph centred inside, glyphs
// drawn to one optical size. Simplified marks drawn here like the live app's components/social/NetworkIcon.tsx, so
// nothing loads from the network. In overlapping stacks the caller adds `rounded-full ring-2 ring-card` (or
// ring-background) to separate them. The black circles (Threads, TikTok, Douyin) get a hairline in the border colour
// on the dark theme so they don't sink into the page.
export const FILL: Record<SocialNetwork, string> = {
  facebook: "#1877F2",
  instagram: "",
  threads: "#111111",
  linkedin: "#0A66C2",
  tiktok: "#111111",
  youtube: "#FF0000",
  pinterest: "#E60023",
  douyin: "#111111",
};
const DARK_INK: SocialNetwork[] = ["threads", "tiktok", "douyin"];
const TIKTOK_NOTE =
  "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z";

export function NetworkIcon({ network, size = 20, className }: { network: SocialNetwork; size?: number; className?: string }) {
  const gid = `ig-${useId().replace(/:/g, "")}`;
  const text = (ch: string, fs = 64, y = 82, fill = "#fff") => (
    <text x="60" y={y} textAnchor="middle" fontSize={fs} fontWeight="800" fill={fill} fontFamily="var(--font-sans), sans-serif">
      {ch}
    </text>
  );
  let glyph: React.ReactNode;
  switch (network) {
    case "facebook":
      glyph = <path d="M65 96V66h10l2-12H65v-7c0-4 1-6 6-6h6V30c-2 0-5-1-10-1-10 0-16 6-16 16v9H41v12h10v30z" fill="#fff" />;
      break;
    case "instagram":
      glyph = (
        <>
          <rect x="34" y="34" width="52" height="52" rx="16" fill="none" stroke="#fff" strokeWidth="7" />
          <circle cx="60" cy="60" r="12" fill="none" stroke="#fff" strokeWidth="7" />
          <circle cx="75" cy="45" r="4" fill="#fff" />
        </>
      );
      break;
    case "threads":
      glyph = text("@", 62, 80);
      break;
    case "linkedin":
      glyph = text("in", 58, 80);
      break;
    // TikTok: the real note mark (simple-icons path, 24-unit box scaled into the circle), cyan and red echoes
    // offset behind white. Douyin officially wears the same note (both ByteDance), which made the two
    // indistinguishable side by side (designer 2026-12-03), so Douyin shows the first character of its name, 抖, with
    // a thin cyan/red echo (thicker echoes blur a CJK glyph at 20–32px).
    case "tiktok":
      glyph = (
        <g transform="translate(33 31) scale(2.25)">
          <path d={TIKTOK_NOTE} fill="#25F4EE" transform="translate(-0.7 -0.7)" />
          <path d={TIKTOK_NOTE} fill="#FE2C55" transform="translate(0.7 0.7)" />
          <path d={TIKTOK_NOTE} fill="#fff" />
        </g>
      );
      break;
    case "douyin":
      glyph = (
        <>
          <g transform="translate(-1.5 -1.5)">{text("抖", 58, 80, "#25F4EE")}</g>
          <g transform="translate(1.5 1.5)">{text("抖", 58, 80, "#FE2C55")}</g>
          {text("抖", 58, 80)}
        </>
      );
      break;
    case "youtube":
      glyph = <path d="M50 40l32 20-32 20z" fill="#fff" />;
      break;
    case "pinterest":
      glyph = text("P", 64, 83);
      break;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className={cn("shrink-0 rounded-full", className)} style={{ display: "block" }}>
      {network === "instagram" && (
        <defs>
          <linearGradient id={gid} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#F9CE34" />
            <stop offset=".45" stopColor="#EE2A7B" />
            <stop offset="1" stopColor="#6228D7" />
          </linearGradient>
        </defs>
      )}
      <circle
        cx="60"
        cy="60"
        r="60"
        fill={network === "instagram" ? `url(#${gid})` : FILL[network]}
      />
      {DARK_INK.includes(network) && <circle cx="60" cy="60" r="56" fill="none" strokeWidth="8" className="stroke-transparent dark:stroke-input" />}
      {glyph}
    </svg>
  );
}
