import type { ActionState } from "@/types/app";

export function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error) {
    return (
      <p
        role="alert"
        className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
      >
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <p
        role="status"
        className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900"
      >
        {state.success}
      </p>
    );
  }
  return null;
}
