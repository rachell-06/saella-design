import { BarChart3Icon, LayoutTemplateIcon, LockOpenIcon, MailIcon, PenLineIcon, SearchIcon, UsersIcon } from "lucide-react";
import type { PromptMenuItem, PromptMenus } from "@/components/features/agent-chat/prompt-menu";
import { PAST_TASKS } from "@/lib/mock/agent-run";
import { sampleCampaigns } from "@/lib/mock/campaigns";

// What the agent's composer offers after `/` and `@` (prompt-menu.tsx). A command starts the prompt in plain words and
// leaves the caret for the rest (each one reaches something that exists, use-agent-run `pointed`); a mention names a Saella object. Backend: the mentions come from the workspace's own
// lists, campaigns and templates (most recent first), and the agent resolves "@name" to the object.

export const COMMANDS: PromptMenuItem[] = [
  { value: "find", label: "Find companies", insert: "Find companies ", icon: SearchIcon },
  { value: "unlock", label: "Unlock emails", insert: "Unlock the emails of ", icon: LockOpenIcon },
  { value: "write", label: "Write emails", insert: "Write emails to ", icon: PenLineIcon },
  { value: "campaign", label: "Set up a campaign", insert: "Set up a campaign for ", icon: MailIcon },
  { value: "report", label: "Weekly report", insert: "Give me this week's report ", icon: BarChart3Icon },
];

const mention = (kind: string, label: string, icon: PromptMenuItem["icon"]): PromptMenuItem => ({
  value: `${kind}:${label}`,
  label,
  insert: `@${label} `,
  icon,
});

/** The workspace's lists the agent can work on (same as the @ menu). */
export const LISTS = ["Unlocked companies", "Uploaded contacts"];

/** Campaigns and templates, most recent first: the @ menu and the start page's suggestions read the same ones. */
export const campaigns = PAST_TASKS.filter((g) => g.campaign !== null)
  .sort((a, b) => a.daysAgo - b.daysAgo)
  .map((g) => g.campaign!);

export const templates = sampleCampaigns
  .flatMap((c) => c.templates)
  .sort((a, b) => (b.lastSent ?? "").localeCompare(a.lastSent ?? ""))
  .map((t) => t.name);

export const AGENT_MENUS: PromptMenus = {
  commands: COMMANDS,
  mentions: [
    {
      heading: "Lists",
      items: [mention("list", LISTS[0], LockOpenIcon), mention("list", LISTS[1], UsersIcon)],
    },
    { heading: "Campaigns", items: campaigns.map((c) => mention("campaign", c, MailIcon)) },
    { heading: "Templates", items: templates.map((t) => mention("template", t, LayoutTemplateIcon)) },
  ],
};
