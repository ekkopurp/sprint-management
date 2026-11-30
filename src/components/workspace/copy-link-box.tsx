"use client";

import { useState } from "react";
import { secondaryButtonClass, inputClass } from "@/components/ui/styles";

export function CopyLinkBox({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input
        readOnly
        value={link}
        aria-label="Invite link"
        onFocus={(e) => e.currentTarget.select()}
        className={`${inputClass} min-w-0 flex-1 font-mono text-xs`}
      />
      <button type="button" onClick={copy} className={secondaryButtonClass}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
