import type { ComponentMeta } from "@/components/meta";

export const statusBadgeMeta: ComponentMeta = {
  name: "StatusBadge",
  category: "molecule",
  description: "Status of a campaign, template or batch: a static dot plus a word. Built on Badge.",
  variants: {
    "not-started | active | ended | archived": "Campaign, derived from its period (starts_on / ends_on) or archived. Campaigns have no send status.",
    "template-active | template-inactive": "Template; only active templates can send.",
    "draft | scheduled | sending | sent | paused | failed": "Batch (one send run), status-* tokens (DESIGN.md §4.2). Auto-pause from bounces is paused with label='Auto-paused'.",
    "schedule-running | schedule-waiting | schedule-paused | schedule-completed":
      "Schedule card (Automate › Schedule, designer 2026-11-17): success / warning / paused / neutral tones.",
    "recipient-queued | recipient-delivered | recipient-opened | recipient-clicked | recipient-bounced | recipient-unsubscribed | recipient-complained":
      "One recipient of a batch (report › Recipients, a badge on every row, designer 2026-11-18). Queued/Delivered neutral; held by an auto-pause: recipient-queued with label='Waiting'.",
    "post-sending":
      "Social post or page whose time has come but isn't out yet (Posts › post sheet, designer 2026-12-09): warning tone, the hue of its yellow ↑ page mark. Its other words reuse scheduled / sent / failed / draft.",
    "video-draft | video-making | video-review-clips | video-review | video-ready | video-published | video-scheduled | video-failed":
      "Create › Videos (list and video header): the two review gates are warning (the seller has to act), Making is the running orange, Ready and Published success, Scheduled (to YouTube) info. Clips still being made show video-making with label='Making clips'.",
    label: "Overrides the word only; the colour still follows status.",
  },
  relationships: {
    usedIn: ["Campaign list", "Template table (always has a Status column)", "Batch lists and report header", "Schedule cards", "Agent approval queue", "Batch report › Recipients (every row)", "Social post sheet (post and page status)"],
    preferInstead: {
      "any other tag or tone": "Badge",
    },
  },
  tokens: ["--status-draft", "--status-scheduled", "--status-sending", "--status-sent", "--status-paused", "--status-failed", "--success-soft", "--info-soft", "--warning-soft", "--muted"],
  aiHints: [
    "Never re-implement a status pill inside a screen; import this one.",
    "Use statusLabel(status) when you need the word without the pill (e.g. a filter menu).",
    "Show a status only when it differs from normal, except the template table and the batch report's Recipients (DESIGN.md §2 Bảng).",
  ],
  invalid: [
    "Animated / blinking dot.",
    "Mixing campaign and batch status families on the same object.",
  ],
};
