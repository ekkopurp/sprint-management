"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { cardClass } from "@/components/ui/styles";

export type AssignedTicketPreview = {
  id: string;
  number: number;
  title: string;
  points: number | null;
};

export function AssignedTicketsCard({
  workspaceSlug,
  userId,
  count,
  points,
  tickets,
}: {
  workspaceSlug: string;
  userId: string;
  count: number;
  points: number;
  tickets: AssignedTicketPreview[];
}) {
  const router = useRouter();
  const href = `/w/${workspaceSlug}/board?assignee=${encodeURIComponent(userId)}`;

  return (
    <section className={cardClass} aria-labelledby="assigned-to-me-heading">
      <button
        type="button"
        id="assigned-to-me-heading"
        onClick={() => router.push(href)}
        className="text-left text-base font-medium text-[var(--ink)] underline-offset-2 hover:underline"
      >
        Tickets Assigned to Me
      </button>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Incomplete tickets assigned to you.
      </p>
      <div className="mt-4 flex flex-wrap gap-6">
        <p>
          <span className="block text-3xl font-semibold tracking-tight text-[var(--ink)]">
            {count}
          </span>
          <span className="text-sm text-[var(--muted)]">
            {count === 1 ? "ticket" : "tickets"}
          </span>
        </p>
        <p>
          <span className="block text-3xl font-semibold tracking-tight text-[var(--ink)]">
            {points}
          </span>
          <span className="text-sm text-[var(--muted)]">
            {points === 1 ? "point" : "points"}
          </span>
        </p>
      </div>
      {tickets.length ? (
        <ul className="mt-4 flex flex-col gap-1.5">
          {tickets.slice(0, 6).map((ticket) => (
            <li key={ticket.id} className="text-sm text-[var(--ink)]">
              <Link
                href={`/w/${workspaceSlug}/backlog/${ticket.number}`}
                className="hover:underline"
              >
                <span className="text-[var(--muted)]">#{ticket.number}</span> {ticket.title}
              </Link>
              <span className="text-[var(--muted)]">
                {" "}
                · {ticket.points ?? 0} {ticket.points === 1 ? "pt" : "pts"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[var(--muted)]">
          No incomplete tickets are assigned to you.
        </p>
      )}
    </section>
  );
}
