"use client";

import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { LOCALES, type Locale, localeLabel } from "@/components/saella/language-picker";
import { SettingsRow } from "@/components/saella/settings-row";
import { SettingsInfo, SettingsSection } from "@/components/saella/settings-section";
import { languageStore, useSetting } from "../../_components/settings-store";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Settings → Profile & preferences → Language (PRD-07 Language, read 2026-10-28 and 2026-12-01; live app
// components/layout/LanguageSwitcher.tsx). Was its own page until 2026-12-01; /settings/language lands here.
// - Vietnamese, English, Chinese Simplified (BR-LNG-01, BR-RULE-LNG-03). Stored per account; empty = follow the
//   browser, which falls back to English (BR-RULE-LNG-01, AC-LNG-U-01).
// - Applies at once and is saved to the account (AC-LNG-U-02). If saving fails, the choice is kept on this
//   device and applied at the next signed-in load (PRD §Persistence).
// - User content is never translated (BR-LNG-02, AC-LNG-U-04); notification emails use this language
//   (AC-LNG-R-02); the agent follows the language you write in (BR-RULE-LNG-02).
// - The PRD moved the picker to the header of every screen (AC-LNG-U-02). Sign-in and onboarding have it; the
//   app header is shared with other screens, so this section is the in-app place for now.
// - Time zone: neither the PRD nor the live app has one per person (schedules carry their own, AC-EC-A-02; the
//   workspace one is a pending proposal in Company), so this section holds only the language.
// Preview with ?state= save-error
type Choice = Locale | "browser";
const BROWSER_LOCALE: Locale = "en"; // what this browser reports, for the preview

export function LanguageSection() {
  const preview = useSearchParams().get("state") ?? "";
  const [choice, setChoice] = useSetting(languageStore, preview ? "browser" : undefined);

  function change(v: string) {
    const next = v as Choice;
    setChoice(next);
    const name = next === "browser" ? `your browser's language (${localeLabel(BROWSER_LOCALE)})` : localeLabel(next);
    if (preview === "save-error") {
      toast.warning("Saved on this device only", {
        description: "We couldn't reach your account. Saella applies it next time you sign in.",
      });
      return;
    }
    toast.success(`Language set to ${name}`, { description: "Saella still shows in English for now." });
  }

  return (
    <SettingsSection id="language" title="Preferences">
      <SettingsRow
        label="Language"
        htmlFor="lang-select"
        labelAside={
          <SettingsInfo label="About language">Your content is never translated. The agent replies in your language.</SettingsInfo>
        }
        description="For menus, messages and the emails Saella sends you."
      >
        <Select value={choice} onValueChange={change}>
          <SelectTrigger id="lang-select" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="browser">Follow my browser ({localeLabel(BROWSER_LOCALE)})</SelectItem>
              {LOCALES.map((l) => (
                <SelectItem key={l.code} value={l.code}>
                  <span lang={l.code}>{l.label}</span>
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </SettingsRow>
    </SettingsSection>
  );
}
