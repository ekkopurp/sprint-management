import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, listMyWorkspaces } from "@/lib/workspaces/data";
import { PageLoading } from "@/components/ui/page-loading";

/**
 * Landing after sign-in: no active workspace → onboarding, otherwise the first one
 * (alphabetical). Use the workspace switcher in the header to change.
 */
export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading label="Loading…" />}>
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
