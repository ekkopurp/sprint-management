"use client";

import { startTransition, useActionState, useState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { completeSprintAction } from "@/lib/actions/sprint-actions";
import type { SprintStatus } from "@/types/database";

type Choice = "backlog" | "sprint" | "leave" | "";

const SHOWN_TICKETS = 8;

/**
 * "Complete sprint" prompt. When tickets are unfinished the person must pick what happens
 * to them: nothing is chosen for them and nothing moves unless they say so.
 */
export function CompleteSprintPanel({
  workspaceSlug,
  sprintId,
  sprintName,
  unfinished,
  otherSprints,
}: {
  workspaceSlug: string;
  sprintId: string;
  sprintName: string;
  unfinished: { id: string; number: number; title: string }[];
  otherSprints: { id: string; name: string; status: SprintStatus }[];
}) {
  const [state, action, pending] = useActionState(completeSprintAction, null);
  const [choice, setChoice] = useState<Choice>("");
  const [target, setTarget] = useState("");

  const hasUnfinished = unfinished.length > 0;
  const ready = !hasUnfinished || choice === "backlog" || choice === "leave" || (choice === "sprint" && target !== "");

  return (
    <details className="rounded-md border border-[var(--border)] bg-white">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-[var(--ink)]">
        Complete sprint
      </summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => action(data));
        }}
        className="flex flex-col gap-3 border-t border-[var(--border)] p-3"
      >
        <input type="hidden" name="workspace_slug" value={workspaceSlug} />
        <input type="hidden" name="sprint_id" value={sprintId} />
        <input type="hidden" name="unfinished_count" value={unfinished.length} />

        {hasUnfinished ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm text-[var(--ink)]">
              <strong>
                {unfinished.length} unfinished {unfinished.length === 1 ? "ticket" : "tickets"}
              </strong>{" "}
              in {sprintName}. Nothing moves unless you choose below.
            </legend>
            <ul className="list-disc pl-5 text-sm text-[var(--muted)]">
              {unfinished.slice(0, SHOWN_TICKETS).map((ticket) => (
                <li key={ticket.id}>
                  #{ticket.number} {ticket.title}
                </li>
              ))}
              {unfinished.length > SHOWN_TICKETS ? (
                <li>and {unfinished.length - SHOWN_TICKETS} more</li>
              ) : null}
            </ul>

            <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
              <input
                type="radio"
                name="unfinished"
                value="backlog"
                checked={choice === "backlog"}
                onChange={() => setChoice("backlog")}
                className="mt-1"
              />
              <span>Move them back to the backlog</span>
            </label>

            <div className="flex flex-col gap-2">
              <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
                <input
                  type="radio"
                  name="unfinished"
                  value="sprint"
                  checked={choice === "sprint"}
                  disabled={otherSprints.length === 0}
                  onChange={() => setChoice("sprint")}
                  className="mt-1"
                />
                <span>
                  Move them to another sprint
                  {otherSprints.length === 0 ? (
                    <span className="block text-xs text-[var(--muted)]">
                      There is no other planned or active sprint yet.
                    </span>
                  ) : null}
                </span>
              </label>
              {choice === "sprint" ? (
                <select
                  name="target_sprint_id"
                  aria-label="Sprint to move the unfinished tickets to"
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                  className={`${inputClass} ml-6 max-w-xs`}
                >
                  <option value="">Choose a sprint…</option>
                  {otherSprints.map((sprint) => (
                    <option key={sprint.id} value={sprint.id}>
                      {sprint.name} ({sprint.status})
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
              <input
                type="radio"
                name="unfinished"
                value="leave"
                checked={choice === "leave"}
                onChange={() => setChoice("leave")}
                className="mt-1"
              />
              <span>Leave them in this sprint (they stay on its read-only board)</span>
            </label>
          </fieldset>
        ) : (
          <p className="text-sm text-[var(--ink)]">
            Every ticket in {sprintName} is finished. Complete the sprint?
          </p>
        )}

        <FormMessage state={state} />
        <div>
          <button type="submit" disabled={pending || !ready} className={primaryButtonClass}>
            {pending ? "Completing…" : "Complete sprint"}
          </button>
        </div>
      </form>
    </details>
  );
}
