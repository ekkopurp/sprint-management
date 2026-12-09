"use client";

import { useId, useMemo, useRef, useState } from "react";
import { TagChip } from "@/components/backlog/badges";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import {
  MAX_TAGS_PER_TICKET,
  TAG_COLORS,
  TAG_NAME_MAX,
  nextTagColor,
  type TagColor,
} from "@/lib/tickets/tags";
import type { TagOption } from "@/types/app";

type DraftTag = { key: string; name: string; color: TagColor };

/**
 * Selected chips + available chips. New tags get a palette color (auto or picked)
 * and stay in the available list for this form session (and for later tickets after save).
 */
export function TagPicker({
  availableTags,
  selectedTagIds = [],
  unavailable = false,
}: {
  availableTags: TagOption[];
  selectedTagIds?: string[];
  unavailable?: boolean;
}) {
  const baseId = useId();
  const draftSeq = useRef(0);
  const [selectedIds, setSelectedIds] = useState<string[]>(selectedTagIds);
  const [drafts, setDrafts] = useState<DraftTag[]>([]);
  const [selectedDraftKeys, setSelectedDraftKeys] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<TagColor>(() =>
    nextTagColor(availableTags.length),
  );
  const [error, setError] = useState<string | null>(null);

  const serverNames = useMemo(
    () => new Set(availableTags.map((t) => t.name.toLowerCase())),
    [availableTags],
  );
  // Local drafts that are not yet on the server (still show in Available after deselect).
  const liveDrafts = drafts.filter((d) => !serverNames.has(d.name.toLowerCase()));
  const catalogById = useMemo(
    () => new Map(availableTags.map((t) => [t.id, t])),
    [availableTags],
  );

  const available = availableTags.filter((t) => !selectedIds.includes(t.id));
  const selected = selectedIds
    .map((id) => catalogById.get(id))
    .filter((t): t is TagOption => Boolean(t));
  const selectedDrafts = liveDrafts.filter((d) => selectedDraftKeys.includes(d.key));
  const availableDrafts = liveDrafts.filter((d) => !selectedDraftKeys.includes(d.key));
  const selectedCount = selectedIds.length + selectedDrafts.length;

  function toggleExisting(id: string) {
    setError(null);
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length + selectedDraftKeys.length >= MAX_TAGS_PER_TICKET) {
        setError(`A ticket can have at most ${MAX_TAGS_PER_TICKET} tags.`);
        return prev;
      }
      return [...prev, id];
    });
  }

  function toggleDraft(key: string) {
    setError(null);
    setSelectedDraftKeys((prev) => {
      if (prev.includes(key)) return prev.filter((x) => x !== key);
      if (selectedIds.length + prev.length >= MAX_TAGS_PER_TICKET) {
        setError(`A ticket can have at most ${MAX_TAGS_PER_TICKET} tags.`);
        return prev;
      }
      return [...prev, key];
    });
  }

  function addNewTag() {
    const name = newName.trim().replace(/^#+/, "").trim().replace(/\s+/g, " ");
    if (!name) {
      setError("Give the tag a name.");
      return;
    }
    if (name.length > TAG_NAME_MAX) {
      setError(`Tags can be at most ${TAG_NAME_MAX} characters.`);
      return;
    }
    const key = name.toLowerCase();
    const existing = availableTags.find((t) => t.name.toLowerCase() === key);
    if (existing) {
      if (!selectedIds.includes(existing.id)) toggleExisting(existing.id);
      setNewName("");
      setAdding(false);
      setError(null);
      return;
    }
    const existingDraft = liveDrafts.find((d) => d.name.toLowerCase() === key);
    if (existingDraft) {
      if (!selectedDraftKeys.includes(existingDraft.key)) toggleDraft(existingDraft.key);
      setNewName("");
      setAdding(false);
      setError(null);
      return;
    }
    if (selectedCount >= MAX_TAGS_PER_TICKET) {
      setError(`A ticket can have at most ${MAX_TAGS_PER_TICKET} tags.`);
      return;
    }
    draftSeq.current += 1;
    const draft: DraftTag = {
      key: `draft-${key}-${draftSeq.current}`,
      name,
      color: newColor,
    };
    setDrafts((prev) => [...prev, draft]);
    setSelectedDraftKeys((prev) => [...prev, draft.key]);
    setNewName("");
    setNewColor(nextTagColor(availableTags.length + liveDrafts.length + 1));
    setAdding(false);
    setError(null);
  }

  if (unavailable) {
    return (
      <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        Tags are unavailable until the colored-tags migration is applied. You can still save the
        ticket.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name="tags_mode" value="chips" />
      {selectedIds.map((id) => (
        <input key={`sel-${id}`} type="hidden" name="tag_ids" value={id} />
      ))}
      {selectedDrafts.map((draft) => (
        <input
          key={`draft-name-${draft.key}`}
          type="hidden"
          name="new_tag_names"
          value={draft.name}
        />
      ))}
      {selectedDrafts.map((draft) => (
        <input
          key={`draft-color-${draft.key}`}
          type="hidden"
          name="new_tag_colors"
          value={draft.color}
        />
      ))}

      <div>
        <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
          Selected
        </p>
        <div className="flex min-h-9 flex-wrap gap-1.5">
          {selected.length === 0 && selectedDrafts.length === 0 ? (
            <span className="text-sm text-[var(--muted)]">No tags yet — pick or add one.</span>
          ) : null}
          {selected.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => toggleExisting(tag.id)}
              className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
              title="Remove tag"
            >
              <TagChip name={tag.name} color={tag.color} selected />
            </button>
          ))}
          {selectedDrafts.map((draft) => (
            <button
              key={draft.key}
              type="button"
              onClick={() => toggleDraft(draft.key)}
              className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
              title="Remove tag"
            >
              <TagChip name={draft.name} color={draft.color} selected />
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
          Available
        </p>
        <div className="flex flex-wrap gap-1.5">
          {available.length === 0 && availableDrafts.length === 0 ? (
            <span className="text-sm text-[var(--muted)]">No other tags in this workspace yet.</span>
          ) : null}
          {available.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => toggleExisting(tag.id)}
              className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
              title="Add tag"
            >
              <TagChip name={tag.name} color={tag.color} />
            </button>
          ))}
          {availableDrafts.map((draft) => (
            <button
              key={draft.key}
              type="button"
              onClick={() => toggleDraft(draft.key)}
              className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
              title="Add tag"
            >
              <TagChip name={draft.name} color={draft.color} />
            </button>
          ))}
        </div>
      </div>

      {adding ? (
        <div className="flex flex-col gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
          <label htmlFor={`${baseId}-name`} className="text-sm font-medium text-[var(--ink)]">
            New tag name
          </label>
          <input
            id={`${baseId}-name`}
            value={newName}
            maxLength={TAG_NAME_MAX}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addNewTag();
              }
            }}
            placeholder="frontend"
            className={inputClass}
          />
          <p className="text-xs font-medium text-[var(--ink)]">Colour</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tag colour">
            {TAG_COLORS.map((color) => (
              <button
                key={color.value}
                type="button"
                role="radio"
                aria-checked={newColor === color.value}
                aria-label={color.label}
                title={color.label}
                onClick={() => setNewColor(color.value)}
                className={`h-7 w-7 rounded-full border-2 ${
                  newColor === color.value
                    ? "border-[var(--ink)]"
                    : "border-transparent"
                }`}
                style={{ backgroundColor: color.value }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButtonClass} onClick={addNewTag}>
              Add tag
            </button>
            <button
              type="button"
              className="text-sm text-[var(--muted)] hover:text-[var(--ink)]"
              onClick={() => {
                setAdding(false);
                setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="self-start text-sm font-medium text-[var(--accent)] hover:underline"
          onClick={() => setAdding(true)}
        >
          + New tag
        </button>
      )}

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
