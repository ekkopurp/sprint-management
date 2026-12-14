import { describe, expect, it } from "vitest";
import { formatSprintRange } from "@/lib/format";

describe("formatSprintRange", () => {
  it("formats a start and end as month/day/year", () => {
    expect(formatSprintRange("2026-12-10", "2026-12-23")).toBe("12/10/26 - 12/23/26");
  });

  it("describes a single bound and a missing range", () => {
    expect(formatSprintRange("2026-12-10", null)).toBe("Starts 12/10/26");
    expect(formatSprintRange(null, "2026-12-23")).toBe("Ends 12/23/26");
    expect(formatSprintRange(null, null)).toBe("No dates");
  });
});
