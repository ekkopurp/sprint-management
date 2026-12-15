"use client";

import { useEffect, useRef } from "react";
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
    const placed = await onImageFile(file);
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
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void addImage(file);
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
      />
    </div>
  );
}
