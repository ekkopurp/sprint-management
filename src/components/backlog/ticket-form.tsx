"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { AssigneePicker } from "@/components/backlog/assignee-picker";
import { TagPicker } from "@/components/backlog/tag-picker";
import { SprintGroupPicker } from "@/components/sprint-groups/sprint-group-picker";
import { TicketDescription } from "@/components/backlog/ticket-description";
import { TicketImageLayout } from "@/components/backlog/ticket-image-layout";
import { TicketImageRail, imageFileProblem } from "@/components/backlog/ticket-image-rail";
import { RichTextEditor } from "@/components/intake/rich-text-editor";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { createTicketAction, renameTicketImageAction, updateTicketAction } from "@/lib/actions/ticket-actions";
import type { TicketAttachmentView } from "@/lib/actions/ticket-panel";
import { epicOptionLabel } from "@/lib/epics/rules";
import { imageAttachmentIds } from "@/lib/tickets/description-images";
import { sideGalleryImageCount } from "@/lib/tickets/image-rail";
import {
  imageNameProblem,
  labelImageMention,
  normalizeImageName,
  removeImageMentions,
  uniqueImageName,
} from "@/lib/tickets/image-mentions";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  TICKET_SIZES,
  TICKET_TYPES,
  TICKET_TYPE_LABELS,
  sizeLabel,
} from "@/lib/tickets/options";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/tickets/validate";
import type {
  ActionState,
  BacklogTicket,
  EpicOption,
  MemberRow,
  SprintGroupOption,
  SprintOption,
  TagOption,
} from "@/types/app";

type Props = {
  mode: "create" | "edit";
  workspaceSlug: string;
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags?: TagOption[];
  tagsUnavailable?: boolean;
  sprintGroups?: SprintGroupOption[];
  sprintGroupsUnavailable?: boolean;
  ticket?: BacklogTicket;
  /** Modal create flow: Save and Close / Save and Add Another. */
  variant?: "page" | "modal";
  onRequestClose?: () => void;
  /** Disambiguate field ids when multiple forms can mount. */
  formIdPrefix?: string;
  /** Edit starts as rendered text until "Edit Description". Create stays in the editor. */
  descriptionPresentation?: "editor" | "view-until-edit";
  /** Attachment images already stored on the ticket. */
  attachments?: TicketAttachmentView[];
  /** Right-hand image column. */
  showImageRail?: boolean;
  /** False while the image list is still loading. */
  imageGalleryReady?: boolean;
  /** Fill a near-fullscreen dialog instead of growing with the page. */
  fillHeight?: boolean;
  /** Rendered under the fields, still in the left column (comments). Not inside the form. */
  belowFields?: ReactNode;
  /** After a successful edit, so the caller can reload images. */
  onSaved?: () => void;
};

const labelClass = "text-sm font-medium text-[var(--ink)]";

export function TicketForm({
  mode,
  workspaceSlug,
  members,
  sprints,
  epics,
  tags = [],
  tagsUnavailable = false,
  sprintGroups = [],
  sprintGroupsUnavailable = false,
  ticket,
  variant = "page",
  onRequestClose,
  formIdPrefix,
  descriptionPresentation,
  attachments = [],
  showImageRail = false,
  imageGalleryReady = true,
  fillHeight = false,
  belowFields,
  onSaved,
}: Props) {
  const [state, action, pending] = useActionState(
    mode === "create" ? createTicketAction : updateTicketAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const saveModeRef = useRef<"close" | "another">("close");
  const [pickerKey, setPickerKey] = useState(0);
  const [descriptionHtml, setDescriptionHtml] = useState(ticket?.description ?? "");
  const [editingDescription, setEditingDescription] = useState(
    (descriptionPresentation ?? (mode === "create" ? "editor" : "view-until-edit")) === "editor",
  );
  const [pendingAttachments, setPendingAttachments] = useState<
    { token: string; file: File; url: string }[]
  >([]);
  const [nameOverrides, setNameOverrides] = useState<Record<string, string>>({});
  const [hoveredImageId, setHoveredImageId] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [inlineFiles, setInlineFiles] = useState<Map<string, File>>(() => new Map());
  const [appliedSave, setAppliedSave] = useState<ActionState>(null);
  const onSavedRef = useRef(onSaved);
  const prefix = formIdPrefix ?? `ticket-${mode}`;
  const id = (name: string) => `${prefix}-${name}`;

  if (state?.success && state !== appliedSave) {
    setAppliedSave(state);
    setPendingAttachments([]);
    setInlineFiles(new Map());
    if (mode === "edit") {
      if (state.description !== undefined) setDescriptionHtml(state.description ?? "");
      setEditingDescription(descriptionPresentation === "editor");
    } else {
      setDescriptionHtml("");
    }
  }

  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  // Keep what was typed when something goes wrong; clear / close only after a successful create.
  useEffect(() => {
    if (mode !== "create" || !state?.success) return;
    if (variant === "modal" && saveModeRef.current === "close") {
      onRequestClose?.();
      return;
    }
    formRef.current?.reset();
    setPickerKey((k) => k + 1);
  }, [mode, state, variant, onRequestClose]);

  useEffect(() => {
    if (mode !== "edit" || !state?.success) return;
    onSavedRef.current?.();
  }, [mode, state]);

  // Archived epics cannot be picked, except the one this ticket already has (kept as is).
  const epicChoices = epics.filter((e) => !e.archived || e.id === ticket?.epic_id);
  const sprintChoices = sprints.filter(
    (s) => s.status !== "completed" || s.id === ticket?.sprint_id,
  );

  const columnClass = fillHeight ? "min-h-0 overflow-y-auto" : "";
  const namedAttachments = attachments.map((file) => ({
    ...file,
    file_name: nameOverrides[file.id] ?? file.file_name,
  }));
  const inlineIds = new Set(imageAttachmentIds(descriptionHtml));
  const imageChoices = [
    ...namedAttachments
      .filter(
        (file) =>
          file.mime_type.startsWith("image/") && file.url && !inlineIds.has(file.id.toLowerCase()),
      )
      .map((file) => ({ id: file.id, name: file.file_name })),
    ...pendingAttachments.map((item) => ({ id: item.token, name: item.file.name })),
  ];
  const imageNames: Record<string, string> = {};
  for (const file of namedAttachments) {
    if (file.mime_type.startsWith("image/")) imageNames[file.id.toLowerCase()] = file.file_name;
  }
  for (const item of pendingAttachments) imageNames[item.token.toLowerCase()] = item.file.name;
  const activeHover = hoveredImageId
    ? (imageChoices.find((choice) => choice.id.toLowerCase() === hoveredImageId.toLowerCase())?.id ?? null)
    : null;

  async function renameImage(imageId: string, rawName: string, pending: boolean) {
    const name = normalizeImageName(rawName);
    const taken = [
      ...namedAttachments
        .filter((file) => file.mime_type.startsWith("image/") && file.id !== imageId)
        .map((file) => file.file_name),
      ...pendingAttachments.filter((item) => item.token !== imageId).map((item) => item.file.name),
    ];
    const problem = imageNameProblem(name, taken);
    if (problem) return problem;
    if (pending) {
      setPendingAttachments((current) =>
        current.map((item) => {
          if (item.token !== imageId || item.file.name === name) return item;
          return { ...item, file: new File([item.file], name, { type: item.file.type }) };
        }),
      );
      setDescriptionHtml((html) => labelImageMention(html, imageId, name));
      return null;
    }
    if (!ticket) return "Save the ticket before renaming this image.";
    const result = await renameTicketImageAction(workspaceSlug, ticket.id, imageId, name);
    if ("error" in result) return result.error;
    setNameOverrides((current) => ({ ...current, [imageId]: result.fileName }));
    setDescriptionHtml((html) => labelImageMention(html, imageId, result.fileName));
    return null;
  }

  const fields = (
    <div className={`flex min-h-0 flex-col gap-6 ${columnClass}`}>
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        for (const item of pendingAttachments) {
          data.append("attachment_tokens", item.token);
          data.append("attachments", item.file);
        }
        for (const [token, file] of inlineFiles) {
          data.append("inline_tokens", token);
          data.append("inline_images", file);
        }
        startTransition(() => action(data));
      }}
      className={`flex flex-col gap-4 ${fillHeight ? "min-h-0 overflow-y-auto pr-1" : ""}`}
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      {ticket ? <input type="hidden" name="ticket_id" value={ticket.id} /> : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("title")} className={labelClass}>
          Title
        </label>
        <input
          id={id("title")}
          name="title"
          required
          maxLength={TITLE_MAX}
          defaultValue={ticket?.title ?? ""}
          placeholder="Short summary of the work"
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={id("description")} className={labelClass}>
            Description <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          {!editingDescription ? (
            <button
              type="button"
              className={`${secondaryButtonClass} px-2 py-1 text-xs`}
              onClick={() => setEditingDescription(true)}
            >
              Edit Description
            </button>
          ) : null}
        </div>
        <input type="hidden" name="description" value={descriptionHtml} />
        {editingDescription ? (
          <RichTextEditor
            id={id("description")}
            value={descriptionHtml}
            onChange={setDescriptionHtml}
            describedBy={id("description-hint")}
            minHeightClass={mode === "create" ? "min-h-28" : "min-h-40"}
            imageChoices={showImageRail ? imageChoices : undefined}
            onImageHover={showImageRail ? setHoveredImageId : undefined}
            onImageFile={async (file) => {
              const problem = imageFileProblem(file);
              if (problem) {
                setImageError(problem);
                return null;
              }
              setImageError(null);
              const token = crypto.randomUUID();
              setInlineFiles((current) => {
                const next = new Map(current);
                next.set(token, file);
                return next;
              });
              return { src: URL.createObjectURL(file), token };
            }}
          />
        ) : (
          <div
            id={id("description")}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
          >
            <TicketDescription
              description={descriptionHtml}
              imageNames={imageNames}
              onImageHover={setHoveredImageId}
            />
          </div>
        )}
        {imageError ? (
          <p role="alert" className="text-sm text-red-700">
            {imageError}
          </p>
        ) : null}
        <p id={id("description-hint")} className="text-xs text-[var(--muted)]">
          Up to {DESCRIPTION_MAX.toLocaleString()} characters of text. Paste screenshots into the description; images do not count toward that limit.
          {showImageRail ? " Type @ to tag an image from the Images column." : ""}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("type")} className={labelClass}>
            Type
          </label>
          <select
            id={id("type")}
            name="ticket_type"
            defaultValue={ticket?.ticket_type ?? "task"}
            className={inputClass}
          >
            {TICKET_TYPES.map((type) => (
              <option key={type} value={type}>
                {TICKET_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("priority")} className={labelClass}>
            Priority
          </label>
          <select
            id={id("priority")}
            name="priority"
            defaultValue={ticket?.priority ?? "medium"}
            className={inputClass}
          >
            {TICKET_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {TICKET_PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("size")} className={labelClass}>
            Size
          </label>
          <select
            id={id("size")}
            name="size"
            defaultValue={ticket?.size ?? ""}
            className={inputClass}
          >
            <option value="">Not estimated</option>
            {TICKET_SIZES.map((size) => (
              <option key={size} value={size}>
                {sizeLabel(size)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={labelClass} id={id("assignees-label")}>
          Assignees <span className="font-normal text-[var(--muted)]">(optional)</span>
        </span>
        <AssigneePicker
          key={mode === "create" ? `create-${pickerKey}` : ticket?.id}
          members={members}
          selectedIds={ticket?.assignee_ids ?? []}
          labelledBy={id("assignees-label")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("sprint")} className={labelClass}>
            Sprint
          </label>
          <select
            id={id("sprint")}
            name="sprint_id"
            defaultValue={ticket?.sprint_id ?? ""}
            className={inputClass}
          >
            <option value="">Backlog (no sprint)</option>
            {sprintChoices.map((sprint) => (
              <option key={sprint.id} value={sprint.id}>
                {sprint.name} ({sprint.status})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id("epic")} className={labelClass}>
            Epic
          </label>
          <select
            id={id("epic")}
            name="epic_id"
            defaultValue={ticket?.epic_id ?? ""}
            className={inputClass}
          >
            <option value="">No epic</option>
            {epicChoices.map((epic) => (
              <option key={epic.id} value={epic.id}>
                {epicOptionLabel(epic)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={labelClass} id={id("sprint-group-label")}>
          Sprint Group
        </span>
        <div aria-labelledby={id("sprint-group-label")}>
          <SprintGroupPicker
            key={`${pickerKey}-groups`}
            groups={sprintGroups}
            selectedIds={ticket?.sprint_group_ids ?? []}
            unavailable={sprintGroupsUnavailable}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={labelClass} id={id("tags-label")}>
          Tags <span className="font-normal text-[var(--muted)]">(optional)</span>
        </span>
        <div aria-labelledby={id("tags-label")}>
          <TagPicker
            key={pickerKey}
            availableTags={tags}
            selectedTagIds={ticket?.tag_ids ?? []}
            unavailable={tagsUnavailable}
          />
        </div>
      </div>

      <FormMessage state={state} />
      {mode === "create" && variant === "modal" ? (
        <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
          <button
            type="submit"
            disabled={pending}
            className={primaryButtonClass}
            onClick={() => {
              saveModeRef.current = "close";
            }}
          >
            {pending ? "Saving…" : "Save and Close"}
          </button>
          <button
            type="submit"
            disabled={pending}
            className={secondaryButtonClass}
            onClick={() => {
              saveModeRef.current = "another";
            }}
          >
            {pending ? "Saving…" : "Save and Add Another"}
          </button>
        </div>
      ) : (
        <div>
          <button type="submit" disabled={pending} className={primaryButtonClass}>
            {pending
              ? "Saving…"
              : mode === "create"
                ? "Create ticket"
                : "Save changes"}
          </button>
        </div>
      )}
    </form>
    {belowFields}
    </div>
  );

  if (!showImageRail) return <div className="flex flex-col gap-6">{fields}</div>;

  return (
    <TicketImageLayout
      scopeId={ticket?.id ?? formIdPrefix ?? "create"}
      hasImages={sideGalleryImageCount(descriptionHtml, namedAttachments, pendingAttachments.length) > 0}
      galleryReady={imageGalleryReady}
      fillHeight={fillHeight}
      content={fields}
      rail={({ id, onHide }) => (
      <div className={columnClass}>
        <TicketImageRail
          descriptionHtml={descriptionHtml}
          attachments={namedAttachments}
          pendingFiles={pendingAttachments}
          canAdd
          panelId={id}
          onHide={onHide}
          highlightedId={activeHover}
          onRenameImage={renameImage}
          onAddFiles={(files) =>
            setPendingAttachments((current) => {
              const next = [...current];
              const taken = () => [
                ...namedAttachments
                  .filter((file) => file.mime_type.startsWith("image/"))
                  .map((file) => file.file_name),
                ...next.map((item) => item.file.name),
              ];
              for (const file of files) {
                if (next.length >= 8) break;
                const name = uniqueImageName(file.name || "image", taken());
                const renamed =
                  name === file.name ? file : new File([file], name, { type: file.type });
                next.push({
                  token: crypto.randomUUID(),
                  file: renamed,
                  url: URL.createObjectURL(renamed),
                });
              }
              return next;
            })
          }
          onRemovePending={(index) => {
            const removed = pendingAttachments[index];
            if (removed) {
              URL.revokeObjectURL(removed.url);
              setDescriptionHtml((html) => removeImageMentions(html, removed.token));
              if (hoveredImageId === removed.token) setHoveredImageId(null);
            }
            setPendingAttachments((current) => current.filter((_, item) => item !== index));
          }}
        />
      </div>
      )}
    />
  );
}
