import { AppHeader } from "@/components/layout/app-header";

/**
 * Authenticated shell. Route protection lives in src/proxy.ts.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-[var(--surface)]">
      <AppHeader />
      <div
        id="main-content"
        tabIndex={-1}
        className="flex w-full min-w-0 flex-1 flex-col px-3 py-6 outline-none sm:px-4 lg:px-5"
      >
        {children}
      </div>
    </div>
  );
}
