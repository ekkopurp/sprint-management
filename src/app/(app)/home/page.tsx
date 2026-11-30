import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, listMyWorkspaces } from "@/lib/workspaces/data";

/**
 * Landing after sign-in: no active workspace → onboarding, otherwise the first one
 * (alphabetical). Use the workspace switcher in the header to change.
 */
export default function HomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading…</p>}>
      <HomeRedirect />
    </Suspense>
  );
}

async function HomeRedirect(): Promise<never> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const workspaces = (await listMyWorkspaces(user.id)).filter(
    (w) => !w.archived_at,
  );
  if (workspaces.length === 0) redirect("/onboarding");
  redirect(`/w/${workspaces[0].slug}`);
}
