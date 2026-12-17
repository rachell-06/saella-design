"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleAlertIcon, FileTextIcon, FileUpIcon, SparklesIcon, TrashIcon, UploadIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { COUNTRIES } from "@/lib/mock/constants";
import { MultiSelect } from "@/components/saella/multi-select";
import { SettingsRow } from "@/components/saella/settings-row";
import { SettingsSection } from "@/components/saella/settings-section";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { WORKSPACE_TZ } from "@/lib/time";
import { focusField } from "@/lib/use-focus-return";
import { cn } from "@/lib/utils";
import {
  AGENT_INSTRUCTIONS_MAX,
  COMPANY_LIMITS,
  type CompanyProfile,
  DOMAIN_RE,
  DRAFTED_CONTEXT,
  ISIC_SECTIONS,
  ORG,
  WEBSITE_DRAFT,
  initialCompany,
  initialInstructions,
  normaliseDomain,
} from "../../_components/data";
import { setupActions } from "@/lib/mock/setup-progress";
import { LOGO_TYPES, readLogo, saveCompany, useSavedCompany } from "../../_components/company-store";
import { UnsavedGuard } from "../../_components/unsaved-guard";

// Settings → Company: the workspace's profile and the agent's standing instructions on one page. Live app
// CompanyProfileSection.tsx + AgentSettingsSection.tsx, api/email/company,
// api/email/agent-context/generate; PRD Master MOD-BE-018, AC-AG-I-01, AC-EC-G-06; onboarding "Draft my setup".
// - Name (required, 120), logo, target countries and industries, phone (60), slogan (160), address (200);
//   instructions 4,000, never cut: over the limit the counter turns red and Save locks (PATTERNS 9.11).
// - "Fill from your website or a file" (PDF, DOCX…) drafts every field but the logo, instructions included. Drafted
//   values go straight into the fields, each changed one marked "Drafted" (no per-field approval). Nothing saves
//   until Save changes.
// - Save and Discard sit in a bar that sticks to the bottom of the view; it also carries "N fields drafted" after a
//   draft. One Discard: back to what's saved.
// - The live app imports a file straight into the instructions; here the file feeds the whole draft.
// - Any member can edit (the API only checks workspace membership). One Save for everything; leaving with unsaved
//   edits asks Save / Discard / Keep editing (PATTERNS 9.10).
// Preview with ?state= loading | error | save-error | drafting | drafted | draft-error | over-limit | file
// - Time zone (not in PRD or the live app: both fix GMT+7): one per workspace, so every member reads the same dates
//   in reports, "Last activity" and schedules. Saved with the rest; the mock app still shows GMT+7.
type Profile = CompanyProfile & { instructions: string; timeZone: string };

/** Saella's Southeast Asian markets first, then the rest of the world east to west (mock list; the real one is every
 *  IANA zone). */
const TIME_ZONES = [
  { value: "Asia/Ho_Chi_Minh", label: "(GMT+7) Ho Chi Minh City, Bangkok, Jakarta" },
  { value: "Asia/Singapore", label: "(GMT+8) Singapore, Kuala Lumpur, Manila" },
  { value: "Australia/Sydney", label: "(GMT+11) Sydney, Melbourne" },
  { value: "Asia/Tokyo", label: "(GMT+9) Tokyo, Seoul" },
  { value: "Asia/Shanghai", label: "(GMT+8) Beijing, Hong Kong, Taipei" },
  { value: "Asia/Kolkata", label: "(GMT+5:30) Mumbai, New Delhi" },
  { value: "Asia/Dubai", label: "(GMT+4) Dubai, Abu Dhabi" },
  { value: "Europe/Berlin", label: "(GMT+1) Berlin, Paris, Amsterdam" },
  { value: "Europe/London", label: "(GMT+0) London, Lisbon" },
  { value: "America/New_York", label: "(GMT−5) New York, Toronto" },
  { value: "America/Chicago", label: "(GMT−6) Chicago, Mexico City" },
  { value: "America/Los_Angeles", label: "(GMT−8) Los Angeles, Vancouver" },
];
type DraftKey = "name" | "countries" | "industries" | "phone" | "slogan" | "address" | "instructions";
const DRAFT_KEYS: DraftKey[] = ["name", "countries", "industries", "phone", "slogan", "address", "instructions"];
type Draft = { before: Profile; filled: DraftKey[]; count: number };

const COUNTRY_OPTIONS = COUNTRIES.map((c) => c.label);
const n = (v: number) => v.toLocaleString("en-US");
const equal = (a: string | string[], b: string | string[]) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((x) => b.includes(x))
    : typeof a === "string" && typeof b === "string" && a.trim() === b.trim();
const same = (a: Profile, b: Profile) =>
  a.logo === b.logo && a.timeZone === b.timeZone && DRAFT_KEYS.every((k) => equal(a[k], b[k]));

/** Puts a draft into the form; every field it changes is marked. */
function applyDraft(form: Profile, prev: Draft | null, values: Partial<Record<DraftKey, string | string[]>>) {
  const next: Profile = { ...form };
  const filled = new Set(prev?.filled ?? []);
  let count = 0;
  for (const k of DRAFT_KEYS) {
    const v = values[k];
    if (v === undefined || equal(form[k], v)) continue;
    (next as Record<DraftKey, string | string[]>)[k] = v;
    if (!filled.has(k)) count++;
    filled.add(k);
  }
  const draft: Draft | null = filled.size ? { before: prev?.before ?? form, filled: [...filled], count: (prev?.count ?? 0) + count } : prev;
  return { form: next, draft, count };
}

const START: Profile = { ...initialCompany, instructions: initialInstructions, timeZone: WORKSPACE_TZ };

export function WorkspaceScreen() {
  const params = useSearchParams();
  const preview = params.get("state") ?? "";
  // The agent's website draft, opened from Getting started's "Edit in Settings": in the fields, marked, not saved.
  const fromAgent = params.get("draft") === "website";
  const [loading, setLoading] = useState(preview === "loading");
  const [loadError, setLoadError] = useState(preview === "error");
  const [saved, setSaved] = useState<Profile>(START);
  const [initial] = useState(() => {
    if (preview === "drafted") return applyDraft(START, null, WEBSITE_DRAFT);
    if (preview === "over-limit")
      return { form: { ...START, instructions: `${initialInstructions}\n\n${Array(14).fill(DRAFTED_CONTEXT).join(" ")}` }, draft: null };
    return { form: START, draft: null };
  });
  const [form, setForm] = useState<Profile>(initial.form);
  const [draft, setDraft] = useState<Draft | null>(initial.draft);
  const [url, setUrl] = useState(preview === "draft-error" ? "northwind-ceramics.invalid" : ORG.domain);
  const [urlError, setUrlError] = useState<string | null>(
    preview === "draft-error" ? "Couldn't read that website. Check the address, or fill in by hand." : null
  );
  const [generating, setGenerating] = useState(preview === "drafting");
  const [file, setFile] = useState<string | null>(preview === "file" ? "Northwind company profile.pdf" : null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const logoFile = useRef<HTMLInputElement>(null);
  const sourceFile = useRef<HTMLInputElement>(null);
  // What is saved lives in the company store, shared with the agent (its website draft saves there on Confirm): shown
  // here, the form too unless it has unsaved edits.
  const stored = useSavedCompany();
  const [seenStored, setSeenStored] = useState<typeof stored | null>(null);
  const [draftSeen, setDraftSeen] = useState(false);
  let base = form;
  if (stored !== seenStored) {
    setSeenStored(stored);
    const next = { ...saved, ...stored };
    if (same(form, saved)) setForm((base = next));
    setSaved(next);
  }
  // The agent's draft goes into the fields when it arrives, also with this page already open beside the dock.
  if (fromAgent !== draftSeen) {
    setDraftSeen(fromAgent);
    if (fromAgent) {
      const r = applyDraft(base, draft, WEBSITE_DRAFT);
      setForm(r.form);
      setDraft(r.draft);
    }
  }
  // The draft is in the fields once; a reload starts from what is saved.
  const router = useRouter();
  useEffect(() => {
    if (fromAgent) router.replace("/settings/workspace", { scroll: false });
  }, [fromAgent, router]);

  const dirty = !same(form, saved);
  const over = form.instructions.length - AGENT_INSTRUCTIONS_MAX;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setForm((f) => ({ ...f, [k]: v }));

  function save(): Promise<boolean> {
    if (!form.name.trim()) {
      setNameError("Enter the company name.");
      // Waits for the "Save your changes?" dialog when the save came from there.
      focusField("co-name");
      return Promise.resolve(false);
    }
    if (over > 0) return Promise.resolve(false);
    setSaving(true);
    return new Promise((resolve) =>
      setTimeout(() => {
        setSaving(false);
        if (preview === "save-error") {
          toast.error("Couldn't save", { description: "Your edits are still here. Try again." });
          return resolve(false);
        }
        const clean: Profile = {
          ...form,
          name: form.name.trim(),
          phone: form.phone.trim(),
          slogan: form.slogan.trim(),
          address: form.address.trim(),
        };
        // Text typed while it saved stays, as a change that isn't saved yet.
        setForm((now) => {
          const merged = { ...clean };
          for (const k of Object.keys(form) as (keyof Profile)[]) {
            if (now[k] !== form[k]) Object.assign(merged, { [k]: now[k] });
          }
          return merged;
        });
        setSaved(clean);
        saveCompany(clean);
        // Getting started's step 1 is proven by saved Company details.
        setupActions.companySaved();
        setDraft(null);
        toast.success("Company profile saved");
        resolve(true);
      }, 600)
    );
  }

  function discardAll() {
    setForm(saved);
    setDraft(null);
    setNameError(null);
  }

  function generate() {
    if (file) return draftFrom();
    const host = normaliseDomain(url);
    const wrong = !host
      ? "Enter your website."
      : !DOMAIN_RE.test(host)
        ? "That doesn't look like a website. Try yourcompany.com."
        : null;
    if (wrong) {
      setUrlError(wrong);
      return focusField("co-url");
    }
    if (host.endsWith(".invalid")) {
      setGenerating(true);
      setTimeout(() => {
        setGenerating(false);
        setUrlError("Couldn't read that website. Check the address, or fill in by hand.");
      }, 1400);
      return;
    }
    draftFrom();
  }

  // The form as it is when the draft arrives: a logo or time zone changed meanwhile stays.
  const formNow = useRef({ form, draft });
  useEffect(() => {
    formNow.current = { form, draft };
  });
  function draftFrom() {
    setUrlError(null);
    setGenerating(true);
    setTimeout(() => {
      setGenerating(false);
      const r = applyDraft(formNow.current.form, formNow.current.draft, WEBSITE_DRAFT);
      setForm(r.form);
      setDraft(r.draft);
      if (r.count === 0) toast("Nothing new to draft", { description: "Your details already match it." });
    }, 1400);
  }

  function pickFile(f: File) {
    if (!/\.(pdf|docx?|md|markdown|txt|text)$/i.test(f.name)) return toast.error("Use a PDF, DOCX, MD or TXT file.");
    setFile(f.name);
    setUrlError(null);
  }


  function uploadLogo(f: File) {
    if (!LOGO_TYPES.includes(f.type)) return toast.error("Use a PNG, JPG or WebP image.");
    setUploading(true);
    setTimeout(async () => {
      const src = await readLogo(f).catch(() => null);
      if (!src) {
        setUploading(false);
        return toast.error("Couldn't read that image. Try another one.");
      }
      set("logo", src);
      setUploading(false);
      toast("Logo uploaded", { description: "Save changes to use it." });
    }, 600);
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4" aria-busy>
        <span className="sr-only">Loading company profile</span>
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-24 w-full max-w-2xl rounded-card" />
        <Skeleton className="size-20 rounded-full" />
        <Skeleton className="h-72 w-full max-w-2xl rounded-card" />
      </div>
    );
  }
  if (loadError) {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>Couldn&apos;t load the company profile</AlertTitle>
        <AlertDescription>Check your connection and try again.</AlertDescription>
        <AlertAction>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setLoadError(false);
              setLoading(true);
              setTimeout(() => setLoading(false), 700);
            }}
          >
            Retry
          </Button>
        </AlertAction>
      </Alert>
    );
  }

  const initials =
    form.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  const filled = (k: DraftKey) => Boolean(draft?.filled.includes(k));
  const brandBorder = (k: DraftKey) => (filled(k) ? "border-brand/50" : undefined);
  /** Shimmer instead of the control while the website is read (only drafted fields). */
  const busy = (control: React.ReactNode, h = "h-8") => (generating ? <Skeleton className={cn(h, "w-full")} /> : control);

  const drafted = (k: DraftKey) =>
    filled(k) ? (
      <Badge variant="brand">
        <SparklesIcon data-icon="inline-start" />
        Drafted
      </Badge>
    ) : undefined;

  // Rows in section cards (PATTERNS 9.22): label left, control right; the draft tool and the instructions take the
  // card's width. One form and one Save bar for both sections, as before.
  return (
    <form
      noValidate
      aria-label="Company"
      className="flex flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <SettingsSection id="company" title="Company" description="Signs the emails Saella writes and guides the agent.">
        <SettingsRow label="Fill from your website or a file" htmlFor={file ? undefined : "co-url"} layout="stacked">
          <div className="flex gap-2">
            {file ? (
              <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5">
                <FileTextIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate" title={file}>
                  {file}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="ml-auto text-muted-foreground"
                  aria-label={`Remove ${file}`}
                  disabled={generating}
                  onClick={() => setFile(null)}
                >
                  <XIcon />
                </Button>
              </div>
            ) : (
              <Input
                id="co-url"
                className="flex-1"
                inputMode="url"
                autoComplete="url"
                spellCheck={false}
                placeholder="yourcompany.com"
                value={url}
                disabled={generating}
                aria-invalid={urlError ? true : undefined}
                aria-describedby={urlError ? "co-url-error" : undefined}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setUrlError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    generate();
                  }
                }}
              />
            )}
            <Button type="button" variant="ai" onClick={generate} disabled={generating} aria-busy={generating || undefined}>
              {generating ? <Spinner data-icon="inline-start" /> : <SparklesIcon data-icon="inline-start" />}
              {generating ? "Drafting…" : "Generate"}
            </Button>
          </div>
          {urlError && <FieldError id="co-url-error">{urlError}</FieldError>}
          {!file && (
            <div className="flex items-center">
              <input
                ref={sourceFile}
                type="file"
                accept=".pdf,.doc,.docx,.md,.markdown,.txt,.text"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) pickFile(f);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-2.5"
                onClick={() => sourceFile.current?.click()}
                disabled={generating}
              >
                <FileUpIcon data-icon="inline-start" />
                Or upload a file
              </Button>
            </div>
          )}
        </SettingsRow>

        <SettingsRow label="Logo" description="PNG, JPG or WebP." control="fit">
          <div className="flex items-center gap-3">
            <input
              ref={logoFile}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadLogo(f);
                e.target.value = "";
              }}
            />
            {form.logo && (
              <Button type="button" variant="ghost" onClick={() => set("logo", null)}>
                <TrashIcon data-icon="inline-start" />
                Remove
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => logoFile.current?.click()}
              disabled={uploading}
              aria-busy={uploading || undefined}
            >
              {uploading ? <Spinner data-icon="inline-start" /> : <UploadIcon data-icon="inline-start" />}
              {form.logo ? "Change logo" : "Upload logo"}
            </Button>
            <Avatar className="size-10 rounded-full after:rounded-full">
              {form.logo && <AvatarImage src={form.logo} alt="" className="rounded-full object-cover" />}
              <AvatarFallback className="rounded-full">{initials}</AvatarFallback>
            </Avatar>
          </div>
        </SettingsRow>

        <SettingsRow label="Company name" htmlFor="co-name" labelAside={drafted("name")}>
          {busy(
            <Input
              id="co-name"
              value={form.name}
              maxLength={COMPANY_LIMITS.name}
              placeholder="e.g. Northwind Ceramics"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "co-name-error" : undefined}
              className={brandBorder("name")}
              onChange={(e) => {
                set("name", e.target.value);
                setNameError(null);
              }}
              onBlur={() => !form.name.trim() && setNameError("Enter the company name.")}
            />
          )}
          {nameError && <FieldError id="co-name-error">{nameError}</FieldError>}
        </SettingsRow>

        <SettingsRow label="Target countries" htmlFor="co-countries" labelAside={drafted("countries")}>
          {busy(
            <MultiSelect
              id="co-countries"
              options={COUNTRY_OPTIONS}
              value={form.countries}
              onChange={(v) => set("countries", v)}
              placeholder="Your target markets"
              className={brandBorder("countries")}
            />
          )}
        </SettingsRow>

        <SettingsRow label="Target industries" htmlFor="co-industries" labelAside={drafted("industries")}>
          {busy(
            <MultiSelect
              id="co-industries"
              options={ISIC_SECTIONS}
              value={form.industries}
              onChange={(v) => set("industries", v)}
              placeholder="Your industry focus"
              className={brandBorder("industries")}
            />
          )}
        </SettingsRow>

        <SettingsRow label="Phone (optional)" htmlFor="co-phone" labelAside={drafted("phone")}>
          {busy(
            <Input
              id="co-phone"
              value={form.phone}
              maxLength={COMPANY_LIMITS.phone}
              placeholder="e.g. +84 394 069 371"
              className={brandBorder("phone")}
              onChange={(e) => set("phone", e.target.value)}
            />
          )}
        </SettingsRow>

        <SettingsRow label="Slogan (optional)" htmlFor="co-slogan" labelAside={drafted("slogan")}>
          {busy(
            <Input
              id="co-slogan"
              value={form.slogan}
              maxLength={COMPANY_LIMITS.slogan}
              placeholder="e.g. Tiles that last"
              className={brandBorder("slogan")}
              onChange={(e) => set("slogan", e.target.value)}
            />
          )}
        </SettingsRow>

        <SettingsRow label="Address (optional)" htmlFor="co-address" labelAside={drafted("address")}>
          {busy(
            <Input
              id="co-address"
              value={form.address}
              maxLength={COMPANY_LIMITS.address}
              placeholder="Street, district, city, country"
              className={brandBorder("address")}
              onChange={(e) => set("address", e.target.value)}
            />
          )}
        </SettingsRow>

        {/* Pending proposal (decisions.md "Chưa chốt"): not in the PRD or the live app. */}
        <SettingsRow label="Time zone" htmlFor="co-timezone" description="For every date and schedule in this workspace.">
          {busy(
            <Select value={form.timeZone} onValueChange={(v) => set("timeZone", v)}>
              <SelectTrigger id="co-timezone" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {TIME_ZONES.map((z) => (
                    <SelectItem key={z.value} value={z.value}>
                      {z.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection id="agent" title="For the agent">
        {/* No data-invalid on a Field: it would turn the whole text red. The red border and counter carry it. */}
        <SettingsRow label="Instructions" htmlFor="co-instructions" labelAside={drafted("instructions")} layout="stacked">
          {busy(
            <Textarea
              id="co-instructions"
              value={form.instructions}
              onChange={(e) => set("instructions", e.target.value)}
              aria-invalid={over > 0 ? true : undefined}
              aria-describedby="co-count"
              placeholder="What you sell, your tone, and anything the agent must never say."
              className={cn("max-h-96 min-h-40", brandBorder("instructions"))}
            />,
            "h-40"
          )}
          <div id="co-count" className="flex justify-between gap-4 text-sm">
            {over > 0 ? <FieldError>Too long to save. Nothing was cut; trim what you don&apos;t need.</FieldError> : <span />}
            <span
              className={cn(
                "shrink-0 tabular-nums",
                over > 0 ? "font-medium text-destructive-soft-foreground" : "text-muted-foreground"
              )}
            >
              {n(form.instructions.length)} / {n(AGENT_INSTRUCTIONS_MAX)}
              {over > 0 && ` (${n(over)} over)`}
            </span>
          </div>
        </SettingsRow>
      </SettingsSection>

        <div
          // Lifts the floating "Ask the agent" pill above this bar (app-shell.tsx).
          data-sticky-actions=""
          className={cn(
            "sticky bottom-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-t bg-background py-3",
            draft && "border-brand/30"
          )}
        >
          {/* Save first, at the left of the bar: the floating "Ask the agent" pill sits over the bar's right end now that
              the settings block is centred (app-shell.tsx no longer lifts it above data-sticky-actions bars). */}
          <div className="flex gap-2">
            <Button type="submit" disabled={!dirty || over > 0 || saving || generating} aria-busy={saving || undefined}>
              {saving && <Spinner data-icon="inline-start" />}
              Save changes
            </Button>
            {dirty && (
              <Button type="button" variant="outline" onClick={discardAll} disabled={saving}>
                Discard
              </Button>
            )}
          </div>
          <span role="status" className="contents">
          {draft ? (
            <span className="flex items-center gap-2 text-sm">
              <SparklesIcon className="size-4 text-brand" aria-hidden />
              <span>
                <span className="font-medium tabular-nums">
                  {draft.count} field{draft.count === 1 ? "" : "s"} drafted
                </span>{" "}
                · Review, then save
              </span>
            </span>
          ) : null}
          {/* No "Unsaved changes" beside Save / Discard: they show only when there is something to save (designer
              2026-12-10). */}
          </span>
        </div>
        <UnsavedGuard section="Company" dirty={dirty} save={save} discard={discardAll} />
    </form>
  );
}
