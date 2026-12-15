import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { PageLoading } from "@/components/ui/page-loading";
import { safeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <div>
      <h2 className="mb-6 text-lg font-medium text-[var(--ink)]">
        Choose a new password
      </h2>
      <Suspense fallback={<PageLoading label="Loading password form…" />}>
        <ResetPasswordFromParams searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ResetPasswordFromParams({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/forgot-password?error=link");
  }

  const params = await searchParams;
  return <ResetPasswordForm nextPath={safeNextPath(params.next)} />;
}
