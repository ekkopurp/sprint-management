import Link from "next/link";
import { secondaryButtonClass } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-full w-full max-w-lg flex-1 flex-col justify-center gap-4 px-4 py-16"
    >
      <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
        Page not found
      </h1>
      <p className="text-sm text-[var(--muted)]">
        That link does not match a page you can open. It may be a typo, or you may not be a
        member of that workspace.
      </p>
      <div>
        <Link href="/home" className={secondaryButtonClass}>
          Go home
        </Link>
      </div>
    </main>
  );
}
