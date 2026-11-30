import { Suspense } from "react";
import { SignupForm } from "@/components/auth/signup-form";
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
      <Suspense fallback={<SignupForm />}>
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
