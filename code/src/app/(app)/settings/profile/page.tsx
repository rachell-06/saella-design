import { Suspense } from "react";
import type { Metadata } from "next";
import { ProfileScreen } from "./_components/profile-screen";

export const metadata: Metadata = { title: "Profile & preferences · Settings · Saella" };

export default function ProfileSettingsPage() {
  return (
    <Suspense>
      <ProfileScreen />
    </Suspense>
  );
}
