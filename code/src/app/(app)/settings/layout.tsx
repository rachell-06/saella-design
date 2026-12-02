import { PageHeader } from "@/components/layout/page-header";
import { SettingsNav } from "./_components/settings-nav";
import { UnsavedGuardProvider } from "./_components/unsaved-guard";

// Settings frame: page header + sub-nav on the left, the chosen page on the right. Header, nav and a ~776px content
// column are centred together (max-w-5xl) instead of hugging the left (PATTERNS 9.22).
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <UnsavedGuardProvider>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 md:gap-6">
        <PageHeader title="Settings" description="Manage your account, team, sending and billing." />
        <div className="grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <aside>
            <SettingsNav />
          </aside>
          {/* data-enter-list: the page's sections come in one after another (globals.css "Page entrance"). */}
          <div data-enter-list className="flex min-w-0 flex-col gap-8">
            {children}
          </div>
        </div>
      </div>
    </UnsavedGuardProvider>
  );
}
