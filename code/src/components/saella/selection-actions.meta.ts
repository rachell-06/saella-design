import type { ComponentMeta } from "@/components/meta";

export const selectionActionsMeta: ComponentMeta = {
  name: "SelectionActionsBar / useSelectionRewrite",
  category: "molecule",
  description:
    "The pill under selected words of an email, after Beautiful UI's SelectionActions (MIT): Improve, Shorten, › Friendlier / More formal / Fix grammar, Ask agent; then 'Making it more formal…' → the rewrite streams in place → Replace / Keep original, or 'Nothing to change here'. useSelectionRewrite runs the steps; the host reads the selection, marks the words, streams the rewrite and applies it.",
  variants: {
    "mode=idle": "The actions. selectionKey changes per selection so › folds back.",
    "mode=thinking | streaming": "A status line with a spinner; the host marks the words (pulsing while thinking).",
    "mode=result": "Replace (the only orange button, focused) and Keep original.",
    "mode=same": "No rule applied: says so, with OK. Never invent a change.",
  },
  relationships: {
    usedIn: [
      "Agent detail panel, Emails (agent/_components/selection-actions.tsx: plain text, own placement)",
      "Template Letter editor (templates/_components/editor/letter-selection.tsx: TipTap BubbleMenu + decorations)",
    ],
    preferInstead: {
      "rewriting the whole email": "Write with Saella (templates/_components/editor/write-with-ai.tsx)",
      "formatting (bold, link, size)": "The editor's own toolbar; don't add a second floating bar",
    },
  },
  tokens: ["--popover", "--popover-foreground", "--border", "--elevation-card", "--primary", "--peach", "--primary-soft"],
  aiHints: [
    "Mock rewrites: lib/mock/rewrite.ts (deterministic phrase rules). Backend: one streamed call with the selection, action and whole email.",
    "Merge tags never change: rewrite the words around them, and snap a selection that cuts a tag to the whole tag.",
    "Replace is one undoable step (in TipTap: one transaction). Any edit while a rewrite is shown drops it.",
    "No bar on an empty or whitespace selection, in a read-only editor, or in a plain input such as Subject.",
    "Mouse-down on the bar is prevented so the selection survives the click; Esc or a click elsewhere keeps the original.",
  ],
  invalid: [
    "A second copy of the pill or the actions list inside a screen: import this one.",
    "The rewrite written into the document before Replace (it would land in undo history and autosave).",
    "Orange on anything but Replace.",
  ],
};
