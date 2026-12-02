import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ProfilePhotoForm } from "@/components/profile/profile-photo-form";
import { PageLoading } from "@/components/ui/page-loading";
import { cardClass } from "@/components/ui/styles";
import { createClient } from "@/lib/supabase/server";

export default function AccountPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading account…" />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, display_name, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  const email = profile?.email ?? user.email ?? "";
  const displayName = profile?.display_name ?? null;
  const avatarUrl = profile?.avatar_url ?? null;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">Your account</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Upload a profile photo. Assignee chips use it everywhere you are assigned; without a
          photo they show your initials.
        </p>
      </div>
      <section className={cardClass} aria-labelledby="photo-heading">
        <h2 id="photo-heading" className="mb-4 text-base font-medium text-[var(--ink)]">
          Profile photo
        </h2>
        <ProfilePhotoForm
          userId={user.id}
          email={email}
          displayName={displayName}
          avatarUrl={avatarUrl}
        />
      </section>
    </main>
  );
}
