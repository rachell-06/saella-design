# DESIGN.md: Saella Platform

UI rules and patterns for the Saella app: **how to do it**. Why, and for whom: `PRODUCT.md`. Color, size and shadow values: `tokens.css` (this file records roles only, it does not copy values). The full map of docs: `CLAUDE.md`.

**Scope relative to Studio Admin** (CLAUDE.md step 4): screens built from Studio Admin keep its layout and the way it presents elements; the presentation patterns in this file and in `PATTERNS.md` apply to the parts Studio Admin does not cover. Color, font, corner radius and metric logic (§2 "Metrics", "Tables") always follow this file.

Section numbers in this file are cited by code and docs (`DESIGN.md §2`, `PATTERNS.md §9.7`…): **number new sections onward, never renumber**.

**Quick reference: what you are doing → which section to read.** "PATTERNS 9.x" is a section in `PATTERNS.md`.

| Doing | Read |
|---|---|
| Any screen | §2, then §10 before reporting done |
| Tables, lists, filters | §2 "Tables", PATTERNS 9.1 |
| Metrics, rates, charts | §2 "Metrics", PATTERNS 9.7 |
| Opening details, creating new: page, sheet or dialog | PATTERNS 9.9 |
| Save, delete, report success or error | PATTERNS 9.10 |
| Forms, input fields | PATTERNS 9.11 (single step), 9.2 (multi-step) |
| Buttons the user may not press, plan limits | PATTERNS 9.12 |
| Actions that cost credits (unlock, export), out of credits | PATTERNS 9.18 |
| Dates and times, numbers, long text, language | PATTERNS 9.8, 9.13 |
| Import, domain verification, batch sending, export | PATTERNS 9.14 |
| Slow-loading pages or data blocks | PATTERNS 9.17 |
| Empty screens | PATTERNS 9.5 |
| Writing text on screen: titles, descriptions, labels, cell content | PATTERNS 9.15 |
| Sample emails: templates, agent drafts, previews (one company story, writing rules) | PATTERNS 9.27 |
| Agent | PATTERNS 9.4, 9.19–9.21, 9.23 (one shape for every task type) |
| Settings pages: sections and rows | PATTERNS 9.22 |
| First run after onboarding: Getting started chat (no product tour) | PATTERNS 9.25 |
| Social: Posts, New post, Inbox, Accounts | PATTERNS 9.24 |
| Social Insights: KPIs, compare to a past range, numbers per network | PATTERNS 9.26 |
| Density, page header, pagination, forms, charts: details not recorded elsewhere | PATTERNS 9.16 (following Studio Admin) |

## 1. Spirit

Saella Platform is the "tool" version of saella.ai: **bright, clean, systematic, friendly without showing off**. Product principles (review before running, honest metrics, hide the technical but never the truth, one main job per screen, dense yet easy to scan) are in `PRODUCT.md` §6. This section adds only two visual principles:

| Principle | Meaning | Why |
|---|---|---|
| **One accent** | One orange family, one solid orange button per page | The eye sees the main job at once; orange keeps its value when it is rare |
| **Layer with lines, not shadows** | Hairlines separate areas; shadows only for things floating above the page | Data-dense screens need calm; shadows are reserved to signal a "temporary layer" |

Inherited from the LP: ink-blue text (not pure black), one orange family, Geist, medium corner radius, hairlines instead of shadows, orange focus ring. Different from the LP: smaller and denser text, less motion, no marketing decoration.

**Scope.** Next.js + Tailwind 4 + shadcn/ui (`radix-nova`). Light and dark (the `.dark` block in `tokens.css`), light by default. Desktop; mobile postponed.

## 2. Settled rules

Decisions that have been approved. Do not change them unless the change is recorded here.

**Layout**
- No shadows on in-page backgrounds, cards, frames or tables; separate layers with hairlines. Shadows only for floating elements: popover, menu, toast, dialog, sheet, floating button.
- Each page has **one** solid orange button; every other button is `outline` or `ghost`. Dialogs, sheets and the agent panel are separate surfaces and may have their own orange primary button (designer 2026-11-18). Second exception: the "Write with Saella" button in the editor toolbar stays solid orange as in the live app, with an animated ✨ icon (designer 2026-11-18); other AI buttons still use the `ai` variant.
- **Context links stay ink.** Links in a facts strip under a page title (Template, Sent to, Recipients on a batch report) and small "All … →" links on a card are ink, never underlined (designer 2026-12-08: no underlined UI anywhere): medium weight with a light background on hover, or a ghost button with an icon (→, ↗, ›); not orange: they are context for the numbers the page is read for. A bar that measures a metric takes that metric's chart colour (Top links = Clicks gold), not the brand (designer 2026-12-07).
- Content max width 1536px, centered. The header bar and the line below it span the full width (only the inner content is constrained).
- The top of every page is a `PageHeader`; new screens go in `code/src/app/(app)/<screen>/`.
- Parent–child data (campaign → template) uses master–detail (`PATTERNS.md` 9.6).
- Action bars stuck to the bottom of the screen (Save in Settings › Company, the Review footer in New batch) carry `data-sticky-actions`: the attribute stays as a marker. The floating "Ask the agent" button sits at bottom 108px (designer 2026-12-10) and **steps aside** (designer 2026-12-15): when a page control (button, link, field, switch, tab…) sits under it, it slides to the nearest free height (up or down, at most 240px), and back when the control is gone; checked once the page settles (scroll, resize, page change), not while scrolling. Nowhere free: it may cover only a row control of a list that scrolls on its own (the user scrolls the row clear), never a pager or footer button. Code: `components/layout/floating-launcher.tsx`. In Settings (designer 2026-12-16) it tucks into the right edge, 26px showing, and slides out on hover or Tab; a press on the edge opens the agent. Dragged to the left side, it stays as it is.

**Tables**
- **No table spreads its whole list across the page** (user decision 2026-11-14, applies to every table): the table sits in a height-limited area, rows scroll inside, the header row sticks at the top. Default in `components/ui/table.tsx` (max height `max(20rem, 100svh − 14rem)`); a table filling a whole flex column (Leads, New batch) gets the rest of the screen as its area, with pagination/count in the frame footer. Do not hand-write tables outside `Table`/`DataTable`. Recorded exception (designer 2026-11-18, regrouped 2026-12-04): the post list in **Posts** (`social/_components/posts-screen.tsx`) keeps a hand-built list in the style of Studio Admin's kanban "List" view (a header row per day, posts as rows below, `PATTERNS.md` 9.24), not switched to `Table`.
- **Inner scroll area height by area type** (designer 2026-11-19): keep the browser's native scrollbar (no ScrollArea, no scrollbar restyling); whole-page scrolling stays as is. Take the constants in `code/src/lib/scroll.ts`; do not write custom `max-h-*`/`overflow-*` for a new scroll area:

  | Area type | Height | Constant |
  |---|---|---|
  | Table on a page | max `max(20rem, 100svh − 14rem)` (default of `Table`) | `SCROLL_TABLE` |
  | Table filling a whole flex column (Leads, `TableFrame`) | rest of the screen, sticky header, only rows scroll | `SCROLL_TABLE_FILL` (set on the parent of `Table`) |
  | Table in a card on a detail page (Send history, All recipients, batch report tabs) | `min(60vh, 40rem)` | `SCROLL_CARD_TABLE` (parent), `SCROLL_CARD_TABLE_BOX` (self-scrolling frame) |
  | List or table in a dialog | `clamp(18rem, 40vh, 26rem)` | `SCROLL_DIALOG_LIST`, `SCROLL_DIALOG_TABLE` |
  | List in a popover, dropdown, combobox, multi-select, tree-select | max 320px (`max-h-80`) | `SCROLL_POPOVER_LIST` |
  | Sheet body | header, footer fixed; only the body scrolls | `SCROLL_SHEET_BODY` |
  | Two-pane screen (Social › Inbox: list \| conversation) | viewport below the page header, min 28rem, ends above the floating "Ask the agent" button; each pane scrolls on its own | `SCROLL_TWO_PANE` (frame), `SCROLL_PANE` (each pane) |
  | Hour grid (Social › Posts › Schedule › Week) | `max(24rem, 100svh − 22rem)`, sticky day header, only the hours scroll | `SCROLL_TIME_GRID` |
  | Sticky side panel (Social › New post › Write: Saella's panel) | `100svh − 14rem` on wide screens: from its sticky top to above the "Ask the agent" button (lifted over the step footer), scrolls inside | `SCROLL_STICKY_SIDE` |

  A scroll area inside a page or dialog that is itself scrolling gets `overscroll-contain` (already included in the constant). Does not apply to: the app frame, sidebar, agent message pane, email preview frame and editor canvas.
- At most 2 lines of text per row. One display style per column: do not mix badges with text.
- **Hand cursor on everything that can be pressed** (designer 2026-12-17): buttons, links, tabs, menu and list items, checkboxes, switches and their labels, cards and rows that open something. Text fields keep the text cursor, drag handles the grab, disabled controls and plain text the arrow. It comes from `globals.css` and the menu components: no `cursor-pointer` on a `Button`; a pressable card or row that is not a button adds it itself. The cursor is only a hint: the control still needs its own hover state.
- Row hover: `muted/50` background as in Studio Admin (changed 2026-11-10, previously no background change). The row-select checkbox is always visible (as in Studio Admin, changed 2026-11-10); the row action button ⋯ appears on hover or when tabbed to; compact tables may let actions float over the last column.
- Only one row of underlined tabs per page. Secondary filters with counts below it (e.g. Total / New / Already saved in Find companies) use `ToggleGroup` chips.
- Show a status label only when it differs from the normal state; exception: the template table, the company table (Find companies), the Recipients table of the batch report and the Follow-up table of the Automation card (designer 2026-11-18) always have a Status column, every row has a badge, even when Active.
- A table cell with no number stays empty (no "0%", no "–"). A KPI tile with no number yet shows "–". Neither ever shows "0" in place of "unknown" (PRD Master v1.6.8). Paginate only when longer than one page.
- **Exception: a number the network never gives** (Social, designer 2026-12-08): the cell shows grey "Not provided" (tooltip ≤10 words, e.g. "Facebook doesn't share this number"), because it will never fill in; "nothing to count yet" still stays an empty cell. Never 0 for either (PRD-12: nulls mean not provided).

**Metrics**
- Email rates (Delivery, Open, Click, Reply, Unsub, Bounce) are numbers, plain text, no bar, no tier scale. Bars are only for "part of a total", e.g. clicks per link (`PATTERNS.md` 9.7).
- Only two rates have thresholds, taken from the live app (`HEALTH_THRESHOLDS`, Repo `src/lib/email/health.ts`, per AWS SES limits), declared in one place in `RATE_BANDS` (`components/saella/rate-meter.tsx`):

| Rate | Warning | Danger |
|---|---|---|
| Bounce | ≥ 5% | ≥ 10% (auto-pause sending level) |
| Delivery | < 90% | |

  Warning: `warning-soft-foreground` text; danger: `destructive-soft-foreground` text; both with an icon and a tooltip stating the threshold. Open, Click, Reply, Unsub **have no threshold, so they are never colored**.
- Under 20 sends: grey number, no marking, tooltip "too few to judge".
- Wherever a `Progress` bar remains, its length always equals the exact number. Loading shows no bar and no % (`PATTERNS.md` 9.17, designer 2026-12-18).
- All times show in the workspace time zone, default GMT+7; times tied to an action always state the time zone (`PATTERNS.md` 9.8).

**Content**
- Show only text the user **uses to do something**; business logic is expressed through how the UI behaves, not written out as explanatory text. Details: `PATTERNS.md` 9.15.
- Secondary information goes in ⓘ or a tooltip. Tooltip: at most 10 words, only what the user needs, never repeating visible text (`PATTERNS.md` 9.13; lint `saella/short-hint`). No methodology footnote paragraph at the end of a page.
- Call it **agent**, never "assistant". Voice: `PRODUCT.md` §4.
- The full-body chibi character appears **only** on the sign-in / sign-up screens (standing beside the form in the left column, pointing at the form, animated) and the onboarding welcome screen (waving above the title) (user decision 2026-11-12). Component: `(auth)/_components/saella-character.tsx`. One exception: the `/agent` start page, where she flies in on her envelope and hovers over the question (`SaellaHover`, `components/saella/saella-character.tsx`; designer 2026-12-04, kept 2026-12-15). Brand panel on auth screens: dark `deep` background (dark mode `deep-2`) + `WarpBackground` (faint white grid, `brand` beams, each beam with a light-colored envelope at its head, the beam being its trailing streak: prop `beamHead`; reduced motion: grid only), with a welcome card in the middle of the panel (translucent Card). The agent uses her avatar (`SaellaAvatar`). Empty screens use icons.
- Sample data: fictional people and company names, no real customers (FTK, Vinex, VMA, Exquee, Aegis); numbers are illustrative only, not marketing claims; enough to show every state that needs review.

**Controls**
- Components come from `components/ui/` or `components/saella/`; if missing, `npx shadcn@latest add`, do not draw your own.
- No native controls: no `<input type="date|time">` (use `DatePicker`, `DateRangePicker`, `TimePicker`), no raw `<select>`.
- No raw `<button>`, `<input>` outside `components/ui/`: buttons use `Button` (clickable text inside a sentence or table: `variant="link"` + `h-auto border-0 p-0`), clickable rows use `Item` or `ListRow`. Wrapping a raw tag in a shadcn component via `asChild` is fine. Two exceptions: a hidden `<input type="file">` opened by a `Button`; the selectable content blocks in the email editor (`email-body.tsx`). `npm run lint` blocks these automatically: rules `saella/no-raw-control` (raw tags) and `saella/no-native-title` (`title=` outside truncated text) in `code/eslint.config.mjs`. Any other exception needs `eslint-disable-next-line` with a reason.

**Don't**

| Don't | Use instead |
|---|---|
| Color codes, `text-[..px]`, `rounded-[..]`, `shadow-[..]`, Tailwind default colors (`gray-*`, `red-*`) | Tokens. If missing, add to `tokens.css` |
| A second accent color, gradients, glow, pure black, multi-color icons, emoji as icons | One orange family, ink, single-color Lucide icons |
| `primary` as text on `primary-soft`; `warning` or `chart-5` as text | `primary-soft-foreground`, `warning-soft-foreground`, label/legend |
| Conveying meaning by color alone | Color + text or icon |
| Infinitely looping animation on controls; animation that does not turn off under reduced motion | §7 |
| `shadcn apply` / `init --preset` (overwrites Saella tokens) | Edit `tokens.css` |

The only exception for color codes and multi-color icons: provider logos on sign-in buttons (Google, Microsoft) and social network logos (§7 "Icons") keep their official colors, in both light and dark (designer 2026-11-18).

## 3. Tokens

Named by **role**, not by color: changing a value does not mean changing code.

| Token | Role |
|---|---|
| `background`, `card`, `popover` | Page, card, floating-layer background |
| `foreground` | Primary text |
| `muted-foreground` | Secondary text, descriptions, labels |
| `subtle-foreground` | Placeholder, timestamp, caption: the faintest level that still passes AA |
| `muted` / `secondary` / `accent` | Secondary background, table header, menu and ghost button hover |
| `primary` / `primary-foreground` / `primary-hover` | Primary button, link, active control |
| `brand` | Accent icons, big numbers, accent lines. Not a background for buttons with small text |
| `primary-soft` / `primary-soft-foreground` | Light accent background, selected item, orange badge |
| `primary-subtle` | Selected table row, filter value chip |
| `border` / `input` / `ring` | Hairline / input border / focus |
| `destructive`, `success`, `warning`, `info` (+ `-foreground`, `-soft`, `-soft-foreground`) | Status semantics (§4.1) |
| `status-{draft,scheduled,sending,sent,paused,failed}` | Batch status badges (§4.2) |
| `chart-1..6` | Charts (§4.3) |
| `sidebar*`, `sidebar-hover` | Sidebar |
| `heat-good` · `heat-best` | Heatmap Best time (New post, designer 2026-12-17): Good teal nhạt, Best = `chart-2` teal; Quiet = `muted`. Không dùng cam: ô Best cam trông như nút chính. Ô không chữ, luôn kèm chú thích |
| `cream`, `peach`, `deep` | Light accent background (currently unused; formerly the sign-in page panel) / text highlight / dialog overlay |
| `rounded-lg`, `rounded-md`, `rounded-sm`, `rounded-card`, `rounded-full` | Corner radius (§6) |
| `shadow-card` / `shadow-float` | Elevation (§6) |
| `text-dense`, `tracking-title`, `tracking-display` | Dense table 13px / titles 18–24px / numbers ≥ 30px |
| `ease-standard`, `ease-emphasized`, `--motion-fast/base/slow` | Motion (§7) |
| `--email-*` (`.email-canvas`) | Email preview frame, light only (`PATTERNS.md` 9.3) |

**New non-color tokens** (radius, shadow, font size, letter spacing, easing, font family) must also be declared in `src/lib/utils.ts`, so `cn` knows which classes they conflict with. Without this step, `cn` keeps both conflicting classes or removes the wrong one (this once made every table column header lose its `text-dense` size). `tsconfig.json` points shadcn components' `import { cn } from "cn"` to this file.

## 4. Color

### 4.1 Principles
- **One accent family.** White background, fog secondary frames, ink-blue text, one orange family.
- **Two shades of orange, two jobs.** `brand` (the LP orange) for accent icons, big numbers, focus. The primary button uses the darker `primary` because white text on `brand` does not pass AA. Primary button hover gets darker in light, lighter in dark: always "away from the background".
- **The faintest text level still passes AA.** `subtle-foreground` replaces the LP's ink-3 (3.77:1, fails AA). `input` is a light border, a little darker than the hairline, as Studio Admin (designer 2026-12-01: the 3:1 borders read too heavy). Controls stay findable by their fill, placeholder, icon and the orange focus (fields: 1px orange border; other controls: 2px ring). Exception: hint text in an empty field uses `--placeholder` (very light neutral, 2.2:1, designer 2026-12-10): it is not content, and typed text stays `foreground`.
- **Semantic families** (applied the same way to `destructive`, `success`, `warning`, `info`, `primary`):

| Token | Used for |
|---|---|
| `X` | Solid background, icon, border |
| `X-foreground` | Text on solid background |
| `X-soft` | Light background |
| `X-soft-foreground` | Text and icons on light background **and on white** |

  Warning text is always `warning-soft-foreground`, never `warning`.

### 4.2 Status

| Batch | Token | Color family |
|---|---|---|
| Draft | `status-draft` | neutral |
| Scheduled | `status-scheduled` | info-soft |
| Sending | `status-sending` | primary-soft |
| Sent | `status-sent` | success-soft |
| Paused | `status-paused` | warning-soft (includes auto-pause due to bounce/complaint, label "Auto-paused") |
| Failed | `status-failed` | destructive-soft |

Campaign (Not started / Active / Ended / Archived) and template (Active / Inactive) use the `-soft` family via `StatusBadge`. Badges always have a dot + text; the dot is **static**, even for Sending (orange is enough to say "running", no looping animation on controls).

### 4.3 Charts

| Token | Color | Note |
|---|---|---|
| `chart-1` | orange | |
| `chart-2` | teal | Closest pair to orange under color blindness |
| `chart-3` | blue | |
| `chart-4` | plum | |
| `chart-5` | gold | 2.16:1 on white: always with a label or legend |
| `chart-6` | rose | Bounce |

Each metric keeps one color in both light and dark, on every chart: metric → color table declared in one place, `src/lib/metric-colors.ts` (Sent orange, Delivered blue, Opens teal, Clicks gold, Replies plum, Bounce rose; 2026-11-18). Charts do not pick metric colors themselves. Checked for color-blind distinguishability (OKLab, deutan/protan simulation).

### 4.4 Dark mode
- Background, text, borders take shadcn's "neutral" dark palette; lightness increases: page < card, popover, sidebar < muted.
- Keep Saella's identity: orange primary button (lighter orange, dark text), orange focus, light input borders (Studio Admin), chart colors, hand-picked `-soft` backgrounds. `status-*` points to the color families, so it switches automatically.
- Every text/background pair passes AA on **both** the page background and cards.

### 4.5 Contrast of key pairs

Each token's contrast figure is recorded in `tokens.css`, next to its value. This section only records pairs that are **forbidden or conditional**:

| Pair | Rule |
|---|---|
| `subtle-foreground` on `primary-soft` | Don't use: fails AA |
| `primary` as text on `primary-soft` | Don't use; use `primary-soft-foreground` instead |
| `warning`, `chart-5` as standalone text or icon | Don't use: under 3:1 on white |
| `border` as a control's only boundary | Don't use: for dividing areas only; control borders use `input` (light, a step darker than `border`) |
| Soft text on soft background (every family), text on solid background | Passes AA in both light and dark, use freely |

## 5. Type

Font **Geist** (`next/font`). The UI has three languages: **English, Tiếng Việt, 简体中文** (PRD Language BR-RULE-LNG-03; live app `lib/i18n/messages.ts`); Thai and Indonesian are not UI languages. Chinese uses a CJK fallback (PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans SC). Vietnamese diacritics must render in Geist itself, not fall back to another font (not yet checked, see "Not settled" in `decisions.md`). Body enables `font-feature-settings: "ss01"` as in the LP. Numbers in tables and KPIs: `tabular-nums`.

| Class | Size / line | Weight | Used for |
|---|---|---|---|
| `text-xs` | 12 / 16 | 500–600 | Only badges, kbd, chart axes, group labels and short non-clickable metadata (12px rule below the table) |
| `text-dense` | 13 / 18 | 400 | Dense table cells |
| `text-sm` | 14 / 20 | 400; buttons, labels 500 | **Default body**, inputs, buttons, menus |
| `text-base` | 16 / 24 | 400 | Long reading text (agent chat, descriptions) |
| `text-lg`, `text-xl` | 18, 20 | 600, `tracking-title` | Block titles, dialogs, large cards |
| `text-2xl` | 24 / 32 | 500, `tracking-tight` | **Page title** (`PageHeader`; user decision 2026-11-13: 30px at weight 400 looked like a landing page; keep Geist, no switch to Inter since the two fonts look nearly the same at the same size), large block titles |
| `text-3xl` | 30 / 36 | 500, `tracking-title` | Sign-in / onboarding screen titles |
| `text-3xl`+ | ≥ 30 | 400, `tracking-display` | KPI numbers, onboarding |

- Build hierarchy with size and color first, weight second; limit 700.
- No all-caps sentences. Group labels: 12px, 600, `muted-foreground`.
- **12px rule** (designer 2026-11-18): 12px only for badges, kbd, chart axes, group labels and **short non-clickable metadata** (times, counters, "3 credits used", "+600 on Dec 12"), at most ~8 words, color `muted-foreground` (≥ 4.5:1), never `subtle-foreground`. Never 12px for clickable text (links, buttons), titles, explanatory sentences or errors, or information used to decide (prices, credits to top up): those are at least 14px. **Exception: tooltips** (`Hint`, `LockedTip`) keep 12px as in shadcn: high-contrast dark background, short sentences (designer 2026-11-18).

## 6. Spacing, radius, borders

**Spacing.** 4px scale.

| Position | Value |
|---|---|
| Inside controls | 8 / 12px |
| Between form fields | 16px |
| Between blocks on a page | 16px; from `md` 24px (`gap-4 md:gap-6`, following Studio Admin) |
| Content padding | 16px; from `md` 24px on the sides and bottom, 16px on top under the topbar (`p-4 md:p-6 md:pt-4`, designer 2026-12-01) |
| Page header → what follows; page tabs → their content | 16px from `md` (designer 2026-12-01): `PageHeader` and `LeadsTabs` take `md:-mb-2` off the 24px block gap; a sticky toolbar's own padding counts in the 16px (Overview, Campaigns) |

**Sizes.**

| Element | Height |
|---|---|
| Buttons, inputs (default `h-8`) | 32px; small 28px; large 36px |
| Table row | ~48px (cell `px-4 py-3.5`); column header row 40px. Following Studio Admin |
| Minimum hit area | 24×24px |

`sm` / `xs` buttons have text < 14px: only for icon buttons or inside tables.

**Radius.**

| Token | Value | Used for |
|---|---|---|
| `rounded-lg` (`--radius`) | 8px | Buttons, inputs, popovers, dropdowns |
| `rounded-md` | 6.4px | Menu items, filter chips, small icon buttons |
| `rounded-sm` | 4.8px | Checkbox, kbd |
| `rounded-card` | 12px | Card (`card.tsx`), dialog, Saella blocks |
| `rounded-full` | pill | Badge, tag, avatar, status dot |

**Nested frames: outer radius larger than inner.** A bordered block standing directly on the page (table frame, info block, panel) uses `rounded-card` like Card. A bordered block **inside** another frame (dialog, card, wizard step, detail panel, agent message) uses `rounded-lg`. Two table frames may differ: radius follows position, not content.

**Borders and elevation.**

| Layer | How it is separated |
|---|---|
| Card, table, panel, sidebar | 1px `border` hairline, **no shadow** |
| Input, checkbox, select | `input` border. Text fields (Input, Textarea, InputGroup, Select trigger, date / multi / tree pickers, TagInput, OTP) on focus: the border turns 1px orange (`border-ring`), no ring, halo or shadow (designer 2026-12-02). Error: 1px `destructive` border, no halo, + error sentence below the field. Checkbox, radio, switch keep the 2px orange ring |
| Popover, menu, toast | `shadow-card` |
| Dialog, sheet, command palette | `shadow-float`; `deep` overlay at 40% |

No glow, no colored shadows. One exception: the agent's start page (`/agent`, before a task) has one soft brand wash behind the question and composer, after Gemini (designer 2026-11-30); nowhere else.

## 7. Motion and icons

**Motion** only explains state changes, never decorates.

| Action | Duration | Easing |
|---|---|---|
| Hover, color change | 150–200ms | `ease-standard` |
| Opening popover, dialog, sheet | 200–300ms | `ease-emphasized` |
| Page entrance (each page, once; app-shell `data-enter`) | blocks fade + rise 6px, 320ms, 40ms apart; table rows 260ms, 30ms apart; `data-enter-list` items (cards, KPI tiles, settings rows) 260ms, 50ms apart; from the 10th item on together (designer 2026-12-01, after Carbon / Flutter / Aura: 30–100ms) | `ease-emphasized` / `ease-standard` |
| Loading | skeleton or spinner | |

- Not carried over from the LP: shine sweep on buttons, text scrolling on hover, reveal on scroll, parallax.
- Every animation turns off under `prefers-reduced-motion`. No infinitely looping animation on controls. Hai ngoại lệ: (1) bong bóng "Ask the agent" (designer 2026-12-10, spec `saella-agent-bubble.html`): Saella vẫy tay một lần mỗi 3s khi không ai chạm vào (`WAVE_EVERY`, `layout/agent-panel.tsx`), lần đầu vào app chào một lần (hiện nhãn, vẫy hai lần, nhún); vẫn tắt khi reduced motion. (2) vệt sáng `.btn-shine` trên mục Agent ở sidebar chạy lặp mỗi 3.6s như LP (designer 2026-12-10: "hiệu ứng liên tục"); rê / focus thì quét ngay một lần; tắt khi reduced motion.

**Icons.** Lucide, stroke 1.75–2; 16px in controls, 20px in nav. Color follows the accompanying text; accent icons use `brand`. Meaningful icons must reach 3:1. **Exception: social network logos** (Facebook, Instagram, Threads, LinkedIn, TikTok, YouTube, Pinterest…) keep the network's own brand color and must be recognizable in both light and dark; used only to indicate that network, never as decoration. Every network logo is a **circle** of the same size: brand-color background, white glyph in the middle; when stacked, each logo has a 2px border in the background color to separate them. Defined in `code/src/components/saella/network-icon.tsx` (settled 2026-11-11; the old path under `social/_components/` re-exports it).

## 8. Components

Only records where Saella **differs** from shadcn/ui; everything else follows the shadcn docs.

| Folder | Contains | Rule |
|---|---|---|
| `src/components/ui/` | Original shadcn components | Theme only via tokens; classes may be edited to match the DS, do not change the API |
| `src/components/saella/` | Saella-specific DS components | Composed from `ui/`, tokens only |
| `src/components/layout/` | App frame | |
| `src/components/features/` | Feature components used by two or more screens (dialogs, sub-tables…) | |
| `src/app/(app)/<screen>/` | Product screens: `page.tsx` + `_components/` used only by that screen | Share `AppShell`, page header `PageHeader`. Do not import another screen's `_components/`: if used by two or more screens, move it up to `features/` or `saella/` |
| `src/lib/mock/` | Mock data and shared data types | Shared values (TODAY, NOW, current user, countries) declared only in `constants.ts` |
| `src/lib/format.ts`, `src/lib/time.ts` | Formatting functions, times in the workspace time zone | Do not rewrite them inside screens |

**Libraries beyond shadcn:** the letter editor (Letter) uses **TipTap 3.34.0** (`@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-text-style`, `@tiptap/extension-image`, `@tiptap/extensions`; exact version pinned, approved by designer 2026-11-14), used headless: the toolbar is composed from `ui/` components, letter text follows `EMAIL_PROSE` (`components/features/email-body.tsx`), no TipTap default CSS, no paid extensions. Any other library must be approved.

Components with a `<name>.meta.ts` file (template `components/meta.ts`): read it before use, since it records which variant to use when and forbidden combinations. Write a meta for new components or ones often misused.

Applies to every component in `ui/`, including newly added ones:
- Focus `ring-2 ring-ring` for buttons, links, tabs, checkboxes and other non-text controls (shadcn's `ring-3 ring-ring/50` does not reach 3:1). Text fields: `focus-visible:border-ring` only, no `ring-*` (a field built on `Button`, e.g. DatePicker, adds `focus-visible:ring-0`); `aria-invalid`: `border-destructive` only.
- Overlay and card borders `ring-border`; shadows per §6.
- Remove `dark:bg-input/30`… classes since the `.dark` tokens already handle it.

### 8.1 Differences from shadcn

| Component | Saella |
|---|---|
| Button | `default` = `primary`, hover `primary-hover`. `outline` border `input`. `destructive` background `destructive-soft`. `ai` = AI action (✨): solid `peach` background, text and icon `primary-soft-foreground`, no border (designer 2026-11-18: the light-border version was too faint); never solid orange, does not count as the page's single orange button. `link` is never underlined (designer 2026-12-09): hover dims it; text links in a sentence add ink + medium + a light hover background. Links inside Alert, Dialog, Empty, Field, Item, Marker text: ink + medium + hover background, no underline |
| Input, Textarea | `input` border; placeholder `placeholder` (very light neutral, designer 2026-12-10; also Select, Ctrl K, email editor) |
| Select | Popover `shadow-card`; selected item has a check mark |
| Popover | Hides while its trigger is scrolled out of view (`hideWhenDetached`, default in `ui/popover.tsx`), so it never floats loose over a scrolled modal or page (designer 2026-12-10). A picker in a scrolling step closes when the step scrolls (New post's collection list); scrolling inside the list doesn't |
| Checkbox, Radio, Switch | On = `primary`, off = `input` border (checkbox: `muted-foreground/50`, a step darker). Checkbox has an "indeterminate" state |
| Badge | 12px pill, weight 500 (user decision 2026-11-13; previously 600). Tones: neutral, `brand`, `success`, `warning`, `info`, `destructive` (`-soft` family) |
| Table | Following Studio Admin: column header row without background, 14px **600** text in the primary text color (designer 2026-12-07, was 500: the header must read apart from the rows; same in the agent's modal and inline tables); 16px cell padding; hover background `muted/50`; selected row `primary-subtle`, grey badges (tags) in a selected row switch to `card` background (white) so they don't sink; status badges stay unchanged (designer 2026-11-18). A header that sticks on scroll gets a `background` fill |
| Tabs | Default underline in `brand`, unselected tabs `muted-foreground`. View switching (Rates / Counts) uses `TabsList variant="default"` |
| Toggle, ToggleGroup | Selected item background `primary-soft`. Multi-select chips (chart series, event filters) |
| Dialog, AlertDialog | 12px radius, `shadow-float`, `deep` overlay at 40%. `DialogContent` has `grid-cols-[minmax(0,1fr)]` so wide content scrolls inside |
| Sheet | `shadow-float`. Contact and company details |
| Alert | Adds `info`, `success`, `warning` tones. Alert for notices that need to stay; toast for short confirmations |
| Toast (`sonner`) | Icon by semantic family; warning uses `warning-soft-foreground`; shown at top center (`top-center`, designer 2026-11-19), just under the top bar (`offset` 56px) so it never covers the search (2026-12-15) |
| Card | `rounded-card` (12px) |
| Message, Bubble, MessageScroller, Trace, Attachment, Marker | shadcn's chat set for the Agent; AI Elements not installed (Vercel, soon merging into shadcn). Attachment uses `rounded-card`, loading state uses shadcn's `shimmer` (turns off under reduced motion). Marker for milestones in the conversation |

### 8.2 Saella components (`components/saella/`)

| Component | Role |
|---|---|
| `StatusBadge` | Campaign / template / batch status: static dot + text (§4.2) |
| `KpiStrip` | The current KPI pattern (Overview, Campaigns, batch report, Billing); screens rebuilt from Studio Admin use the template page's KPI style: one continuous strip divided by hairlines, no decorative icons. Tiles with `href` are clickable; `detail` goes in a tooltip; `warning` / `danger` tone when over threshold |
| `RateCell`, `RateValue`, `rateKpi` | The only way to show email rates (`rate-meter.tsx`): "38.3% (466)", denominator in the tooltip, color per `RATE_BANDS`. `RateCell` for tables, `RateValue` inline, `rateKpi` for `KpiStrip` tiles |
| `DataTable` | TanStack v9 table: sorting, multi-select + action bar above, pagination, loading, empty, row expansion (`renderExpanded`), row-select checkbox always visible (§2); row actions (`…`) always visible, faint (`revealOnRowHover`) |
| `FilterBar` | Search box + filter menu + value chips + Clear all; controllable from outside (URL, agent) |
| `MultiSelect`, `TreeSelect`, `TagInput` | Multi-select (Popover + Command; lists over 7 items have a search box, substring match), tree select, tag input (existing tags show as a dropdown on focus, type to filter, Enter to add; no suggestion chips laid out) |
| `DatePicker`, `DateRangePicker`, `TimePicker` | Date and time pickers replacing native inputs, in the workspace time zone (`PATTERNS.md` 9.8) |
| `ChartCard`, `Sparkline` | Chart frame, small trend line |
| `Stepper` | Multi-step forms (`PATTERNS.md` 9.2) |
| `ApprovalCard`, `AgentSteps` | Proposals awaiting approval, agent steps in progress (`PATTERNS.md` 9.4) |
| `SaellaAvatar` | The agent's face on the floating bubble (`variant="bubble"`, 64px, waving arm) and the sidebar Agent item (`variant="nav"`, 22px, no arm). Every other agent face uses one of the two cuts at its own `size` (designer 2026-12-10, replaces Saella mini): `nav` lines up to 32px (Ctrl K 20, selection bar 18, messages 24, panel header and setup 28, `state="thinking"` tilts the head while it works), `bubble` lines above (start page 48 floating, first panel message 56). Drawing and motion from the designer's spec files (2026-12-10); keeps brand colours in dark mode (`--saella-*`). Motion CSS in `globals.css` (`.saella-bubble`, `.saella-nav-item`) |
| `CopyButton`, `LanguagePicker` | Copy a value (DNS record…), pick a language |
| `Hint` | Short tooltip for any element, replaces native `title=` (`PATTERNS.md` 9.13) |
| `ListRow` | A selectable row in the left list of a master–detail (campaign, agent thread, approval queue), built on `Item` (`PATTERNS.md` 9.6) |
| `SettingsSection`, `SettingsRow` | Settings pages: a titled block over a bordered card of rows, label + description left, control right (`PATTERNS.md` 9.22) |
| `ChipRemove` | The × button in a chip or `Badge` to remove it (filter value, tag, attachment) |
| `RouteProgress` | 2px `brand` bar at the top edge during page transitions; the sidebar item just clicked lights up immediately (`data-nav-pending`). Mounted once in `app/layout.tsx` (`PATTERNS.md` 9.17) |
| `SectionLoader`, `useSectionLoad`, `SectionLoadNote` | A self-loading data block: the block's real frame with the numbers missing ("—" that pulses) → grey note "Loading · ~4s" in the top-right corner after 1s → Alert + Retry after 15s or on error; returning within the session shows the previous version (`PATTERNS.md` 9.17) |
| `LoadingStatus`, `UpdatedIndicator` | The loading note (`aria-live`): `text-xs` `subtle-foreground`, no icon, no spinner, no bar (designer 2026-12-18); "Updating… · Updated 2 min ago" while refreshing an old version |

**Being retired (not for new screens)**

| Component | Replace with | Note |
|---|---|---|
| `MetricCard` | `KpiStrip` | Deleted; a number that needs emphasis goes in a `KpiStrip` tile |
| `RateMeters` (3-tier scale) | `RateCell` / `RateValue` | Deleted 2026-11-05 |
| `TableFill` | `DataTable`'s `fill` / `stickyHeader` option (not built yet) | Temporarily used for full-page-height tables; technical debt because it adjusts `DataTable` from outside |

### 8.3 App frame (`components/layout/`)

| Component | Role |
|---|---|
| `AppShell` | Sidebar + header + agent panel resizable 320–900px |
| `AppSidebar` | Collapses to icons, labeled groups, account menu with Light / Dark / System |
| `PageHeader` | Breadcrumb (optional), 24px title (§5), one `text-sm` context line, actions on the right: `size="sm"` buttons, secondary buttons (outline) first, main orange button last, ⋯ menu (if any) at the very end |
| `SearchCommand` | Command palette (Ctrl/⌘K) |
| `NotificationsMenu` | Notifications |
| `AgentPanel` + floating "Ask the agent" button | Entry point to the agent (`PATTERNS.md` 9.4). Floating button (designer spec 2026-12-10): only Saella's round 64px face (`SaellaAvatar`; 52px → 64px with a clearer shadow `--elevation-bubble`, designer 2026-12-10), right 32px / bottom 108px (designer 2026-12-10: the spec's 12px covered sticky footers), steps aside from page controls under it (§2 "Action bars", designer 2026-12-15), draggable; hover or keyboard focus slides the ink "Ask the agent" label out from behind her and she waves; waves every 3s while untouched, hello once on the first visit (localStorage); orange dot when an agent needs you (`data-dot`); fades out while the agent is open (`data-open`). Sidebar Agent item: her 22px face in the old item look (designer 2026-12-10: no outline, also not on /agent), centred on the nav icons' column with "Agent" lined up with the other labels; no border or fill at rest; hover and /agent `primary-subtle` tint, the label rolls up, the `.btn-shine` streak loops every 3.6s, her head tilts |
| `LeadsTabs` | Tabs of the Leads group |
| `ThemeProvider` | Theme, light by default |

### 8.4 Required states

Every component, original or composed, must be designed with all of:

| State | How it is shown |
|---|---|
| hover | `accent` or `primary-hover` background, 150–200ms |
| focus | `focus-visible` 2px orange ring; text fields: 1px orange border, no ring |
| disabled | 50% opacity, no hover |
| loading | Spinner or skeleton, same size kept, `aria-busy` |
| empty | A sentence saying why it is empty + one next action |
| error | `destructive` border + text, message says how to fix it |

## 9. Patterns

Moved to `PATTERNS.md` (same folder), numbers 9.1–9.15 kept. Which section to read: the "Quick reference" table at the top of this file.

## 10. Checks before reporting done

**Tokens and states**
- [ ] Only token classes; text on `*-soft` backgrounds uses `*-soft-foreground`.
- [ ] All states in §8.4. Loading keeps the layout; empty and error have an explanation + next action.

**Accessibility**
- [ ] Body ≥ 14px, dense tables ≥ 13px. 12px only for badges, kbd, axes, group labels and short non-clickable metadata, color `muted-foreground` (§5 "12px rule"); links, buttons, titles, errors, prices are never 12px. Numbers use `tabular-nums`.
- [ ] Text ≥ 4.5:1; meaningful icons, focus ≥ 3:1. Light on purpose, not a finding (§4.1; designer 2026-12-16): borders of fields, outline buttons, checkbox, radio, the off switch, and placeholder text.
- [ ] Focus visible on every interactive element; controls have labels (`aria-label` for icon-only buttons); hit area ≥ 24×24px.

**Display**
- [ ] Screenshot at 1440px light + dark (`scripts/screenshot.mjs`, saved to a temp folder): no horizontal scroll, secondary lines not cut off, name column not squeezed.
- [ ] Small laptops (user decision 2026-11-18): also measure 1280×800 and 1366×768. No whole-page horizontal scroll, and tables fit their frame without horizontal dragging. Below 1440: shrink columns, let the bracketed number in rate cells wrap (`[data-slot=rate-value]`), long names max 2 lines, tags show only 1 + "+N". At 768 height: primary buttons and modals still fully visible.
- [ ] **Text-trimming pass** on the screenshot, per `PATTERNS.md` 9.15: go through every piece of text with the test "what does the user do with it?"; remove raw data, sentences explaining logic, repeated metrics, single-item blocks. You may use the `distill` skill (remove excess elements) and `clarify` (fix wording). Report what was removed.

**Technical**
- [ ] Typecheck and lint clean; console free of errors and warnings (including hydration). After changing many files, restart `npm run dev` and check again.

## 11. References

External sources to learn from (settled 2026-11-10). They do not override Saella rules; each source is used only for the job listed beside it. Saella's foundation is not here: style is `tokens.css` (§3), components are shadcn (§8).

| When | Source | What to learn |
|---|---|---|
| Often, when building screens | **Studio Admin** (read-only clone `D:\Workspace\Saella\Studio Admin`, demo https://studio-admin.arhamkhnz.com) | Layout and how elements are presented. `page.tsx` + `_components/` may be copied, keeping the presentation, changing only color, identity, data, metric logic (CLAUDE.md step 4); do not copy `components/ui/`, `globals.css`, theme presets |
| Often, when building screens | **Competitors** (Mailchimp, Apollo, HubSpot, Clay, Unify, Hunter, Buffer, via Mobbin) | Business flows; recorded in `01 Docs/Research/Competitor.md` |
| Only when needed | **saella.ai** (source `D:\Workspace\Saella\Saella LP`) | New tokens that fit the brand, brand assets (logo, chibi, Saella mini), voice |
| Only when needed | Shopify Polaris | Empty states, UI copy |
| Only when needed | IBM Carbon | Dense tables, AI content labels |
| Only when needed | Credit popovers on Mobbin: [Klaviyo Composer usage](https://mobbin.com/screens/16a19718-2429-4873-b583-0d473e84ce94), [hilos usage](https://mobbin.com/screens/9451f28e-56c1-4401-802c-a20c8eaa0b51), [Manus usage](https://mobbin.com/screens/8e82ac30-f4c1-47eb-b2e3-b26041bf8b15) | Balance first, then renewal, a short spend list and one buy action (top-bar credits popover, 2026-12-01) |
| Only when needed | Week calendars on Mobbin: [Microsoft Teams week](https://mobbin.com/screens/ab362cc0-67e4-47c5-8acf-4a12c00d9f4c), [ClickUp planner week](https://mobbin.com/screens/f75a39f4-18b8-4991-996e-2dfa83a91ef2), [Klaviyo campaign calendar](https://mobbin.com/screens/6b3dd16e-7760-46c9-9f32-6d6852777fa0), [Superhuman calendar](https://mobbin.com/screens/f658ef08-4ff5-438b-91cf-1f581537efc2), [Trello planner drag](https://mobbin.com/screens/18d7e45e-6346-454c-9006-73dd87072bbf) | Hour gutter + faint half-hour lines, now line with a dot and the time in the gutter, one block per send with a left edge bar, dashed ghost at the drop target (Posts › Schedule › Week, PATTERNS 9.24, 2026-12-07) |
| Only when needed | Settings rows on Mobbin: [Linear General](https://mobbin.com/screens/fea37c46-ab06-4d46-86c7-333ffb0db455), [Linear Pulse](https://mobbin.com/screens/f5906fed-ff32-4d80-b48d-063c19d2b844), [Sentry Organization Settings](https://mobbin.com/screens/ff570a42-133e-4962-bb21-070219cc5350) | Section title above a bordered card; label + one-line description left, control right; short controls in one column (Settings, PATTERNS 9.22, 2026-12-01) |
| Only when needed | Chat / shared inbox lists on Mobbin: [Intercom Inbox](https://mobbin.com/screens/453aa6bf-489e-4fce-a987-4c992752c9dd), [WhatsApp Web chats](https://mobbin.com/screens/24a2ff8e-a1b2-428a-94fd-eda8dc54c5ab), [Instagram DMs](https://mobbin.com/screens/b2187306-7e9a-4129-adcf-e5337c6ff402), [Front shared inbox](https://mobbin.com/screens/3258fa83-bf07-454c-aeb7-a0db0261fdd7), [Hootsuite Inbox 2.0](https://mobbin.com/screens/3f475a83-f5c7-449b-9b3c-189d7497ed87) | Two-line rows: name + context left, time right; preview + unread mark right; channel on the avatar; assignee as a small face (Social › Inbox list, PATTERNS 9.24, 2026-12-07) |
