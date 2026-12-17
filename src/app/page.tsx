import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/session";

/**
 * Root entry: send signed-in users to the app shell, everyone else to login.
 * Session read is request-time — stream behind Suspense (Cache Components).
 */
export default function RootPage() {
  return (
    <Suspense fallback={null}>
      <RootRedirect />
    </Suspense>
  );
}

async function RootRedirect(): Promise<never> {
  const user = await getCurrentUser();

  if (user) {
    redirect("/home");
  }

  redirect("/login");
}
