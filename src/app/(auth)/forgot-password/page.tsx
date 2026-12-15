import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { PageLoading } from "@/components/ui/page-loading";
import { safeNextPath } from "@/lib/safe-redirect";

export default function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <div>
      <h2 className="mb-6 text-lg font-medium text-[var(--ink)]">
        Reset your password
      </h2>
      <Suspense fallback={<PageLoading label="Loading password reset…" />}>
        <ForgotPasswordFromParams searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ForgotPasswordFromParams({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;

  return (
    <ForgotPasswordForm
      nextPath={safeNextPath(params.next)}
      linkError={params.error === "link"}
    />
  );
}
