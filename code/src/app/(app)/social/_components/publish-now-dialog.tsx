"use client";

import { useEffect, useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { SocialPost } from "@/lib/mock/social";
import { useSocial } from "@/lib/mock/social-store";
import { useFocusReturn } from "@/lib/use-focus-return";
import { pageOff } from "./adapt";
import { publishNow } from "./post-ops";
import { brand, networksOf, postName } from "./rules";

const list = (b: string[]) => (b.length < 2 ? (b[0] ?? "") : `${b.slice(0, -1).join(", ")} and ${b.at(-1)}`);

/** Publish now in the ⋯ of a post (its row and its sheet): asks first, it goes out for real and to every page at once
 *  (designer 2026-12-16). */
export function PublishNowDialog({ post, onClose }: { post: SocialPost | null; onClose: () => void }) {
  // Once published the row moves to its new time (a new element): focus finds it again.
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (post) last.current = post.id;
  }, [post]);
  const focus = useFocusReturn(() => document.querySelector<HTMLElement>(`#soc-post-${last.current} button`));
  return (
    <AlertDialog open={post !== null} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent {...focus}>{post && <Body key={post.id} post={post} />}</AlertDialogContent>
    </AlertDialog>
  );
}

function Body({ post }: { post: SocialPost }) {
  const { accounts } = useSocial();
  const waiting = post.targets.filter((t) => t.status === "queued").map((t) => ({ t, a: accounts.find((x) => x.id === t.accountId) }));
  const going = waiting.filter(({ t, a }) => !pageOff(t, a));
  const off = waiting.length - going.length;
  const name = `“${postName(post) || "Untitled post"}”`;
  // One or two pages by name, more by number and network.
  const where =
    going.length > 2
      ? `${going.length} pages on ${list(networksOf(going.map((g) => g.t)).map(brand))}`
      : list(going.map(({ t, a }) => `${a!.name} (${brand(t.network)})`));
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{going.length ? "Publish this post now?" : "Nothing can go out yet"}</AlertDialogTitle>
        <AlertDialogDescription>
          {going.length ? `${name} goes to ${where} right away.` : `Connect a page for ${name} first.`}
          {going.length > 0 && off > 0 && ` ${off === 1 ? "1 disconnected page is" : `${off} disconnected pages are`} left out.`}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{going.length ? "Cancel" : "Close"}</AlertDialogCancel>
        {going.length > 0 && <AlertDialogAction onClick={() => publishNow(post)}>Publish now</AlertDialogAction>}
      </AlertDialogFooter>
    </>
  );
}
