import type { ActionState } from "@/types/app";

export function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      {state.error ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p
          role="status"
          className="w-full rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900"
        >
          {state.success}
        </p>
      ) : null}
      {state.warning ? (
        <p
          role="status"
          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
        >
          {state.warning}
        </p>
      ) : null}
    </div>
  );
}
