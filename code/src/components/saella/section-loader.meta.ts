import type { ComponentMeta } from "@/components/meta";

export const sectionLoaderMeta: ComponentMeta = {
  name: "SectionLoader / useSectionLoad",
  category: "organism",
  description:
    "One data section of a page (KPI strip, chart body, table) loading on its own, with feedback by wait time (PATTERNS.md §9.17; designer 2026-12-18): the section's real frame with only the numbers missing (labels, gridlines, dates, column headers; '—' for values, the placeholders pulse), a small grey note in the top-right corner after 1s ('Loading · ~4s', 'Loading · 1,500 of 4,675' when `total` is set, 'Taking longer than usual' past `estimateMs`), an Alert with Retry after 15s or on error, and on a revisit in the same session the earlier copy at once with UpdatedIndicator. No spinner, no bar, no percent.",
  variants: {
    "note=corner": "Default: the note sits over the frame's top-right corner; noteClassName lines it up with the frame's padding (KPI strip default, card title `top-5`, chart body `top-0 right-0 bg-card pl-2`).",
    "note=placed":
      "The corner holds controls or a sticky header: the page places <SectionLoadNote /> itself, inside the frame (a board header, before its controls) or outside the region with load + label (the card header above a table).",
    "stalledAt=center": "Default: the 15s Alert centred over the frame (KPI strip, chart, one table).",
    "stalledAt=top": "A tall group of boards: the 15s Alert near the top so it is seen without scrolling.",
    "fail=error": "Demo: the first try fails after the wait; the Alert replaces the section. Retry succeeds.",
    "fail=stall": "Demo: the first try never answers; the 15s Alert sits over the frame. Retry succeeds.",
    forceLoading: "Preview ?state=loading: stays on the frame; the note still shows after 1s.",
  },
  relationships: {
    usedIn: ["Overview (KPIs, Funnel, Send volume, boards)", "Leads › Self-upload (table)"],
    preferInstead: {
      "a whole route before it renders": "RouteProgress in the root layout; the page frame should render at once",
      "a long job the user started (import, send, verify)": "PATTERNS.md §9.14",
      "a short action result": "toast (PATTERNS.md §9.10)",
    },
  },
  tokens: ["--muted", "--card", "--border", "--muted-foreground", "--subtle-foreground", "--warning-soft", "--destructive-soft"],
  aiHints: [
    "Key each section by everything its data depends on (filters, view), so a filter change reloads only that section.",
    "Keep the frame real: card title, description and controls render outside SectionLoader; the body is the real frame with the numbers missing.",
    "Build the frame from the real component: KpiStripItem loading (pass the note with its numbers as '—', e.g. '—/— sent'), FunnelFrame, SendTrendFrame (same gridlines, date ticks and axis width, no y numbers), BoardSkeleton for tables (real headers, colgroup widths, row height).",
    "Only the placeholders pulse (animate-pulse + motion-reduce:animate-none): '—' values, funnel tracks, the flat chart line, table bars. Labels, gridlines and dates stay still.",
    "The note's words are fixed (LoadingStatus); pass label (read to screen readers), estimateMs from past loads, and total when rows arrive page by page. No step text, no 'Please wait'.",
    "Several sections on a page: show one UpdatedIndicator for them with combineLoads().",
    "Slow mode for demos: slowDelay(slowModeOf(params.get('slow')), 'quick' | 'chart' | 'table') from lib/mock/delay.ts.",
  ],
  invalid: [
    "A generic spinner, a grey block or a full-page skeleton in place of a section whose frame can render.",
    "A frame with a different number of cells, columns, gridlines or a different height than the loaded section.",
    "Waiting for every section before showing any.",
    "Blanking data already on screen while it refreshes.",
    "A note before 1s, a spinner, progress bar or percent in the note, an orange or boxed status, or pulsing under prefers-reduced-motion.",
  ],
};
