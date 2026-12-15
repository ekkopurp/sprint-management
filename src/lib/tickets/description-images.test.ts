import { describe, expect, it } from "vitest";
import {
  descriptionTextLength,
  imageAttachmentIds,
  replacePendingImage,
  stripPendingImages,
  takeEmbeddedDataImages,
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

  it("does not count a pasted screenshot toward the text length", () => {
    const html = `<p>Short note</p><img src="data:image/png;base64,${"A".repeat(30_000)}" alt="shot">`;
    expect(descriptionTextLength(html)).toBe("Short note".length);
  });

  it("lifts a pasted data-url image out of the description", () => {
    const html = `<p>See</p><img src="data:image/png;base64,YQ==" alt="shot">`;
    const taken = takeEmbeddedDataImages(html);
    expect(taken.images).toHaveLength(1);
    expect(taken.images[0]?.type).toBe("image/png");
    expect(taken.images[0]?.bytes).toEqual(new Uint8Array([97]));
    expect(taken.html).toContain(`data-pending-image="${taken.images[0]?.token}"`);
    expect(taken.html).not.toContain("base64");
    expect(descriptionTextLength(taken.html)).toBe("See".length);
  });
});
