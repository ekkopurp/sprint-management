import Link from "next/link";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";

/** Friendly error panel for route `error.tsx` boundaries and rare hard failures. */
export function ErrorPanel({
  title = "Something went wrong",
  message = "Please try again. If it keeps happening, refresh the page or go home.",
  onRetry,
  homeHref = "/home",
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  homeHref?: string;
}) {
  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-lg flex-col gap-4 rounded-lg border border-red-200 bg-red-50 p-6"
    >
      <div>
        <h1 className="text-lg font-semibold text-red-950">{title}</h1>
        <p className="mt-2 text-sm text-red-900">{message}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {onRetry ? (
          <button type="button" onClick={onRetry} className={primaryButtonClass}>
            Try again
          </button>
        ) : null}
        <Link href={homeHref} className={secondaryButtonClass}>
          Go home
        </Link>
      </div>
    </div>
  );
}
