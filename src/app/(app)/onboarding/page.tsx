import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AcceptInviteForm } from "@/components/workspace/accept-invite-form";
import { CreateWorkspaceForm } from "@/components/workspace/create-workspace-form";
import { cardClass } from "@/components/ui/styles";
import { PageLoading } from "@/components/ui/page-loading";
import { ROLE_LABELS } from "@/lib/rbac";
import {
  currentUserCanCreateWorkspace,
  getCurrentUser,
  listMyPendingInvites,
  listMyWorkspaces,
} from "@/lib/workspaces/data";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<PageLoading label="Loading…" />}>
      <OnboardingContent />
    </Suspense>
  );
}

async function OnboardingContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [workspaces, invites, canCreate] = await Promise.all([
    listMyWorkspaces(user.id),
    listMyPendingInvites(),
    currentUserCanCreateWorkspace(),
  ]);
  const hasWorkspace = workspaces.some((w) => !w.archived_at);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
          {hasWorkspace ? "Create another workspace" : "Welcome — let’s set up a workspace"}
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
          A workspace is a team’s home for its backlog, sprints, and board. You
          can belong to several.
        </p>
      </div>

      {invites.length > 0 ? (
        <section className={cardClass} aria-labelledby="pending-invites">
          <h2 id="pending-invites" className="text-base font-medium text-[var(--ink)]">
            Invitations waiting for you
          </h2>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {invites.map((invite) => (
              <li
                key={invite.invite_id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--ink)]">
                    {invite.workspace_name}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Join as {ROLE_LABELS[invite.role]} · expires{" "}
                    {new Date(invite.expires_at).toLocaleDateString()}
                  </p>
                </div>
                <AcceptInviteForm inviteId={invite.invite_id} label="Join" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canCreate ? (
        <section className={cardClass} aria-labelledby="create-workspace">
          <h2 id="create-workspace" className="mb-4 text-base font-medium text-[var(--ink)]">
            Create a workspace
          </h2>
          <CreateWorkspaceForm />
        </section>
      ) : (
        <section className={cardClass} aria-labelledby="create-workspace">
          <h2 id="create-workspace" className="text-base font-medium text-[var(--ink)]">
            Create a workspace
          </h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Only workspace admins and Super Admins can create a workspace. Ask an
            admin for an invite if you need access.
          </p>
        </section>
      )}
    </main>
  );
}
