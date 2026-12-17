import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ProfilePhotoForm } from "@/components/profile/profile-photo-form";
import { PageLoading } from "@/components/ui/page-loading";
import { cardClass } from "@/components/ui/styles";
import { getCurrentProfile } from "@/lib/workspaces/data";

export default function AccountPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading account…" />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const email = profile.email;
  const displayName = profile.display_name;
  const avatarUrl = profile.avatar_url;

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
          userId={profile.id}
          email={email}
          displayName={displayName}
          avatarUrl={avatarUrl}
        />
      </section>
    </main>
  );
}
