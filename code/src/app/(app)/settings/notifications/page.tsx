import { redirect } from "next/navigation";

// Notifications merged into Profile & preferences (2026-12-01, PATTERNS 9.22): old links land on its section there,
// keeping any ?state= preview.
export default async function NotificationsSettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") q.set(k, v);
  const query = q.toString();
  redirect(`/settings/profile${query ? `?${query}` : ""}#notifications`);
}
