import type { ComponentMeta } from "@/components/meta";

export const contactSupportDialogMeta: ComponentMeta = {
  name: "ContactSupportDialog",
  category: "organism",
  description:
    "The app's one way to reach the Saella team: Topic, Message (required) and the page the user is on, attached and removable. Mounted once by HelpMenu; opened anywhere with openContactSupport(topic?). Prototype: nothing is sent, the toast says 'Message sent' (decisions.md 'Chưa chốt': where messages go).",
  variants: {
    "openContactSupport()": "From the help menu: topic 'Something isn't working'.",
    "openContactSupport('billing' | 'account' | 'other')": "From a place that already knows the subject (Billing, Members, the agent's answer).",
  },
  relationships: {
    usedIn: ["HelpMenu (top bar '?')", "Later: the agent, when something fails on our side (Repo product-knowledge.ts 'flag it to support')"],
    preferInstead: {
      "a how-to question": "the agent (help menu 'Ask about Saella')",
      "an error the user can fix themselves": "the error text with how to fix it (PATTERNS.md §9.10)",
    },
  },
  tokens: ["--popover", "--border", "--card", "--muted", "--muted-foreground", "--primary"],
  aiHints: [
    "Don't mount a second one: call openContactSupport(); every call opens a fresh form.",
    "The page name is read when it opens: the menu name, else the page's h1 (a template's name). Never a raw URL.",
    "No support email address, URL or response time on screen until the team decides them.",
  ],
  invalid: ["Opening it over another dialog (close that one first, PATTERNS.md §9.9).", "Sending on close: Esc and Cancel discard."],
};
