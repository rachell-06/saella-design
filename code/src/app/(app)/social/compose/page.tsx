import { redirect } from "next/navigation";

// An old bookmark (live /dashboard/social/compose) lands on New post.
export default function SocialComposeRedirect() {
  redirect("/social/new");
}
