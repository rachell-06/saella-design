"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRightIcon } from "lucide-react";
import type { Locale } from "@/components/saella/language-picker";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  type MockSession,
  clearSession,
  parseSession,
  readSession,
  readSessionRaw,
  saveSession,
} from "../../_components/auth-data";
import { AuthFrame } from "../../_components/auth-frame";
import { SaellaCharacter } from "../../_components/saella-character";

// First run after sign-up (PRD Onboarding US-ONB-G/W; live app app/onboarding/page.tsx + OnboardingFlow.tsx on
// origin/development 2026-11-12).
// - Sign-in first, as the live app: nobody signed in → /login; a workspace already onboarded → Overview
//   (AC-ONB-G-01/02). Mocked with the session that /login writes (auth-data.ts).
// - No company questions (user decision 2026-11-12, decisions.md "Onboarding"). The live wizard asks for website,
//   name, logo and targeting; all of it lives in Settings › Company, so asking twice is dropped. Language is the
//   header picker (the live welcome screen's flag pick). What is left: a welcome naming the workspace, one pointer
//   to Company, and one button into the app.
// - A short welcome, no step list (designer 2026-12-07: removed); "Let's start" marks the workspace onboarded and goes to /setup (company,
//   market, campaign, one question per screen), which hands over to the agent's Getting started chat for steps 4–6
//   (designer 2026-12-07; was "Open my workspace" → /agent?start=1 plus an "Add details" pointer to Settings). The
//   product tour is gone (#287). /setup has "Exit setup" at every step, so nothing blocks the way in.
// - The character waves above the title (DESIGN.md §2); the panel card says "You're in".
// Preview with ?state= welcome | welcome-personal (gmail sign-up) | opening (otherwise the real mock session decides)

// Fictional new sign-up (not a real customer), used by the previews.
const PREVIEW: MockSession = { email: "hoa@kestrel-logistics.vn", onboarded: false };
const PREVIEW_PERSONAL: MockSession = { email: "minhanh.tran@gmail.com", onboarded: false };

const noSubscribe = () => () => {};

export function WelcomeScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const preview = params.get("state") ?? "";
  const isPreview = preview === "welcome" || preview === "welcome-personal" || preview === "opening";

  const [locale, setLocale] = useState<Locale>("en");
  // The session lives in sessionStorage, so the server render and the first client render see nobody (null).
  const raw = useSyncExternalStore(noSubscribe, readSessionRaw, () => null);
  const stored = useMemo(() => parseSession(raw), [raw]);
  const session = isPreview ? (preview === "welcome-personal" ? PREVIEW_PERSONAL : PREVIEW) : stored && !stored.onboarded ? stored : null;
  const [leaving, setLeaving] = useState<"open" | "skip" | null>(preview === "opening" ? "open" : null);

  // Gate, run after mount once storage is readable.
  useEffect(() => {
    if (isPreview) return;
    const s = readSession();
    if (!s) router.replace("/login");
    else if (s.onboarded) router.replace("/agent");
  }, [isPreview, router]);

  function leave(to: "open" | "skip") {
    if (!session) return;
    setLeaving(to);
    if (!isPreview) saveSession({ ...session, onboarded: true });
    // "Let's start" goes through /setup (one question per screen, the agent drafts it), which hands over to the agent's
    // Getting started chat (designer 2026-12-07). × skips setup for now: Overview, whose Get started checklist keeps
    // every step to come back to (designer 2026-12-08).
    setTimeout(() => router.push(to === "skip" ? "/overview" : "/setup"), to === "skip" ? 0 : 700);
  }

  function signOut() {
    clearSession();
    router.push("/login");
  }

  if (!session) return null;

  const busy = leaving !== null;

  return (
    <AuthFrame
      locale={locale}
      onLocaleChange={setLocale}
      exit={{ label: "Skip setup for now", onClick: () => leave("skip"), disabled: busy }}
      card={{
        title: "You're in",
        body: "Your agent is ready to find buyers.",
      }}
    >
      {/* One focused moment (designer 2026-12-07: "much better"): Saella waving, a big welcome, what happens next in one
          line, one button sized to its words (not a full-width bar), and who is signed in, quiet, at the foot. */}
      <div className="flex w-full max-w-sm flex-col items-center gap-10 text-center">
        <div className="flex flex-col items-center gap-5">
          <SaellaCharacter pose="wave" className="w-28" />
          <div className="flex flex-col gap-3">
            <h1 className="font-heading text-4xl font-medium tracking-title text-balance">Welcome to Saella</h1>
            <p className="text-base text-balance text-muted-foreground">
              {/* Short, the promise not the chore, the same for everyone (designer 2026-12-07: general, no domain). */}
              Your workspace is ready. Let&apos;s find your first buyers.
            </p>
          </div>
        </div>

        <Button size="lg" className="h-11 px-6 text-[15px]" disabled={busy} aria-busy={leaving === "open" || undefined} onClick={() => leave("open")}>
          {leaving === "open" && <Spinner data-icon="inline-start" />}
          Let&apos;s start
          {leaving !== "open" && <ArrowRightIcon data-icon="inline-end" />}
        </Button>

        <p className="text-sm text-muted-foreground">
          Signed in as <span className="text-foreground">{session.email}</span>
          {" · "}
          <Button
            variant="link"
            className="-mx-1 h-auto rounded-sm border-0 px-1 py-0 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            disabled={busy}
            onClick={signOut}
          >
            Sign out
          </Button>
        </p>
      </div>
    </AuthFrame>
  );
}
