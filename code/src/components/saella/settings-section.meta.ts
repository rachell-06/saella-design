import type { ComponentMeta } from "@/components/meta";

export const settingsSectionMeta: ComponentMeta = {
  name: "SettingsSection / SettingsCard / SettingsInfo",
  category: "organism",
  description:
    "A titled block on a Settings page (PATTERNS.md §9.22): title, optional one-line description and ⓘ, section actions on the right, then a bordered card whose children are SettingsRows divided by hairlines, or a table that fills the card. SettingsCard is the frame alone; SettingsInfo is the ⓘ tooltip used beside titles and row labels.",
  variants: {
    "card (default true)": "Children go in the bordered card: SettingsRows, a table, a toolbar + table.",
    "card={false}": "The content brings its own frame: an Empty with border, a list that has a summary line above its own card, Alerts.",
    actions: "Section-wide actions (Add sender, Check confirmations): outline or ghost; the page's one solid button stays elsewhere.",
    id: "Also the anchor: old pages merged into this one redirect to /settings/<page>#<id> (Language → /settings/profile#language).",
  },
  relationships: {
    usedIn: ["Every page under /settings: Profile & preferences, Company, Domain, Sending, Members, Billing"],
    preferInstead: {
      "a page outside Settings": "PageHeader + Card / KpiStrip / DataTable as the screen's Studio Admin page does",
      "a status that lasts and needs action": "Alert above or below the section card, not a row",
    },
  },
  tokens: ["--border", "--foreground", "--muted-foreground", "--radius-card"],
  aiHints: [
    "One section = one topic the user recognises (Profile, Language, Notifications, Danger zone). A section may hold a single row; a page should not hold a single section with a single row: merge it into a neighbour page (PATTERNS.md §9.22).",
    "Title is a noun, description one line saying what the block is for; leave it out when the title says it (PATTERNS.md §9.15).",
    "Keep the page's own save behaviour: instant controls (switch, language) save on change with a toast; forms with several fields keep their one Save bar under the last section.",
    "Loading and error belong inside the section: Skeleton rows of the same height, or an Alert with Retry in place of the card.",
  ],
  invalid: [
    "A shadow or a filled background on the card (DESIGN.md §2: hairlines only).",
    "A card inside the card: rows are separated by hairlines, not nested frames.",
    "A solid orange button in section actions while the page already has one.",
  ],
};
