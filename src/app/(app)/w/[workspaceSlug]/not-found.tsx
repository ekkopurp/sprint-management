import Link from "next/link";
import { secondaryButtonClass } from "@/components/ui/styles";

export default function WorkspaceNotFound() {
  return (
    <main id="main-content" className="flex flex-col gap-4 py-4">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
        Workspace not found
      </h1>
      <p className="text-sm text-[var(--muted)]">
        This workspace does not exist, or you are not a member. Ask an admin for an invite, or
        pick another workspace from the switcher.
      </p>
      <div>
        <Link href="/home" className={secondaryButtonClass}>
          Back to home
        </Link>
      </div>
    </main>
  );
}
