"use client";

import { useEffect, useState, useRef, type ClipboardEvent, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { secondaryButtonClass } from "@/components/ui/styles";
import { filterPeopleByName } from "@/lib/comments/mentions";
import { filterImageChoices, mentionQueryBeforeCaret } from "@/lib/tickets/image-mentions";

const TOOLS: { label: string; command: string; value?: string }[] = [
  { label: "Heading", command: "formatBlock", value: "h2" },
  { label: "Bold", command: "bold" },
  { label: "Italic", command: "italic" },
  { label: "Underline", command: "underline" },
  { label: "Bullets", command: "insertUnorderedList" },
  { label: "Numbers", command: "insertOrderedList" },
];

export type InsertedImage = { src: string; token?: string };

export type ImageMentionChoice = { id: string; name: string };

type MentionMenu = { query: string; index: number; top: number; left: number };

function findMentionQuery(editor: HTMLElement): { query: string; range: Range } | null {
  const selection = window.getSelection();
  if (!selection || !selection.isCollapsed || selection.rangeCount === 0) return null;
  const anchor = selection.anchorNode;
  if (!anchor || !editor.contains(anchor) || anchor.nodeType !== Node.TEXT_NODE) return null;
  const text = anchor.textContent ?? "";
  const before = text.slice(0, selection.anchorOffset);
  const found = mentionQueryBeforeCaret(before);
  if (!found) return null;
  const range = document.createRange();
  range.setStart(anchor, found.at);
  range.setEnd(anchor, selection.anchorOffset);
  return { query: found.query, range };
}

function lockImageMentions(editor: HTMLElement) {
  for (const mention of editor.querySelectorAll("[data-image-mention], [data-user-mention]")) {
    if (mention instanceof HTMLElement) mention.contentEditable = "false";
  }
}

function mentionIdFromTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return target.closest("[data-image-mention]")?.getAttribute("data-image-mention") ?? null;
}

function clipboardImages(data: DataTransfer): File[] {
  const fromFiles = [...data.files].filter((file) => file.type.startsWith("image/"));
  if (fromFiles.length) return fromFiles;
  const fromItems: File[] = [];
  for (const item of data.items) {
    if (item.kind !== "file" || !item.type.startsWith("image/")) continue;
    const file = item.getAsFile();
    if (file) fromItems.push(file);
  }
  if (fromItems.length) return fromItems;
  return filesFromDataUrls(data.getData("text/html"));
}

function filesFromDataUrls(html: string): File[] {
  const files: File[] = [];
  const pattern = /data:image\/(png|jpeg|jpg|webp|gif);base64,([a-z0-9+/=\s]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    try {
      const binary = atob(match[2].replace(/\s/g, ""));
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const normalized = match[1].toLowerCase() === "jpg" ? "jpeg" : match[1].toLowerCase();
      const ext = normalized === "jpeg" ? "jpg" : normalized;
      files.push(
        new File([bytes], `pasted-image-${files.length + 1}.${ext}`, { type: `image/${normalized}` }),
      );
    } catch {
      // Skip a data URL that is not valid base64.
    }
  }
  return files;
}

/** Shrink a large screenshot so several images can be saved with one ticket. */
async function compressScreenshot(file: File): Promise<File> {
  if (file.type === "image/gif" || file.size < 1_500_000 || !file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 1920;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, "") || "pasted-image";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function RichTextEditor({
  id,
  value,
  onChange,
  describedBy,
  onImageFile,
  imageChoices,
  onImageHover,
  peopleChoices,
  minHeightClass = "min-h-40",
}: {
  id: string;
  value: string;
  onChange: (html: string) => void;
  describedBy?: string;
  /** When set, the toolbar can insert an image. The caller decides how the file is stored. */
  onImageFile?: (file: File) => Promise<InsertedImage | null>;
  /** Images that can be tagged with @. Omit to leave @ as ordinary text. */
  imageChoices?: ImageMentionChoice[];
  /** People that can be tagged with @. When set, @ searches these names instead of images. */
  peopleChoices?: ImageMentionChoice[];
  onImageHover?: (imageId: string | null) => void;
  minHeightClass?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<MentionMenu | null>(null);
  const menuId = `${id}-image-mentions`;
  const matches = menu
    ? peopleChoices
      ? filterPeopleByName(peopleChoices, menu.query)
      : imageChoices
        ? filterImageChoices(imageChoices, menu.query)
        : []
    : [];

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (node.innerHTML !== value) node.innerHTML = value;
    lockImageMentions(node);
  }, [value]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("scroll", close, true);
    return () => window.removeEventListener("scroll", close, true);
  }, [menu]);

  function run(command: string, commandValue?: string) {
    ref.current?.focus();
    document.execCommand(command, false, commandValue);
    onChange(ref.current?.innerHTML ?? "");
  }

  function addLink() {
    const href = window.prompt("Link address (https://…)");
    if (!href) return;
    run("createLink", href);
  }

  async function addImage(file: File) {
    if (!onImageFile) return;
    const prepared = await compressScreenshot(file);
    const placed = await onImageFile(prepared);
    const node = ref.current;
    if (!placed || !node) return;
    node.focus();
    const img = document.createElement("img");
    img.src = placed.src;
    img.alt = file.name.replace(/\.[^.]+$/, "").slice(0, 200);
    if (placed.token) img.dataset.pendingImage = placed.token;
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0 && node.contains(selection.anchorNode)) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(img);
      range.setStartAfter(img);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      node.appendChild(img);
    }
    onChange(node.innerHTML);
  }

  async function placeImages(files: File[]) {
    for (const file of files) {
      await addImage(file);
    }
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    if (!onImageFile) return;
    const images = clipboardImages(event.clipboardData);
    if (!images.length) return;
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    if (text.trim() && !/data:image\//i.test(text)) {
      ref.current?.focus();
      document.execCommand("insertText", false, text);
      onChange(ref.current?.innerHTML ?? "");
    }
    void placeImages(images);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (!onImageFile) return;
    const images = [...event.dataTransfer.files].filter((file) => file.type.startsWith("image/"));
    if (!images.length) return;
    event.preventDefault();
    void placeImages(images);
  }

  function syncMentionMenu() {
    const editor = ref.current;
    if (!editor || (!peopleChoices && !imageChoices)) {
      setMenu(null);
      return;
    }
    const found = findMentionQuery(editor);
    if (!found) {
      setMenu(null);
      return;
    }
    const rect = found.range.getBoundingClientRect();
    const below = rect.bottom + 4;
    const top = below + 220 > window.innerHeight ? Math.max(8, rect.top - 224) : below;
    setMenu((current) => ({
      query: found.query,
      index: current && current.query === found.query ? Math.min(current.index, 7) : 0,
      top,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 280)),
    }));
  }

  function insertImageMention(choice: ImageMentionChoice) {
    const editor = ref.current;
    if (!editor) return;
    editor.focus();
    const found = findMentionQuery(editor);
    const span = document.createElement("span");
    const person = peopleChoices?.some((item) => item.id === choice.id);
    if (person) span.dataset.userMention = choice.id;
    else span.dataset.imageMention = choice.id;
    span.contentEditable = "false";
    span.textContent = `@${choice.name}`;
    const space = document.createTextNode("\u00a0");
    if (found) {
      found.range.deleteContents();
      found.range.insertNode(space);
      space.before(span);
      const caret = document.createRange();
      caret.setStartAfter(space);
      caret.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(caret);
    } else {
      editor.append(span, space);
    }
    setMenu(null);
    onChange(editor.innerHTML);
  }

  function onEditorKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (menu && (peopleChoices || imageChoices)) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenu(null);
        return;
      }
      if (matches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        const delta = event.key === "ArrowDown" ? 1 : -1;
        setMenu((current) =>
          current
            ? { ...current, index: (current.index + delta + matches.length) % matches.length }
            : current,
        );
        return;
      }
      if (matches.length && (event.key === "Enter" || event.key === "Tab")) {
        event.preventDefault();
        const choice = matches[Math.min(menu.index, matches.length - 1)];
        if (choice) insertImageMention(choice);
        return;
      }
    }

    if (event.key !== "Backspace" || menu) return;
    const selection = window.getSelection();
    const editor = ref.current;
    if (!selection?.isCollapsed || !editor) return;
    const anchor = selection.anchorNode;
    const offset = selection.anchorOffset;
    let previous: Node | null = null;
    if (anchor?.nodeType === Node.TEXT_NODE && offset === 0) previous = anchor.previousSibling;
    else if (anchor instanceof HTMLElement && offset > 0) previous = anchor.childNodes[offset - 1] ?? null;
    if (
      !(previous instanceof HTMLElement) ||
      (!previous.dataset.imageMention && !previous.dataset.userMention)
    ) {
      return;
    }
    event.preventDefault();
    previous.remove();
    onChange(editor.innerHTML);
  }

  function onEditorMouseOver(event: MouseEvent<HTMLDivElement>) {
    const id = mentionIdFromTarget(event.target);
    if (id) onImageHover?.(id);
  }

  return (
    <div className="rounded-md border border-[var(--border)] bg-white">
      <div className="flex flex-wrap gap-1 border-b border-[var(--border)] p-2" role="toolbar" aria-label="Formatting">
        {TOOLS.map((tool) => (
          <button
            key={tool.label}
            type="button"
            className={`${secondaryButtonClass} px-2 py-1 text-xs`}
            onClick={() => run(tool.command, tool.value)}
          >
            {tool.label}
          </button>
        ))}
        <button
          type="button"
          className={`${secondaryButtonClass} px-2 py-1 text-xs`}
          onClick={addLink}
        >
          Link
        </button>
        {onImageFile ? (
          <>
            <button
              type="button"
              className={`${secondaryButtonClass} px-2 py-1 text-xs`}
              onClick={() => fileRef.current?.click()}
            >
              Image
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="sr-only"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                if (files.length) void placeImages(files);
              }}
            />
          </>
        ) : null}
      </div>
      <div
        id={id}
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-describedby={describedBy}
        aria-autocomplete={peopleChoices || imageChoices ? "list" : undefined}
        aria-controls={menu ? menuId : undefined}
        contentEditable
        suppressContentEditableWarning
        className={`break-words ${minHeightClass} px-3 py-2 text-sm text-[var(--ink)] outline-none [&_a]:break-all [&_img]:my-2 [&_img]:max-h-64 [&_img]:max-w-full [&_img]:rounded-md [&_[data-image-mention]]:rounded [&_[data-image-mention]]:bg-[var(--surface-2)] [&_[data-image-mention]]:px-1 [&_[data-image-mention]]:font-medium [&_[data-image-mention]]:text-[var(--accent)] [&_[data-user-mention]]:rounded [&_[data-user-mention]]:bg-teal-100 [&_[data-user-mention]]:px-1 [&_[data-user-mention]]:font-medium [&_[data-user-mention]]:text-teal-900 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5`}
        onInput={() => {
          onChange(ref.current?.innerHTML ?? "");
          syncMentionMenu();
        }}
        onKeyUp={(event) => {
          if (event.key === "Escape") return;
          syncMentionMenu();
        }}
        onKeyDown={onEditorKeyDown}
        onMouseUp={syncMentionMenu}
        onMouseOver={onEditorMouseOver}
        onPaste={onPaste}
        onDragOver={(event) => {
          if (!onImageFile) return;
          if ([...event.dataTransfer.items].some((item) => item.type.startsWith("image/"))) {
            event.preventDefault();
          }
        }}
        onDrop={onDrop}
      />
      {menu && (peopleChoices || imageChoices) && typeof document !== "undefined"
        ? createPortal(
            <ul
              id={menuId}
              role="listbox"
              aria-label={peopleChoices ? "People you can tag" : "Uploaded images"}
              className="fixed z-[70] max-h-56 w-64 overflow-auto rounded-md border border-[var(--border)] bg-white py-1 shadow-lg"
              style={{ top: menu.top, left: menu.left }}
            >
              {matches.length === 0 ? (
                <li className="px-3 py-2 text-sm text-[var(--muted)]">
                  {peopleChoices
                    ? peopleChoices.length === 0
                      ? "Nobody else is in this workspace yet."
                      : `No name starts with “${menu.query}”.`
                    : !imageChoices || imageChoices.length === 0
                      ? "Add an image in the Images column, then type @ to tag it."
                      : `No image name matches “${menu.query}”.`}
                </li>
              ) : (
                matches.map((choice, index) => {
                  const active = index === Math.min(menu.index, matches.length - 1);
                  return (
                    <li key={choice.id} role="presentation">
                      <button
                        type="button"
                        role="option"
                        id={`${menuId}-${index}`}
                        aria-selected={active}
                        className={`block w-full px-3 py-1.5 text-left text-sm ${active ? "bg-[var(--surface-2)] text-[var(--ink)]" : "text-[var(--ink)]"}`}
                        onMouseEnter={() =>
                          setMenu((current) => (current ? { ...current, index } : current))
                        }
                        onMouseDown={(event) => {
                          event.preventDefault();
                          insertImageMention(choice);
                        }}
                      >
                        {choice.name}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}
