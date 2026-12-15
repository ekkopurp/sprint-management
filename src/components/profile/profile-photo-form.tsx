"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { AvatarChip } from "@/components/ui/avatar-chip";
import { FormMessage } from "@/components/ui/form-message";
import { dangerButtonClass, primaryButtonClass } from "@/components/ui/styles";
import {
  removeProfilePhotoAction,
  uploadProfilePhotoAction,
} from "@/lib/actions/profile-actions";
import { profilePhotoError } from "@/lib/profile/photo";
import type { ActionState } from "@/types/app";

export function ProfilePhotoForm({
  userId,
  email,
  displayName,
  avatarUrl,
}: {
  userId: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
}) {
  const [uploadState, uploadAction, uploadPending] = useActionState(
    uploadProfilePhotoAction,
    null as ActionState,
  );
  const [removeState, removeAction, removePending] = useActionState(
    removeProfilePhotoAction,
    null as ActionState,
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const versionRef = useRef<HTMLInputElement>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    if (uploadState?.success && fileRef.current) fileRef.current.value = "";
  }, [uploadState?.success]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (versionRef.current) versionRef.current.value = String(Date.now());
    const selected = fileRef.current?.files?.[0];
    if (!selected) return;
    const problem = profilePhotoError(selected);
    if (!problem) {
      setClientError(null);
      return;
    }
    event.preventDefault();
    setClientError(problem);
  }

  const person = {
    user_id: userId,
    email,
    display_name: displayName,
    avatar_url: avatarUrl,
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <AvatarChip person={person} size="md" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-[var(--ink)]">
            {displayName || email}
          </p>
          <p className="text-xs text-[var(--muted)]">
            {avatarUrl
              ? "Shown on assignee chips wherever you are assigned."
              : "No photo yet — chips show your initials until you upload one."}
          </p>
        </div>
      </div>

      <form action={uploadAction} onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <input ref={versionRef} type="hidden" name="version" defaultValue="1" />
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm text-[var(--ink)]">
          <span className="text-xs text-[var(--muted)]">Photo (JPEG, PNG, WebP, or GIF · max 2 MB)</span>
          <input
            ref={fileRef}
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp,image/gif"
            required
            className="block w-full text-sm text-[var(--ink)] file:mr-3 file:rounded-md file:border file:border-[var(--border)] file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium"
          />
        </label>
        <button type="submit" disabled={uploadPending} className={primaryButtonClass}>
          {uploadPending ? "Uploading…" : avatarUrl ? "Change photo" : "Upload photo"}
        </button>
      </form>
      <FormMessage state={clientError ? { error: clientError } : uploadState} />

      {avatarUrl ? (
        <form action={removeAction}>
          <button type="submit" disabled={removePending} className={dangerButtonClass}>
            {removePending ? "Removing…" : "Remove photo"}
          </button>
          <FormMessage state={removeState} />
        </form>
      ) : null}
    </div>
  );
}
