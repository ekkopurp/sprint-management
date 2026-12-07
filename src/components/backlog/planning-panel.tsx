"use client";

import { SprintCreateForm } from "@/components/backlog/sprint-create-form";

/**
 * Create an upcoming (planned) sprint from a page embed (e.g. Board).
 * Name is free text — teams often use a date range like "2/18/27 - 3/3/27".
 */
export function PlanningPanel({ workspaceSlug }: { workspaceSlug: string }) {
  return <SprintCreateForm workspaceSlug={workspaceSlug} variant="page" />;
}
