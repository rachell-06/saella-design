"use client";

import { useSyncExternalStore } from "react";
import { type CompanyProfile, WEBSITE_DRAFT, initialCompany, initialInstructions } from "./data";

// The workspace's saved Company details (Settings › Company), shared with the agent's Getting started chat: its
// "Use my website" draft saves here on Confirm (PRD AC-AG-HOME-02, AC-ORG-W-01..07), and Settings › Company shows it.
// Mock: sessionStorage, like the setup progress. Backend: api/email/company.

export type SavedCompany = CompanyProfile & { instructions: string };

const INITIAL: SavedCompany = { ...initialCompany, instructions: initialInstructions };
const KEY = "saella.companyProfile";

function load(): SavedCompany {
  if (typeof window === "undefined") return INITIAL;
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<SavedCompany> | null;
    return v ? { ...INITIAL, ...v } : INITIAL;
  } catch {
    return INITIAL;
  }
}

let state: SavedCompany = load();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useSavedCompany() {
  return useSyncExternalStore(subscribe, () => state, () => INITIAL);
}

/** The logo files Company and /setup take. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** A picked logo as a data URL, so it is still there after a reload (an object URL dies with the page). */
export function readLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function readSavedCompany() {
  return state;
}

export function saveCompany(next: SavedCompany) {
  state = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // A logo too big for the storage: keep the rest for a reload.
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ ...state, logo: null }));
    } catch {
      // Kept for this page load only.
    }
  }
  listeners.forEach((l) => l());
}

/** What to do with the instructions the user already wrote, when the website draft has its own (AC-ORG-W-07). */
export type InstructionsChoice = "add" | "replace" | "keep";

/**
 * The website draft over what is saved, never overwriting what the user wrote: a name stays, countries and industries
 * only gain the new ones, the instructions follow `choice` (only asked when the user has some).
 */
export function mergeWebsiteDraft(saved: SavedCompany, choice: InstructionsChoice): SavedCompany {
  const add = (mine: string[], theirs: string[]) => [...mine, ...theirs.filter((x) => !mine.includes(x))];
  const mine = saved.instructions.trim();
  const drafted = WEBSITE_DRAFT.instructions;
  return {
    ...saved,
    name: saved.name.trim() || WEBSITE_DRAFT.name,
    countries: add(saved.countries, WEBSITE_DRAFT.countries),
    industries: add(saved.industries, WEBSITE_DRAFT.industries),
    slogan: saved.slogan.trim() || WEBSITE_DRAFT.slogan,
    instructions: !mine || choice === "replace" ? drafted : choice === "add" ? `${mine}\n\n${drafted}` : mine,
  };
}
