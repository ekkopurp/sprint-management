import { Suspense } from "react";
import { notFound } from "next/navigation";
import { cardClass } from "@/components/ui/styles";
import { InviteForm } from "@/components/workspace/invite-form";
import { MemberRowItem } from "@/components/workspace/member-row";
import { PendingInviteRowItem } from "@/components/workspace/pending-invite-row";
import { PageLoading } from "@/components/ui/page-loading";
import { canManageMembers } from "@/lib/rbac";
import {
  getCurrentUser,
  getWorkspaceAccess,
  listPendingInvites,
  listWorkspaceMembers,
} from "@/lib/workspaces/data";

export default function MembersPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading members…" />}>
      <Members params={params} />
    </Suspense>
  );
}

async function Members({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const [workspace, user] = await Promise.all([
    getWorkspaceAccess(workspaceSlug),
    getCurrentUser(),
  ]);
  if (!workspace || !user) notFound();

  const canManage = canManageMembers(workspace.role);
  const [members, invites] = await Promise.all([
    listWorkspaceMembers(workspace.id),
    canManage ? listPendingInvites(workspace.id) : Promise.resolve([]),
  ]);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {canManage ? (
        <section className={cardClass} aria-labelledby="invite-heading">
          <h2 id="invite-heading" className="text-base font-medium text-[var(--ink)]">
            Invite someone
          </h2>
          <p className="mb-4 mt-1 text-sm text-[var(--muted)]">
            Email sending is not set up yet, so you get a link to copy and send
            yourself (chat, email, etc.). The person signs in or creates an
            account with that same email, then joins automatically.
          </p>
          <InviteForm workspaceSlug={workspace.slug} />
        </section>
      ) : null}

      <section className={cardClass} aria-labelledby="members-heading">
        <h2 id="members-heading" className="text-base font-medium text-[var(--ink)]">
          Members ({members.length})
        </h2>
        {!canManage ? (
          <p className="mt-1 text-sm text-[var(--muted)]">
            Only admins can invite people or change roles.
          </p>
        ) : null}
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {members.map((member) => (
            <MemberRowItem
              key={member.id}
              workspaceSlug={workspace.slug}
              member={member}
              isSelf={member.user_id === user.id}
              canManage={canManage}
            />
          ))}
        </ul>
      </section>

      {canManage ? (
        <section className={cardClass} aria-labelledby="pending-heading">
          <h2 id="pending-heading" className="text-base font-medium text-[var(--ink)]">
            Pending invites ({invites.length})
          </h2>
          {invites.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--muted)]">No pending invites.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {invites.map((invite) => (
                <PendingInviteRowItem
                  key={invite.id}
                  workspaceSlug={workspace.slug}
                  invite={invite}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
