"use client";

import { useRef, useState } from "react";
import { CameraIcon, TrashIcon } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { SettingsRow } from "@/components/saella/settings-row";
import { SettingsSection } from "@/components/saella/settings-section";
import { ME } from "../../_components/data";
import { LanguageSection } from "./language-section";
import { NotificationsSection } from "./notifications-section";

// Settings → Profile & preferences: everything that belongs to the signed-in person, not the workspace, on one page
// (2026-12-01; Profile, Language and Notifications each held one or two settings). Sections: Profile, Preferences
// (language), Notifications; each saves on change, so there is no Save button.
// Profile: live app MyProfileSection.tsx, api/me/avatar; PRD Master v1.1.9 "a real Profile tab".
// - Name and email come from the sign-in identity, so they're shown, not edited.
// - The photo is the only thing to change: PNG, JPG, GIF or WebP up to 2 MB; saved at once, no Save button.
const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export function ProfileScreen() {
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const initial = ME.name.charAt(0).toUpperCase();

  function upload(f: File) {
    if (!TYPES.includes(f.type)) return toast.error("Use a PNG, JPG, GIF or WebP image.");
    if (f.size > MAX_BYTES) return toast.error("That image is over 2 MB. Pick a smaller one.");
    setBusy(true);
    const url = URL.createObjectURL(f);
    setTimeout(() => {
      setPhoto(url);
      setBusy(false);
      toast.success("Photo updated");
    }, 600);
  }

  return (
    <>
      <SettingsSection id="profile" title="Profile" description="How teammates see you.">
        <SettingsRow label="Photo" description="PNG, JPG, GIF or WebP, up to 2 MB." control="fit">
          <div className="flex items-center gap-3">
            <input
              ref={file}
              type="file"
              accept={TYPES.join(",")}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
            {photo && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setPhoto(null);
                  toast.success("Photo removed");
                }}
              >
                <TrashIcon data-icon="inline-start" />
                Remove
              </Button>
            )}
            <Button variant="outline" onClick={() => file.current?.click()} disabled={busy} aria-busy={busy || undefined}>
              {busy ? <Spinner data-icon="inline-start" /> : <CameraIcon data-icon="inline-start" />}
              {photo ? "Change photo" : "Add a photo"}
            </Button>
            <Avatar className="size-10">
              {photo && <AvatarImage src={photo} alt="" />}
              <AvatarFallback>{initial}</AvatarFallback>
            </Avatar>
          </div>
        </SettingsRow>
        {/* Name and email come from sign-in: plain text, not disabled inputs. */}
        <SettingsRow label="Name" control="fit">
          <span className="truncate">{ME.name}</span>
        </SettingsRow>
        <SettingsRow label="Email" control="fit">
          <span className="truncate">{ME.email}</span>
        </SettingsRow>
      </SettingsSection>
      <LanguageSection />
      <NotificationsSection />
    </>
  );
}
