import { sizeLabel, TICKET_PRIORITY_LABELS, TICKET_TYPE_LABELS } from "@/lib/tickets/options";
import type { TicketSize } from "@/lib/points";
import type { TicketPriority, TicketType } from "@/types/database";

const chip = "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium";

const TYPE_STYLES: Record<TicketType, string> = {
  story: "border-sky-200 bg-sky-50 text-sky-900",
  bug: "border-red-200 bg-red-50 text-red-800",
  task: "border-slate-300 bg-slate-50 text-slate-800",
  spike: "border-violet-200 bg-violet-50 text-violet-900",
  integration: "border-amber-200 bg-amber-50 text-amber-900",
};

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  high: "border-red-300 bg-red-50 text-red-800",
  medium: "border-amber-300 bg-amber-50 text-amber-900",
  low: "border-teal-200 bg-teal-50 text-teal-900",
};

export function TypeBadge({ type }: { type: TicketType }) {
  return <span className={`${chip} ${TYPE_STYLES[type]}`}>{TICKET_TYPE_LABELS[type]}</span>;
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span className={`${chip} ${PRIORITY_STYLES[priority]}`}>
      {TICKET_PRIORITY_LABELS[priority]}
    </span>
  );
}

export function SizeBadge({ size }: { size: TicketSize | null }) {
  if (!size) return <span className="text-xs text-[var(--muted)]">Not estimated</span>;
  return (
    <span className={`${chip} border-[var(--border)] bg-white text-[var(--ink)]`}>
      {sizeLabel(size)}
    </span>
  );
}

/** Colored tag chip. `selected` adds a stronger ring for picker selected state. */
export function TagChip({
  name,
  color,
  selected = false,
}: {
  name: string;
  color?: string | null;
  selected?: boolean;
}) {
  const bg = color || "#475569";
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium text-white ${
        selected ? "ring-2 ring-offset-1 ring-[var(--ink)]" : ""
      }`}
      style={{ backgroundColor: bg }}
      title={name}
    >
      #{name}
    </span>
  );
}
