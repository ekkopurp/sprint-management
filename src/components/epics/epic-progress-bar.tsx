import { percentDone } from "@/lib/board/columns";
import type { EpicTotals } from "@/types/app";

/** Progress for an epic: tickets (and points) in a finished stage out of all its open tickets. */
export function EpicProgressBar({
  totals,
  color,
  label,
}: {
  totals: EpicTotals;
  color?: string | null;
  label: string;
}) {
  const percent = percentDone(totals);
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm text-[var(--ink)]" data-testid="epic-summary">
        <strong>{totals.doneTickets}</strong> of <strong>{totals.tickets}</strong>{" "}
        {totals.tickets === 1 ? "ticket" : "tickets"} done
        {totals.points ? (
          <>
            {" "}
            · <strong>{totals.donePoints}</strong> of <strong>{totals.points}</strong> points
          </>
        ) : null}{" "}
        · {percent}% complete
      </p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
      >
        <div
          className="h-full"
          style={{ width: `${percent}%`, backgroundColor: color || "#0d9488" }}
        />
      </div>
    </div>
  );
}
