"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

/** Near-full-screen dialog with dimmed backdrop. Escape / backdrop click closes. */
export function ModalShell({
  open,
  title,
  onClose,
  children,
  size = "default",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** `screen` leaves only a small margin so the dialog covers almost the whole viewport. */
  size?: "default" | "screen";
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-stretch justify-center p-3 sm:p-6">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 bg-[var(--ink)]/45"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative z-10 flex w-full flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-white shadow-xl outline-none ${
          size === "screen" ? "h-[calc(100dvh-1.5rem)] max-w-none" : "max-h-full max-w-6xl"
        }`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 sm:px-5">
          <h2 id={titleId} className="text-base font-semibold text-[var(--ink)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-sm text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            Close
          </button>
        </header>
        <div
          className={`min-h-0 flex-1 px-4 py-4 sm:px-5 ${
            size === "screen" ? "overflow-hidden" : "overflow-y-auto"
          }`}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
