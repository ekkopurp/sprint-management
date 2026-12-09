import { Suspense } from "react";
import { SignupForm } from "@/components/auth/signup-form";
import { PageLoading } from "@/components/ui/page-loading";
import { safeNextPath } from "@/lib/safe-redirect";

export default function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <div>
      <h2 className="mb-6 text-lg font-medium text-[var(--ink)]">
        Create an account
      </h2>
      <Suspense fallback={<PageLoading label="Loading sign up…" />}>
        <SignupFormFromParams searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SignupFormFromParams({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return <SignupForm nextPath={safeNextPath(params.next)} />;
}
