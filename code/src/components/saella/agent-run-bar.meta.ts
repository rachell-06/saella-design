import type { ComponentMeta } from "@/components/meta";

export const agentRunBarMeta: ComponentMeta = {
  name: "AgentRunBar",
  category: "molecule",
  description:
    "An agent run started from a table's selection, shown where the SelectionBar was (PATTERNS.md §9.20): steps in one row (spinner, tick, one after another) + Stop, and one row under them for the ask (cost + OK) or how it ended. Driven by useAgentRun (lib/use-agent-run.ts).",
  variants: {
    "onStop=": "Pass only while a step runs; the Stop button shows then.",
    children: "The second row: the ask ('Costs 4 credits ($0.36)', cost only (PATTERNS 9.18) + Cancel / action), the stopped or failed line with its next action. Render nothing while it just runs (the row hides when empty).",
  },
  relationships: {
    usedIn: ["Leads › Find companies / Unlocked: 'Email the selected companies' and 'Find similar companies', started from the tab row's 'Run with agent' menu (LeadsAgentMenu)"],
    preferInstead: {
      "a run that changes data and needs a preview of rows": "Dialog with AgentSteps + a table, Apply (Self-upload 'Clean this upload')",
      "a turn in the agent chat": "AgentSteps + ApprovalCard",
      "plain bulk actions": "SelectionBar",
    },
  },
  tokens: ["--popover", "--border", "--brand", "--success-soft-foreground", "--destructive-soft-foreground", "--muted-foreground", "--radius-card", "--shadow-card"],
  aiHints: [
    "Hide the SelectionBar while a run is active; the run outlives the selection (unlocked rows leave the table).",
    "A step that spends credits or changes data is a `gate` step: the run waits for approve() and the ask row shows the cost only (PATTERNS 9.18).",
    "Stop drops the running step's work; say exactly what happened in the end row. Give the selection back when nothing was done.",
  ],
  invalid: [
    "Hiding the steps while the agent works, or running them all at once.",
    "Charging before the user's OK.",
    "A sparkles mark, banner or 'AI' badge inside the bar: the tab row's 'Run with agent' carries the one mark.",
    "An agent button of its own on the SelectionBar: runs start from the tab row's agent menu (PATTERNS 9.20).",
    "Opening the chat panel for the run.",
  ],
};
