"use client";

import { useEffect, useRef, type ClipboardEvent, type DragEvent } from "react";
import { secondaryButtonClass } from "@/components/ui/styles";

const TOOLS: { label: string; command: string; value?: string }[] = [
  { label: "Heading", command: "formatBlock", value: "h2" },
  { label: "Bold", command: "bold" },
  { label: "Italic", command: "italic" },
  { label: "Underline", command: "underline" },
  { label: "Bullets", command: "insertUnorderedList" },
  { label: "Numbers", command: "insertOrderedList" },
];

export type InsertedImage = { src: string; token?: string };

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
  minHeightClass = "min-h-40",
}: {
  id: string;
  value: string;
  onChange: (html: string) => void;
  describedBy?: string;
  /** When set, the toolbar can insert an image. The caller decides how the file is stored. */
  onImageFile?: (file: File) => Promise<InsertedImage | null>;
  minHeightClass?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (node.innerHTML !== value) node.innerHTML = value;
  }, [value]);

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

  return (
    <div className="rounded-md border border-[var(--border)] bg-white">
      <div className="flex flex-wrap gap-1 border-b border-[var(--border)] p-2" role="toolbar" aria-label="Description formatting">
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
        contentEditable
        suppressContentEditableWarning
        className={`${minHeightClass} px-3 py-2 text-sm text-[var(--ink)] outline-none [&_img]:my-2 [&_img]:max-h-64 [&_img]:max-w-full [&_img]:rounded-md [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5`}
        onInput={() => onChange(ref.current?.innerHTML ?? "")}
        onPaste={onPaste}
        onDragOver={(event) => {
          if (!onImageFile) return;
          if ([...event.dataTransfer.items].some((item) => item.type.startsWith("image/"))) {
            event.preventDefault();
          }
        }}
        onDrop={onDrop}
      />
    </div>
  );
}
