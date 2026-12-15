import { describe, expect, it } from "vitest";
import {
  imageAttachmentIds,
  replacePendingImage,
  stripPendingImages,
} from "@/lib/tickets/description-images";

const TOKEN = "123e4567-e89b-42d3-a456-426614174000";
const ATTACHMENT = "123e4567-e89b-42d3-a456-426614174001";

describe("description images", () => {
  it("swaps a pending image for a stable app url", () => {
    const html = `<p>See</p><img src="blob:http://local/x" data-pending-image="${TOKEN}" alt="">`;
    const next = replacePendingImage(html, TOKEN, ATTACHMENT);
    expect(next).toContain(`src="/api/ticket-images/${ATTACHMENT}"`);
    expect(next).not.toContain("blob:");
    expect(imageAttachmentIds(next)).toEqual([ATTACHMENT]);
  });

  it("removes images that were not uploaded", () => {
    const html = `<p>Keep</p><img src="blob:http://local/x" data-pending-image="${TOKEN}">`;
    expect(stripPendingImages(html)).toBe("<p>Keep</p>");
  });
});
