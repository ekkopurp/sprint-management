import { describe, expect, it } from "vitest";
import { authorizeCronRequest } from "@/lib/cron/auth";

describe("authorizeCronRequest", () => {
  it("rejects when the secret is missing", () => {
    expect(authorizeCronRequest("Bearer abc", undefined)).toEqual({
      ok: false,
      status: 503,
      error: "CRON_SECRET is not configured.",
    });
    expect(authorizeCronRequest("Bearer abc", "")).toEqual({
      ok: false,
      status: 503,
      error: "CRON_SECRET is not configured.",
    });
  });

  it("rejects a missing or wrong Authorization header", () => {
    expect(authorizeCronRequest(null, "secret")).toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });
    expect(authorizeCronRequest("Bearer wrong", "secret")).toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });
    expect(authorizeCronRequest("secret", "secret")).toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });
  });

  it("accepts Bearer matching the configured secret", () => {
    expect(authorizeCronRequest("Bearer secret", "secret")).toEqual({ ok: true });
  });
});
