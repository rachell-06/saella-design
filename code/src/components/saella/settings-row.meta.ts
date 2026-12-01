import type { ComponentMeta } from "@/components/meta";

export const settingsRowMeta: ComponentMeta = {
  name: "SettingsRow",
  category: "molecule",
  description:
    "One setting inside a SettingsSection card (PATTERNS.md §9.22): label and a one-line description on the left, the control on the right; or, stacked, the control full width under the label.",
  variants: {
    "layout=inline control=field": "Default. Input, Select, MultiSelect in a fixed 20rem column, so controls line up down the card.",
    "layout=inline control=fit": "Switch, one or two buttons, an avatar with buttons, or a plain read-only value: as wide as it is, pushed right.",
    "layout=stacked": "Textarea, an input with a button beside it (website + Generate), anything that needs the card's width.",
    htmlFor: "Pass the control's id whenever there is one input; the label then focuses it. Leave out for buttons and plain values.",
    labelAside: "A Badge (Drafted) or SettingsInfo ⓘ right after the label.",
  },
  relationships: {
    usedIn: ["SettingsSection"],
    preferInstead: {
      "a list of records (members, senders, invoices)": "Table inside the SettingsSection card",
      "a form in a dialog or a wizard step": "Field + FieldLabel, label above the field (PATTERNS.md §9.16 'Form')",
    },
  },
  tokens: ["--foreground", "--muted-foreground", "--border"],
  aiHints: [
    "Description: one line the user acts on (a limit, what the setting changes). Leave it out when the label says it; never explain how the system works (PATTERNS.md §9.15).",
    "Errors go under the control in the control column (FieldError), red border on the control only; the label keeps its colour (PATTERNS.md §9.11).",
    "Read-only values (name and email from sign-in) are plain text in the control column, not disabled inputs.",
    "Keep each control's existing save behaviour; the row only places it.",
  ],
  invalid: [
    "A row outside a SettingsSection card.",
    "A two-line description, or a description repeating the label.",
    "A row label as long as a sentence: 1–4 words; the sentence is the description.",
  ],
};
