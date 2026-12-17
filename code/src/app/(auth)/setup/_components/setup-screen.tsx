"use client";

// DRAFT (designer 2026-12-07): Getting started as the old onboarding did it (Repo OnboardingFlow: full screen, one
// question per screen, dashes for progress, Back / Continue), with the agent doing the work: it reads the website and
// answers each question itself; the user only checks and continues (or changes the answer). No app sidebar, no chat
// panel. Nothing is saved until the last screen, as in the old one (no separate Save). Exit always shows and leads to Overview, whose checklist keeps the
// progress. After "You're all set", the user lands in the agent's Getting started chat, which says what was done
// and carries on from the next step (the email, then domain and the first send, which need the user). Same stores as
// the live guide: Settings › Company (company-store) and the setup progress (setup-progress).

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, CheckIcon, SparklesIcon, UploadIcon, XIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { toast } from "sonner";
import { LOGO_TYPES, readLogo, saveCompany, useSavedCompany } from "@/app/(app)/settings/_components/company-store";
import { DOMAIN_RE, ISIC_SECTIONS, WEBSITE_DRAFT, normaliseDomain } from "@/app/(app)/settings/_components/data";
import { SUGGESTED_SITE, handOffFromSetup } from "@/app/(app)/agent/_components/guide";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MultiSelect } from "@/components/saella/multi-select";
import { SaellaAvatar } from "@/components/saella/saella-avatar";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { campaignActions, campaignStore } from "@/lib/mock/campaign-store";
import { INDUSTRY_TREE } from "@/lib/mock/campaigns";
import { COUNTRIES } from "@/lib/mock/constants";
import { setupActions } from "@/lib/mock/setup-progress";
import { cn } from "@/lib/utils";

const COUNTRY_OPTIONS = COUNTRIES.map((c) => c.label);
/** One screen each, with the old onboarding's words (Repo i18n onb.*, designer 2026-12-07 "chỉnh theo bản cũ"): website,
 *  workspace name + about, who you sell to (countries and industries on one screen). The old logo screen waits for
 *  Settings. No screens of Saella's own (designer 2026-12-07: matches and campaign name were dropped): the agent says
 *  in the chat which companies match and creates the campaign itself. "work" is the agent reading the site. */
/** The 6-step route is on the onboarding welcome just before (designer 2026-12-07: one welcome, not two). */
/** The logo sits on the company screen, beside the name it stands for (designer 2026-12-08: fewer steps; it was a
 *  screen of its own). */
const SCREENS = ["site", "work", "name", "target", "done"] as const;
type Screen = (typeof SCREENS)[number];
/** The answers the agent drafts and the user can change. */
type Answer = "name" | "about" | "countries" | "industries";
/** The screens that count as a question in the dashes (not the agent's work, not the end). */
const ASKED: Screen[] = ["site", "name", "target"];
/** The campaign's name from the market picked (mock): "Construction in Vietnam", "3 industries in 2 countries". Renamed
 *  anytime in Campaigns. */
const campaignNameFor = (countries: string[], industries: string[]) =>
  `${industries.length === 1 ? industries[0] : `${industries.length} industries`} in ${countries.length === 1 ? countries[0] : `${countries.length} countries`}`;
/** The one setup made in this session. */
let madeId: string | null = null;
/** What the agent drafts, in the order the next screens ask for it (name + about, then who you sell to). The logo
 *  isn't drafted (the mock can't read one), and the matching companies come later in the chat. */
const WORK = ["Reading your website", "Drafting your company details", "Picking who you sell to"];

/** Puts the agent's campaign in Campaigns, once: setup run again keeps the one it made (renamed since or not). */
function setUpCampaign(countries: string[], industries: string[]) {
  const s = campaignStore();
  const made = s.created.find((c) => c.id === madeId && !s.deleted.includes(c.id));
  if (made) return { name: s.edits[made.id]?.name ?? made.name, created: false };
  const name = campaignNameFor(countries, industries);
  madeId = campaignActions.add({
    name,
    countries,
    // Company keeps industries by section; a campaign keeps their classes.
    industries: INDUSTRY_TREE.filter((g) => industries.includes(g.label)).flatMap((g) => g.options.map((o) => o.value)),
  });
  return { name, created: true };
}

const firstPara = (t: string) => t.trim().split("\n\n")[0] ?? "";

export function SetupScreen() {
  const router = useRouter();
  const saved = useSavedCompany();
  const [screen, setScreen] = useState<Screen>("site");
  const [site, setSite] = useState(SUGGESTED_SITE);
  const [byAgent, setByAgent] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  /** The logo picked here, or the one Settings › Company has. Saved with the rest on Finish. */
  const [picked, setLogo] = useState<string | null | undefined>(undefined);
  const logo = picked === undefined ? saved.logo : picked;
  const logoRef = useRef<HTMLInputElement>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [industries, setIndustries] = useState<string[]>([]);
  const [done, setDone] = useState(0);
  const [missing, setMissing] = useState<string | null>(null);
  // Who do you sell to: Finish was pressed with something empty. Each empty field says so under itself (designer
  // 2026-12-16: one line under the last field read as if that one was empty).
  const [targetTried, setTargetTried] = useState(false);
  const noCountry = targetTried && countries.length === 0;
  const noIndustry = targetTried && industries.length === 0;
  const [leaving, setLeaving] = useState(false);
  // What the answers were drafted from ("" = by hand), so going back to the website and on again keeps them; a new
  // website drafts again, except the fields the user changed.
  const [draftedFrom, setDraftedFrom] = useState<string | null>(null);
  const [edited, setEdited] = useState<ReadonlySet<Answer>>(new Set());
  const edit = (k: Answer) => setEdited((s) => new Set([...s, k]));

  // The agent at work: one line ticks every ~0.5s, then the first answer.
  useEffect(() => {
    if (screen !== "work") return;
    if (done >= WORK.length) {
      const t = window.setTimeout(() => setScreen("name"), 500);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setDone((d) => d + 1), 550);
    return () => window.clearTimeout(t);
  }, [screen, done]);

  // Next keeps this page once the agent has taken over: coming back starts from the website again, not on "You're all set".
  useEffect(() => {
    if (screen !== "done") return;
    return () => {
      setScreen("site");
      setLeaving(false);
      setLogo(undefined);
      setDraftedFrom(null);
      setEdited(new Set());
    };
  }, [screen]);

  // Each step replaces the button just pressed: focus goes to the new question (its own first field when it has one).
  const shown = useRef(screen);
  useEffect(() => {
    if (shown.current !== screen && (!document.activeElement || document.activeElement === document.body)) document.querySelector<HTMLElement>("main h1")?.focus();
    shown.current = screen;
  }, [screen]);

  const go = (s: Screen) => {
    setMissing(null);
    setTargetTried(false);
    setScreen(s);
  };
  const back = () => {
    const i = SCREENS.indexOf(screen);
    const prev = SCREENS[i - 1] === "work" ? "site" : SCREENS[i - 1];
    if (prev) go(prev);
  };

  const start = (byHand: boolean) => {
    if (!byHand && !site.trim()) {
      setMissing("Paste your website first.");
      return;
    }
    // Same check as Settings › Company's website field.
    if (!byHand && !DOMAIN_RE.test(normaliseDomain(site))) {
      setMissing("That doesn't look like a website. Try yourcompany.com.");
      return;
    }
    const from = byHand ? "" : normaliseDomain(site);
    if (!byHand) setSite(from);
    // The same website as before: the answers are there already.
    if (from === draftedFrom) return go("name");
    setDraftedFrom(from);
    // The agent's answers (mock: the website draft); by hand, what is already saved.
    setByAgent(!byHand);
    if (!edited.has("name")) setName(saved.name.trim() || (byHand ? "" : WEBSITE_DRAFT.name));
    // About shows only what they sell (the first paragraph); the tone rules stay in Settings and are kept on save.
    if (!edited.has("about")) setAbout(firstPara(saved.instructions) || (byHand ? "" : firstPara(WEBSITE_DRAFT.instructions)));
    if (!edited.has("countries")) setCountries(byHand ? saved.countries : WEBSITE_DRAFT.countries);
    if (!edited.has("industries")) setIndustries(byHand ? saved.industries : WEBSITE_DRAFT.industries);
    setDone(0);
    go(byHand ? "name" : "work");
  };

  const pickLogo = async (f: File) => {
    // The picker can be switched to "All files": the same check as Settings › Company.
    if (!LOGO_TYPES.includes(f.type)) return void toast.error("Use a PNG, JPG or WebP image.");
    setLogo(await readLogo(f));
  };

  /** Continue checks this screen and moves on; nothing is saved until the last one (the old onboarding's promise:
   *  "review each step, nothing is saved yet"). */
  const next = () => {
    if (screen === "name") {
      if (!name.trim()) {
        setMissing("Enter the company name");
        document.getElementById("su-name")?.focus();
        return;
      }
      return go("target");
    }
    if (screen === "target") {
      if (!countries.length || !industries.length) {
        setTargetTried(true);
        document.getElementById(countries.length ? "su-industries" : "su-countries")?.focus();
        return;
      }
      // The About field replaces only the first paragraph of the agent's instructions; the rest (tone, rules) stays.
      const full = saved.instructions.trim() || (byAgent ? WEBSITE_DRAFT.instructions : "");
      const rest = full.split("\n\n").slice(1).join("\n\n");
      saveCompany({ ...saved, logo, name: name.trim(), instructions: [about.trim(), rest].filter(Boolean).join("\n\n"), countries, industries });
      setupActions.companySaved();
      setupActions.dataShown();
      setupActions.mark(["campaign"], true);
      // Hand over to the agent: the chat opens on what it did (company saved, the companies that match with See them,
      // the campaign it created), then the guide's next step card (email).
      // offer() marks the workspace as new (the mock's sent batches don't count as done), then the guide goes on.
      // No website, so no domain of their own: step 5 becomes the shared address, no DNS.
      setupActions.setOwnDomain(byAgent ? null : false);
      setLeaving(true);
      // The old onboarding's end: "You're all set 🎉 · Spinning up your workspace…", then the agent carries on, one
      // line at a time (handOffFromSetup) so a newcomer can follow.
      go("done");
      const campaign = setUpCampaign(countries, industries);
      handOffFromSetup(campaign.name, campaign.created);
      window.setTimeout(() => router.push("/agent?start=1"), 1400);
    }
  };

  const asked = screen === "done" ? ASKED.length : ASKED.indexOf(screen === "work" ? "site" : screen);

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-14 items-center justify-between px-5">
        <span className="flex items-center gap-2 font-heading text-base font-semibold">
          <SaellaAvatar variant="nav" size={28} />
          Saella
        </span>
        {/* The round outlined ×, as on the agent's full-screen modals (ModalPage), named in its tooltip
            (designer 2026-12-08). */}
        <Hint label="Exit setup">
          <Button variant="outline" size="icon" aria-label="Exit setup" className="rounded-full" onClick={() => router.push("/overview")}>
            <XIcon />
          </Button>
        </Hint>
      </header>

      <main className="flex flex-1 items-start justify-center px-6 pt-[12vh] pb-16">
        <div className="flex w-full max-w-md flex-col gap-6">
          {/* Dashes, as the old onboarding: one per question. */}
          <div aria-hidden className="flex gap-1.5">
            {ASKED.map((s, i) => (
              <span key={s} className={cn("h-1 flex-1 rounded-full", i <= asked ? "bg-primary" : "bg-border")} />
            ))}
          </div>

          {screen === "site" && (
            <Question
              title="Have a website?"
              sub="Saella drafts your setup from it. You check before it's saved."
            >
              <Input
                autoFocus
                aria-label="Website"
                aria-invalid={missing ? true : undefined}
                aria-describedby={missing ? "su-missing" : undefined}
                inputMode="url"
                autoComplete="url"
                spellCheck={false}
                value={site}
                placeholder="e.g. northwind-ceramics.com"
                onChange={(e) => {
                  setSite(e.target.value);
                  setMissing(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && start(false)}
              />
            </Question>
          )}

          {screen === "work" && (
            <Question title="Drafting your setup…" sub={`From ${site}.`}>
              <ol aria-live="polite" className="flex flex-col gap-2.5 text-sm">
                {WORK.map((w, i) => (
                  <li key={w} className={cn("flex items-center gap-2.5", i > done && "text-subtle-foreground")}>
                    {i < done ? (
                      <CheckIcon aria-hidden className="size-4 text-success-soft-foreground" />
                    ) : i === done ? (
                      // The AI at work (designer 2026-12-08): Saella's AI mark (as on "Draft with Saella"), pulsing, and
                      // the words shimmer like the agent chat's work log.
                      <SparklesIcon aria-hidden className="size-4 animate-pulse text-primary motion-reduce:animate-none" />
                    ) : (
                      <span aria-hidden className="size-4" />
                    )}
                    <span className={cn(i === done && "shimmer motion-reduce:shimmer-none")}>{w}</span>
                  </li>
                ))}
              </ol>
            </Question>
          )}

          {screen === "name" && (
            <Question title="Your company" sub="How you appear in every email.">
              {/* Logo beside the name, as a profile is set up (designer 2026-12-08: one screen, not two). The tile is the
                  upload; until a logo is picked it shows the name's initials, so it is never empty. */}
              <div className="flex items-center gap-4">
                <div className="relative flex shrink-0 flex-col items-center">
                  <Button
                    variant="outline"
                    className="group/logo relative size-16 overflow-hidden rounded-full p-0"
                    aria-label={logo ? "Change logo" : "Upload logo"}
                    onClick={() => logoRef.current?.click()}
                  >
                    <Avatar className="size-full">
                      {logo && <AvatarImage src={logo} alt="" className="object-cover" />}
                      <AvatarFallback className="text-lg">
                        {name
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((w) => w[0]?.toUpperCase())
                          .join("") || <UploadIcon aria-hidden className="text-muted-foreground" />}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      aria-hidden
                      className="absolute inset-0 flex items-center justify-center rounded-full bg-foreground/50 text-background opacity-0 transition-opacity group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100"
                    >
                      <UploadIcon />
                    </span>
                  </Button>
                  {/* No caption under the circle (designer 2026-12-08); only a way to take a picked logo off, set below
                      the circle so the row doesn't move. */}
                  {logo && (
                    <Button
                      variant="link"
                      className="absolute top-full mt-1 h-auto p-0 text-sm text-muted-foreground hover:text-foreground"
                      onClick={() => setLogo(null)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Label htmlFor="su-name">Company name</Label>
                  <Input
                    id="su-name"
                    autoFocus
                    value={name}
                    placeholder="e.g. Northwind Ceramics"
                    aria-invalid={missing ? true : undefined}
                    aria-describedby={missing ? "su-missing" : undefined}
                    onChange={(e) => {
                      setName(e.target.value);
                      edit("name");
                      setMissing(null);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && next()}
                  />
                  {missing && <FieldError id="su-missing">{missing}</FieldError>}
                </div>
                <input
                  ref={logoRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  aria-label="Logo file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void pickLogo(f);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="su-about">
                  About your company <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea id="su-about" value={about} placeholder="What you sell, to whom, and what makes you different." className="min-h-20" onChange={(e) => {
                  setAbout(e.target.value);
                  edit("about");
                }} />
              </div>
            </Question>
          )}

          {screen === "target" && (
            <Question title="Who do you sell to?">
              <div className="flex flex-col gap-2">
                <Label htmlFor="su-countries">Countries</Label>
                <MultiSelect id="su-countries" options={COUNTRY_OPTIONS} value={countries} onChange={(v) => {
                  setCountries(v);
                  edit("countries");
                }} placeholder="Pick countries" aria-invalid={noCountry || undefined} aria-describedby={noCountry ? "su-countries-error" : undefined} />
                {noCountry && <FieldError id="su-countries-error">Pick at least one country</FieldError>}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="su-industries">Industries</Label>
                <MultiSelect id="su-industries" options={ISIC_SECTIONS} value={industries} onChange={(v) => {
                  setIndustries(v);
                  edit("industries");
                }} placeholder="Pick industries" aria-invalid={noIndustry || undefined} aria-describedby={noIndustry ? "su-industries-error" : undefined} />
                {noIndustry && <FieldError id="su-industries-error">Pick at least one industry</FieldError>}
              </div>
            </Question>
          )}

          {screen === "done" && (
            <Question title="You're all set 🎉" sub="Spinning up your workspace…">
              <Spinner className="size-5" />
            </Question>
          )}

          {/* One field on this screen; the others carry their own message under the field. */}
          {screen === "site" && missing && (
            <p id="su-missing" role="alert" className="-mt-3 text-sm text-destructive-soft-foreground">
              {missing}
            </p>
          )}

          {/* Back / Continue, as the old onboarding. */}
          {screen !== "work" && screen !== "done" && (
            <div className="flex items-center justify-between gap-3">
              {screen === "site" ? (
                <Button variant="link" className="px-0 text-muted-foreground" onClick={() => start(true)}>
                  I don&apos;t have a website
                </Button>
              ) : (
                <Button variant="ghost" onClick={back}>
                  <ArrowLeftIcon data-icon="inline-start" />
                  Back
                </Button>
              )}
              {screen === "site" ? (
                <Button onClick={() => start(false)}>Draft my setup</Button>
              ) : (
                <Button onClick={next} disabled={leaving}>
                  {leaving && <Spinner data-icon="inline-start" />}
                  {screen === "target" ? "Finish" : "Continue"}
                </Button>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Question({ title, sub, by, children }: { title: string; sub?: string; by?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 tabIndex={-1} className="font-heading text-2xl font-semibold tracking-title text-balance outline-none">{title}</h1>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {children}
      {by}
    </div>
  );
}
