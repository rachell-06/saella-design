import type { ComponentMeta } from "@/components/meta";

export const textHighlightMeta: ComponentMeta = {
  name: "TextHighlight",
  category: "molecule",
  description:
    "Marks the part of a label a search matched (every case-insensitive hit) with the peach highlight token. For search results: the agent's chat search, the Ctrl K palette.",
  variants: {
    "query=": "The text typed in the search field, untrimmed is fine. Empty or no hit renders the label unchanged.",
  },
  relationships: {
    usedIn: ["Agent task list search (task-list.tsx)", "SearchCommand (Ctrl K)"],
  },
  tokens: ["--peach", "--foreground"],
  aiHints: ["Only in results of a search the user typed; never to decorate or emphasise copy."],
  invalid: ["Bold or orange text as the match mark.", "Highlighting in a table filter that already narrows the rows (the rows are the answer)."],
};
