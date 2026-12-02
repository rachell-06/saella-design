// What's new (help menu › What's new). REAL releases, not invented: version and date as in the PRD Master's Versions tab
// (https://pgg-prd-lib.vercel.app/docs/saella-prd-master, `build/changelog.json` → `saella.releases`, read 2026-12-01).
// The PRD's items are written for the team; here each is reworded for users, one line per area: customer names,
// internal counts and engineering detail left out, "assistant" called the agent (DESIGN.md §2). Newest first; the first
// is the version the app runs (the live app shows it in its sidebar, NEXT_PUBLIC_APP_VERSION).
// Backend: read the same changelog at build time instead of this copy.

export type Release = {
  version: string;
  /** Calendar day of the release, YYYY-MM-DD. */
  date: string;
  /** "Area: what changed". The area is shown in bold. */
  items: string[];
};

export const RELEASES: Release[] = [
  {
    version: "1.7.4",
    date: "2026-11-03",
    items: [
      "Write with AI: the preview grows smoothly while it writes.",
      "Template editor: Discard in the unsaved-changes prompt now leaves without saving.",
      "Reports: charts fit their cards when the agent is open.",
    ],
  },
  {
    version: "1.7.3",
    date: "2026-11-03",
    items: ["Write with AI: no more stray code marks above your signature."],
  },
  {
    version: "1.7.2",
    date: "2026-10-26",
    items: [
      "Click tracking: each click shows which button or link it came from. Emails sent before this update don't have it.",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-10-26",
    items: [
      "Templates: a template's numbers now count every recipient, not only the newest 1,000.",
      "Email metrics: Total and Active templates both follow the period and campaign you pick.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-10-14",
    items: ["New batch: companies that unsubscribed no longer show in Unsent, so each selection sends in full."],
  },
  {
    version: "1.6.9",
    date: "2026-10-12",
    items: ["New batch: large selections now go out in full, past the first 1,000 companies."],
  },
];

/** The version the app runs: the newest release. */
export const CURRENT_VERSION = RELEASES[0].version;
