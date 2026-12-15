"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm({
  nextPath = "/home",
  linkError = false,
}: {
  nextPath?: string;
  linkError?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  const loginHref =
    nextPath === "/home" ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSent(false);
    setPending(true);

    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const resetNext = `/reset-password?next=${encodeURIComponent(nextPath)}`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(resetNext)}`,
        },
      );

      if (resetError) {
        setError(resetError.message);
        setPending(false);
        return;
      }

      setSent(true);
      setPending(false);
    } catch (err) {
      console.error("Password reset email failed", err);
      const detail = err instanceof Error ? err.message : String(err);
      setError(
        detail
          ? `Could not send the reset email: ${detail}`
          : "Could not send the reset email. Check that Supabase env vars are set.",
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <p className="text-sm text-[var(--muted)]">
        Enter the email on your account. We will send a link to choose a new
        password. Open that link in this same browser.
      </p>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm font-medium text-[var(--ink)]">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none ring-[var(--accent)] focus:ring-2"
        />
      </div>

      {linkError ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          That reset link is invalid or has expired. Enter your email to get a
          new one.
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}

      {sent ? (
        <p
          role="status"
          className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--ink)]"
        >
          If an account exists for that email, a reset link is on its way.
          Check spam if it does not arrive in a few minutes, then open the link
          in this browser.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="mt-1 rounded-md bg-[var(--accent)] px-3 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send reset link"}
      </button>

      <p className="text-center text-sm text-[var(--muted)]">
        <Link
          href={loginHref}
          className="font-medium text-[var(--accent)] underline-offset-2 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
