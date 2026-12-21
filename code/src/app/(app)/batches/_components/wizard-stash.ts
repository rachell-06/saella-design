import { getBatch, summarizeAudience } from "@/lib/mock/batches";
import { getContacts } from "@/lib/mock/contacts";
import { type AudienceFilters, NO_AUDIENCE_FILTERS } from "./company-audience";
import { DEFAULT_FALLBACK } from "./recipient-check";
import type { Handling } from "./recipient-checks";

// Review › Edit template: the wizard keeps its picks while the user edits the template, and the editor's Send batch
// brings them back to Review (/batches/new?…&resume=1). Kept in memory for the session, like the other mock stores:
// a reload starts the batch over. Save draft keeps the same picks on the draft, keyed by its id: the draft report's
// Continue (/batches/new?template=…&draft=<id>) reopens the wizard at Review with them.

export type WizardStash = {
  templateId: string;
  source: "companies" | "contacts";
  companyFilters: AudienceFilters;
  companyQuery: string;
  /** Unlocked companies picked (free). */
  pickedIds: string[];
  /** The campaign's locked matches ticked: unlocked for a credit each on Continue or Send now. */
  unlockIds: string[];
  tagFilter: string[];
  contactIds: string[];
  senderId?: string;
  name: string;
  handling: Record<string, Handling>;
  fallbacks: Record<string, string>;
  previewId?: string;
  /** Step to reopen at (Review by default; Recipients when the editor was opened before Review). */
  step?: number;
  /** The draft these picks belong to: Save draft updates it and Send now sends it instead of making a new batch. */
  draftId?: string;
  /** Picks changed and not saved before the editor opened: leaving the wizard later still asks. */
  changed?: boolean;
};

let stash: WizardStash | null = null;

export function stashWizard(s: WizardStash) {
  stash = s;
}

/** Sent, saved or discarded: nothing left to bring back. */
export function clearWizard() {
  stash = null;
}

/** The kept picks for this template, if any. */
export function resumeWizard(templateId: string | null): WizardStash | null {
  return stash && stash.templateId === templateId ? stash : null;
}

const drafts = new Map<string, WizardStash>();

export function stashDraft(id: string, s: WizardStash) {
  drafts.set(id, { ...s, draftId: id });
}

/** The picks saved with this draft; a sample draft's are the contacts it was saved for (its tags, its count). */
export function draftWizard(id: string | null, templateId: string | null): WizardStash | null {
  const s = (id ? drafts.get(id) : undefined) ?? sampleDraft(id);
  return s && s.templateId === templateId ? s : null;
}

function sampleDraft(id: string | null): WizardStash | undefined {
  const b = id ? getBatch(id) : undefined;
  if (b?.status !== "draft" || b.tags.length === 0) return undefined;
  const { people } = summarizeAudience(getContacts(), b.tags, [], b.templateId);
  return {
    templateId: b.templateId,
    source: "contacts",
    companyFilters: NO_AUDIENCE_FILTERS,
    companyQuery: "",
    pickedIds: [],
    unlockIds: [],
    tagFilter: b.tags,
    contactIds: people.slice(0, b.recipients).map((c) => c.id),
    senderId: b.senderId,
    name: b.name ?? "",
    handling: {},
    fallbacks: { ...DEFAULT_FALLBACK },
    draftId: b.id,
  };
}
