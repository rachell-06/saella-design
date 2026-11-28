import { redirect } from "next/navigation";

// The app opens on the agent: conversation first (boss, 2026-11-26). Overview stays in the menu.
export default function Home() {
  redirect("/agent");
}
