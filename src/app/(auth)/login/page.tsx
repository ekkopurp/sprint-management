import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { PageLoading } from "@/components/ui/page-loading";
import { safeNextPath } from "@/lib/safe-redirect";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <div>
      <h2 className="mb-6 text-lg font-medium text-[var(--ink)]">Sign in</h2>
      {/*
        Do not use LoginForm as the Suspense fallback: with Cache Components the
        static shell shows the fallback form while the resolved tree streams a
        second LoginForm, which triggers a hydration mismatch on /login.
      */}
      <Suspense fallback={<PageLoading label="Loading sign in…" />}>
        <LoginFormFromParams searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function LoginFormFromParams({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  return (
    <LoginForm
      nextPath={nextPath}
      linkError={params.error === "auth_callback"}
    />
  );
}
