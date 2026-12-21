"use client";

import { useState } from "react";
import { toast } from "sonner";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { SUPPORTED_NETWORKS, type SocialNetwork, type SocialPost } from "@/lib/mock/social";
import { socialActions, socialNow, useSocial } from "@/lib/mock/social-store";
import { useFocusReturn } from "@/lib/use-focus-return";
import { brand, LIVE_DELETE } from "./rules";
import { activeTab } from "./shared";

const list = (b: string[]) => (b.length < 2 ? (b[0] ?? "") : `${b.slice(0, -1).join(", ")} and ${b.at(-1)}`);
const names = (nets: SocialNetwork[]) => list(nets.map(brand));

/**
 * Delete a post (Posts row ⋯ and the post sheet). Once a page has it live, Saella can also take it down where the
 * network allows (live rules.ts LIVE_DELETE). Instagram comes down only through a connected Facebook Page linked to it
 * (PRD-12 AC-SOC-P-12), so it counts as automatic then; elsewhere the post stays and is removed by hand in the app.
 * Asks first: taking a post down can't be undone.
 */
export function DeletePostDialog({ post, onClose, onDeleted }: { post: SocialPost | null; onClose: () => void; onDeleted?: () => void }) {
  const focus = useFocusReturn(activeTab);
  return (
    <AlertDialog open={post !== null} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent {...focus}>{post && <Body key={post.id} post={post} onClose={onClose} onDeleted={onDeleted} />}</AlertDialogContent>
    </AlertDialog>
  );
}

function Body({ post, onClose, onDeleted }: { post: SocialPost; onClose: () => void; onDeleted?: () => void }) {
  const { accounts } = useSocial();
  // A TikTok draft sits in the creator's drafts, not live: nothing to take down.
  const out = post.targets.filter((t) => t.status === "published" && !t.tiktokDraft);
  const viaPage = (accountId: number) =>
    accounts.some((a) => a.network === "facebook" && a.linkedIg === accountId && a.status !== "lost" && a.login.status === "active");
  const down = (t: (typeof out)[number]) => LIVE_DELETE[t.network] || (t.network === "instagram" && viaPage(t.accountId));
  const live = SUPPORTED_NETWORKS.filter((n) => out.some((t) => t.network === n));
  const can = live.filter((n) => out.some((t) => t.network === n && down(t)));
  const byHand = live.filter((n) => out.some((t) => t.network === n && !down(t)));
  const [takeDown, setTakeDown] = useState(true);
  // Where it stays live. A network that comes down on one account and not another (an Instagram no Page links to)
  // names the account, so "remove it from Instagram" and "stays live on Instagram" never read as one.
  const stays = takeDown
    ? byHand.flatMap((n) =>
        can.includes(n)
          ? out.filter((t) => t.network === n && !down(t)).map((t) => {
              const a = accounts.find((x) => x.id === t.accountId);
              return `${a?.handle ? `@${a.handle}` : (a?.name ?? brand(n))} (${brand(n)})`;
            })
          : [brand(n)]
      )
    : live.map(brand);

  const confirm = () => {
    socialActions.removePost(post.id);
    // A post taken down takes its comments with it: they leave the Inbox (and its counts). Where it stays live, its
    // comments stay too.
    if (takeDown) {
      const gone = new Set(out.filter(down).map((t) => t.accountId));
      for (const m of socialNow().inbox) if (m.postId === post.id && gone.has(m.accountId)) socialActions.removeInbox(m.id);
    }
    onClose();
    onDeleted?.();
    toast.success(takeDown && can.length ? `Post deleted and removed from ${names(can)}` : "Post deleted");
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete this post?</AlertDialogTitle>
        <AlertDialogDescription>
          {!live.length
            ? "It won't go out, and it leaves Saella."
            : stays.length
              ? `It leaves Saella. It stays live on ${list(stays)}: remove it by hand in the app.`
              : "It leaves Saella and comes down from every page. This can't be undone."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {can.length > 0 && (
        <div className="flex items-center gap-2.5">
          <Checkbox id="dp-take-down" checked={takeDown} onCheckedChange={(v) => setTakeDown(v === true)} />
          <Label htmlFor="dp-take-down" className="font-normal">
            Also remove it from {names(can)}
          </Label>
        </div>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel>Keep</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={confirm}>
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
