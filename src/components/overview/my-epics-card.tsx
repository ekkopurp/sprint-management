import Link from "next/link";
import { cardClass } from "@/components/ui/styles";
import type { MyEpicSummary } from "@/lib/overview/dashboard";

export function MyEpicsCard({
  workspaceSlug,
  epics,
}: {
  workspaceSlug: string;
  epics: MyEpicSummary[];
}) {
  return (
    <section className={cardClass} aria-labelledby="my-epics-heading">
      <h2 id="my-epics-heading" className="text-base font-medium text-[var(--ink)]">
        My Epics
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Epics that include tickets assigned to you. Progress is completed tickets divided by
        every ticket in the epic.
      </p>
      {epics.length ? (
        <ul className="mt-4 flex flex-col gap-4">
          {epics.map((epic) => (
            <li key={epic.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link
                  href={`/w/${workspaceSlug}/epics/${epic.id}`}
                  className="text-sm font-medium text-[var(--ink)] hover:underline"
                >
                  {epic.title}
                  {epic.archived ? " (archived)" : ""}
                </Link>
                <span className="text-xs text-[var(--muted)]">
                  {epic.completed} of {epic.total}{" "}
                  {epic.total === 1 ? "ticket" : "tickets"} done · {epic.percent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`${epic.title} completion`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={epic.percent}
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
              >
                <div
                  className="h-full"
                  style={{
                    width: `${epic.total === 0 ? 0 : (epic.completed / epic.total) * 100}%`,
                    backgroundColor: epic.color || "#0d9488",
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[var(--muted)]">
          No epics include tickets assigned to you.
        </p>
      )}
    </section>
  );
}
