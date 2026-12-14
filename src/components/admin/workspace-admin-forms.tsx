"use client";

import { useActionState } from "react";
import Link from "next/link";
import { FormMessage } from "@/components/ui/form-message";
import {
  inputClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import {
  renameWorkspaceAsSuperAdminAction,
  setWorkspaceArchivedAsSuperAdminAction,
} from "@/lib/actions/super-admin-actions";
import { DeleteWorkspaceForm } from "@/components/workspace/delete-workspace-form";
import type { AdminWorkspaceRow } from "@/types/app";

export function AdminWorkspaceCard({ workspace }: { workspace: AdminWorkspaceRow }) {
  const [renameState, renameAction, renamePending] = useActionState(
    renameWorkspaceAsSuperAdminAction,
    null,
  );
  const [archiveState, archiveAction, archivePending] = useActionState(
    setWorkspaceArchivedAsSuperAdminAction,
    null,
  );
  const archived = Boolean(workspace.archived_at);

  return (
    <article className="rounded-lg border border-[var(--border)] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[var(--ink)]">{workspace.name}</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            /w/{workspace.slug} · created by {workspace.creator_label} ·{" "}
            {workspace.member_count} member{workspace.member_count === 1 ? "" : "s"}
            {archived ? " · archived" : ""}
          </p>
        </div>
        <Link
          href={`/w/${workspace.slug}`}
          className="text-sm font-medium text-[var(--accent)] hover:underline"
        >
          Open workspace
        </Link>
      </div>

      <form action={renameAction} className="mt-4 flex flex-wrap items-end gap-2">
        <input type="hidden" name="workspace_id" value={workspace.id} />
        <div className="flex min-w-[16rem] flex-1 flex-col gap-1.5">
          <label
            htmlFor={`rename-${workspace.id}`}
            className="text-sm font-medium text-[var(--ink)]"
          >
            Name
          </label>
          <input
            id={`rename-${workspace.id}`}
            name="name"
            defaultValue={workspace.name}
            required
            minLength={2}
            maxLength={60}
            className={inputClass}
          />
        </div>
        <button type="submit" disabled={renamePending} className={secondaryButtonClass}>
          {renamePending ? "Saving…" : "Save name"}
        </button>
      </form>
      <FormMessage state={renameState} />

      <form action={archiveAction} className="mt-3">
        <input type="hidden" name="workspace_id" value={workspace.id} />
        <input type="hidden" name="archived" value={archived ? "false" : "true"} />
        <button type="submit" disabled={archivePending} className={secondaryButtonClass}>
          {archivePending
            ? "Working…"
            : archived
              ? "Restore workspace"
              : "Archive workspace"}
        </button>
      </form>
      <FormMessage state={archiveState} />

      <div className="mt-4 border-t border-[var(--border)] pt-4">
        <DeleteWorkspaceForm
          workspaceSlug={workspace.slug}
          workspaceName={workspace.name}
          returnTo="/admin/workspaces"
        />
      </div>
    </article>
  );
}
