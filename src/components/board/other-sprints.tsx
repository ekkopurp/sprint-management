"use client";

import Link from "next/link";
import { useState } from "react";
import { StartSprintButton } from "@/components/board/start-sprint-button";
import { SprintStatusBadge } from "@/components/board/sprint-status-badge";
import { formatSprintRange } from "@/lib/format";
import type { SprintRecord } from "@/types/app";

/** Planned and completed sprints, kept under the board so they do not push it down. */
export function OtherSprintsDisclosure({
  workspaceSlug,
  sprints,
  canEdit,
  defaultOpen = false,
}: {
  workspaceSlug: string;
  sprints: SprintRecord[];
  canEdit: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (sprints.length === 0) return null;
  return (
    <details
      id="other-sprints"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="shrink-0 rounded-lg border border-[var(--border)] bg-white"
    >
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-[var(--ink)]">
        Planned and completed ({sprints.length})
      </summary>
      <ul className="max-h-40 divide-y divide-[var(--border)] overflow-auto border-t border-[var(--border)]">
        {sprints.map((sprint) => (
          <li key={sprint.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <Link
              href={`/w/${workspaceSlug}/board/${sprint.id}`}
              className="min-w-0 truncate text-sm font-medium text-[var(--ink)] hover:underline"
            >
              {sprint.name}
            </Link>
            <span className="text-xs text-[var(--muted)]">
              {formatSprintRange(sprint.starts_on, sprint.ends_on)}
            </span>
            <SprintStatusBadge status={sprint.status} />
            {canEdit && sprint.status === "planned" ? (
              <StartSprintButton
                workspaceSlug={workspaceSlug}
                sprintId={sprint.id}
                label="Start"
                variant="secondary"
                density="compact"
              />
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}
