import { describe, expect, it } from "vitest";
import { sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import {
  applyImageMentionLabels,
  bringImageToFront,
  filterImageChoices,
  imageNameProblem,
  labelImageMention,
  mentionQueryBeforeCaret,
  removeImageMentions,
  retargetImageMention,
  uniqueImageName,
} from "@/lib/tickets/image-mentions";

const SHOT = "123e4567-e89b-42d3-a456-426614174000";
const SAVED = "123e4567-e89b-42d3-a456-426614174001";

describe("image mentions", () => {
  it("reads an @ query without treating an email as a mention", () => {
    expect(mentionQueryBeforeCaret("See @log")).toEqual({ query: "log", at: 4 });
    expect(mentionQueryBeforeCaret("mail erin@acme.com")).toBeNull();
    expect(mentionQueryBeforeCaret("Start @")).toEqual({ query: "", at: 6 });
  });

  it("filters image names and keeps the list short", () => {
    const choices = [
      { id: "1", name: "login-error.png" },
      { id: "2", name: "empty-state.png" },
      { id: "3", name: "Login help.png" },
    ];
    expect(filterImageChoices(choices, "login").map((choice) => choice.id)).toEqual(["1", "3"]);
    expect(filterImageChoices(choices, "").length).toBe(3);
  });

  it("rejects duplicate names and invents a unique upload name", () => {
    expect(imageNameProblem("Home.png", ["home.png"])).toMatch(/already has that name/);
    expect(imageNameProblem("ok.png", ["other.png"])).toBeNull();
    expect(uniqueImageName("home.png", ["Home.png", "home-2.png"])).toBe("home-3.png");
  });

  it("moves the hovered image to the front", () => {
    const images = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(bringImageToFront(images, "c").map((image) => image.id)).toEqual(["c", "a", "b"]);
    expect(bringImageToFront(images, null).map((image) => image.id)).toEqual(["a", "b", "c"]);
    expect(bringImageToFront(images, "missing").map((image) => image.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps a safe image tag through sanitizing and renames it in place", () => {
    const raw = `<p>See <span data-image-mention="${SHOT}" onclick="alert(1)">@old.png</span></p>`;
    const safe = sanitizeIntakeHtml(raw);
    expect(safe).toContain(`data-image-mention="${SHOT}"`);
    expect(safe).toContain("@old.png");
    expect(safe).not.toContain("onclick");
    const renamed = labelImageMention(safe, SHOT, "login <error>.png");
    expect(renamed).toContain("@login &lt;error&gt;.png");
    expect(applyImageMentionLabels(renamed, { [SHOT]: "login <error>.png" })).toContain(
      "@login &lt;error&gt;.png",
    );
  });

  it("drops image tags that are not real ids and retargets a pending upload", () => {
    const html = sanitizeIntakeHtml(
      `<span data-image-mention="not-an-id" onmouseover="alert(1)">@x</span><span data-image-mention="${SHOT}">@shot.png</span>`,
    );
    expect(html).not.toContain("onmouseover");
    expect(html).not.toContain("not-an-id");
    expect(html).toContain("@x");
    const saved = retargetImageMention(html, SHOT, SAVED);
    expect(saved).toContain(`data-image-mention="${SAVED}"`);
    expect(saved).not.toContain(SHOT);
    expect(removeImageMentions(saved, SAVED)).not.toContain("data-image-mention");
  });
});
