"use client";

import { SaellaMini } from "@/components/saella/saella-mini";
import { Button } from "@/components/ui/button";

// The top bar's "Ask the agent": opens the agent dock, closes it while it shows. Always the same button (designer
// 2026-12-01: back to the plain one; the run's status and waiting count it carried for a day are gone): Saella mini
// and "Ask the agent", no count, no step label. The waiting chats are in the dock's chat menu and on /agent.
export function TopbarAgentButton({
  ref,
  dockShown,
  onOpenDock,
  onCloseDock,
}: {
  ref?: React.Ref<HTMLButtonElement>;
  dockShown: boolean;
  onOpenDock: () => void;
  onCloseDock: () => void;
}) {
  return (
    <Button
      ref={ref}
      aria-pressed={dockShown}
      onClick={() => (dockShown ? onCloseDock() : onOpenDock())}
      // Solid ink, after Apollo's "AI Assistant" (designer 2026-11-30; the brand-tint AI button read too faint here):
      // stands apart from the outline controls without taking the page's one solid orange. Same height as the search.
      className="border-transparent bg-foreground text-background hover:bg-foreground/85 hover:text-background aria-pressed:bg-foreground/80"
    >
      {/* Saella mini on her disc (designer 2026-11-30): the disc keeps her white face and ink lines readable on the ink
          button. On the white button (dark theme) no disc: her lines take the button's dark text and her face the light
          colour, as on a light page. --mini-ink is resolved on the span, before the svg redefines --background. */}
      <span className="flex dark:[--mini-ink:var(--background)]">
        <SaellaMini
          size={22}
          aria-hidden
          className="-mx-0.5 size-[22px] dark:text-(--mini-ink) dark:[--background:var(--foreground)] dark:[--primary-soft:transparent]"
        />
      </span>
      Ask the agent
    </Button>
  );
}
