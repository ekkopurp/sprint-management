import { describe, expect, it } from "vitest";
import {
  PROFILE_PHOTO_MAX_BYTES,
  profilePhotoError,
  profilePhotoExtension,
  profilePhotoFailure,
  profilePhotoVersion,
} from "@/lib/profile/photo";

describe("profile photo checks", () => {
  it("accepts a small jpeg", () => {
    expect(profilePhotoError({ size: 40_000, type: "image/jpeg" })).toBeNull();
    expect(profilePhotoExtension("image/jpeg")).toBe("jpg");
  });

  it("rejects an empty file, a non-image, and a photo over 2 MB", () => {
    expect(profilePhotoError({ size: 0, type: "image/png" })).toBe("Choose a photo to upload.");
    expect(profilePhotoError({ size: 1000, type: "image/heic" })).toBe(
      "Use a JPEG, PNG, WebP, or GIF image.",
    );
    expect(profilePhotoError({ size: PROFILE_PHOTO_MAX_BYTES + 1, type: "image/png" })).toBe(
      "Photos can be at most 2 MB.",
    );
  });

  it("keeps only digits from the cache-busting version", () => {
    expect(profilePhotoVersion("1730000000000")).toBe("1730000000000");
    expect(profilePhotoVersion("1; drop table")).toBe("1");
    expect(profilePhotoVersion("")).toBe("1");
  });

  it("turns storage failures into form messages", () => {
    expect(profilePhotoFailure("Bucket not found")).toBe(
      "Profile photo storage is not set up yet. Ask an admin to finish that setup.",
    );
    expect(profilePhotoFailure("Body exceeded 1 MB limit.")).toBe("Photos can be at most 2 MB.");
    expect(profilePhotoFailure("new row violates row-level security policy")).toBe(
      "You do not have permission to do that.",
    );
  });
});
