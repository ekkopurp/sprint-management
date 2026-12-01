import { SPRINT_STATUS_LABELS } from "@/lib/sprints/rules";
import type { SprintStatus } from "@/types/database";

const STYLES: Record<SprintStatus, string> = {
  active: "border-teal-300 bg-teal-50 text-teal-900",
  planned: "border-amber-300 bg-amber-50 text-amber-900",
  completed: "border-slate-300 bg-slate-50 text-slate-700",
};

export function SprintStatusBadge({ status }: { status: SprintStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${STYLES[status]}`}
    >
      {SPRINT_STATUS_LABELS[status]}
    </span>
  );
}
