import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HideImagesButton, TicketImageLayout } from "@/components/backlog/ticket-image-layout";
import { sideGalleryImageCount } from "@/lib/tickets/image-rail";

const IMAGE = "123e4567-e89b-42d3-a456-426614174001";

describe("side gallery images", () => {
  it("counts an uploaded image that is not already in the description", () => {
    expect(
      sideGalleryImageCount("", [{ id: IMAGE, mime_type: "image/png", url: "/api/ticket-images/" + IMAGE }], 0),
    ).toBe(1);
  });

  it("stays closed when the only image is inside the description", () => {
    const html = `<p>See</p><img src="/api/ticket-images/${IMAGE}" alt="">`;
    expect(
      sideGalleryImageCount(html, [{ id: IMAGE, mime_type: "image/png", url: `/api/ticket-images/${IMAGE}` }], 0),
    ).toBe(0);
  });

  it("ignores files that are not images", () => {
    expect(
      sideGalleryImageCount("", [{ id: IMAGE, mime_type: "application/pdf", url: "/files/a.pdf" }], 0),
    ).toBe(0);
  });

  it("counts images the person has added but not saved yet", () => {
    expect(sideGalleryImageCount("", [], 2)).toBe(2);
  });
});

describe("ticket image column", () => {
  it("gives images 35 percent and the ticket the rest when images exist", () => {
    const html = renderToStaticMarkup(
      createElement(TicketImageLayout, {
        scopeId: "ticket-1",
        hasImages: true,
        content: createElement("p", null, "Ticket body"),
        rail: ({ id, onHide }) =>
          createElement(
            "div",
            null,
            createElement(HideImagesButton, { panelId: id, onHide }),
            createElement("p", null, "Gallery"),
          ),
      }),
    );
    expect(html).toContain("lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]");
    expect(html).toContain("Ticket body");
    expect(html).toContain("Gallery");
    expect(html).toContain("Hide");
  });

  it("hides the image column when the ticket has no gallery images", () => {
    const html = renderToStaticMarkup(
      createElement(TicketImageLayout, {
        scopeId: "ticket-2",
        hasImages: false,
        content: createElement("p", null, "Ticket body"),
        rail: () => createElement("p", null, "Gallery"),
      }),
    );
    expect(html).toContain("lg:grid-cols-[minmax(0,1fr)_2.75rem]");
    expect(html).toContain("Ticket body");
    expect(html).not.toContain("Gallery");
    expect(html).toContain(">Images<");
  });

  it("keeps the ticket full width until the image list is known", () => {
    const html = renderToStaticMarkup(
      createElement(TicketImageLayout, {
        scopeId: "ticket-3",
        hasImages: false,
        galleryReady: false,
        content: createElement("p", null, "Ticket body"),
        rail: () => createElement("p", null, "Gallery"),
      }),
    );
    expect(html).not.toContain("lg:grid-cols-");
    expect(html).not.toContain("Gallery");
    expect(html).not.toContain(">Images<");
  });
});
