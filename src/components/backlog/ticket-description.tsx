import { looksLikeHtml, sanitizeIntakeHtml } from "@/lib/intake/sanitize";

export function TicketDescription({ description }: { description: string | null }) {
  if (!description) {
    return <span className="text-[var(--muted)]">No description.</span>;
  }
  if (!looksLikeHtml(description)) {
    return <span className="whitespace-pre-wrap break-words">{description}</span>;
  }
  return (
    <div
      className="break-words text-[var(--ink)] [&_a]:underline [&_h2]:mt-2 [&_h2]:font-medium [&_h3]:mt-2 [&_h3]:font-medium [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
      dangerouslySetInnerHTML={{ __html: sanitizeIntakeHtml(description) }}
    />
  );
}
