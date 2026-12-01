import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AcceptInviteForm } from "@/components/workspace/accept-invite-form";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { ROLE_LABELS } from "@/lib/rbac";
import { getCurrentUser, previewInvite } from "@/lib/workspaces/data";
import { PageLoading } from "@/components/ui/page-loading";

export default function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Checking invite…" />}>
      <InviteContent params={params} />
    </Suspense>
  );
}

function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-medium text-[var(--ink)]">{title}</h2>
      {children}
    </div>
  );
}

async function InviteContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getCurrentUser();
  const nextQuery = encodeURIComponent(`/invite/${token}`);

  if (!user) {
    return (
      <Notice title="You have been invited to a workspace">
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Sign in or create an account using the email address the invite was
          sent to. You will come straight back here to join.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/login?next=${nextQuery}`} className={primaryButtonClass}>
            Sign in
          </Link>
          <Link href={`/signup?next=${nextQuery}`} className={secondaryButtonClass}>
            Create account
          </Link>
        </div>
      </Notice>
    );
  }

  const invite = await previewInvite(token);

  if (!invite) {
    return (
      <Notice title="Invite not found">
        <p className="text-sm text-[var(--muted)]">
          This link is not valid. Ask a workspace admin for a new one.
        </p>
        <Link href="/home" className="text-sm font-medium text-[var(--accent)] hover:underline">
          Go to my workspaces
        </Link>
      </Notice>
    );
  }

  if (invite.status === "accepted" || invite.already_member) {
    return (
      <Notice title="You are already in this workspace">
        <Link
          href={`/w/${invite.workspace_slug}`}
          className="text-sm font-medium text-[var(--accent)] hover:underline"
        >
          Open {invite.workspace_name}
        </Link>
      </Notice>
    );
  }

  if (invite.status === "revoked") {
    return (
      <Notice title="Invite cancelled">
        <p className="text-sm text-[var(--muted)]">
          A workspace admin cancelled this invite. Ask them for a new link.
        </p>
      </Notice>
    );
  }

  if (invite.status === "expired") {
    return (
      <Notice title="Invite expired">
        <p className="text-sm text-[var(--muted)]">
          This invite is past its expiry date. Ask a workspace admin for a new link.
        </p>
      </Notice>
    );
  }

  if (invite.workspace_archived) {
    return (
      <Notice title="Workspace archived">
        <p className="text-sm text-[var(--muted)]">
          {invite.workspace_name} is archived, so it cannot be joined right now.
        </p>
      </Notice>
    );
  }

  if (!invite.email_matches) {
    return (
      <Notice title="Wrong account">
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          This invite was sent to <strong>{invite.invited_email}</strong>, but you
          are signed in as <strong>{user.email}</strong>. Sign out, then sign in
          (or create an account) with the invited email and open this link again.
        </p>
        <div>
          <SignOutButton
            redirectTo={`/login?next=${nextQuery}`}
            label="Sign out and switch account"
          />
        </div>
      </Notice>
    );
  }

  return (
    <Notice title={`Join ${invite.workspace_name}`}>
      <p className="text-sm leading-relaxed text-[var(--muted)]">
        You were invited as <strong>{ROLE_LABELS[invite.role]}</strong>. Expires{" "}
        {new Date(invite.expires_at).toLocaleDateString()}.
      </p>
      <AcceptInviteForm token={token} label={`Join ${invite.workspace_name}`} />
    </Notice>
  );
}
