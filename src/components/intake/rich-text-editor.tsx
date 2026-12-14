"use client";

import { useEffect, useRef } from "react";
import { secondaryButtonClass } from "@/components/ui/styles";

const TOOLS: { label: string; command: string; value?: string }[] = [
  { label: "Heading", command: "formatBlock", value: "h2" },
  { label: "Bold", command: "bold" },
  { label: "Italic", command: "italic" },
  { label: "Bullets", command: "insertUnorderedList" },
  { label: "Numbers", command: "insertOrderedList" },
];

export function RichTextEditor({
  id,
  value,
  onChange,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (html: string) => void;
  describedBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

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
      </div>
      <div
        id={id}
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-describedby={describedBy}
        contentEditable
        suppressContentEditableWarning
        className="min-h-40 px-3 py-2 text-sm text-[var(--ink)] outline-none"
        onInput={() => onChange(ref.current?.innerHTML ?? "")}
      />
    </div>
  );
}
