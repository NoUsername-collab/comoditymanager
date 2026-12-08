import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  PUBLIC_SITE_IMAGE_MAX_SIDE,
  prepareImageForWeb,
} from "@/services/public-site/image-prepare";

/** A noisy photo-like image, so it does not compress to nothing, with a phone's metadata. */
async function photo(width: number, height: number, meta: { orientation?: number } = {}) {
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  return new Uint8Array(
    await sharp(raw, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 92 })
      .withMetadata({ orientation: meta.orientation ?? 1 })
      .withExifMerge({ IFD0: { Make: "PhoneMaker" } })
      .toBuffer(),
  );
}

describe("prepareImageForWeb", () => {
  it("shrinks a large phone photo to WebP within the longest side", async () => {
    const input = await photo(4000, 3000);
    const out = await prepareImageForWeb(input, "image/jpeg");
    expect(out?.mime).toBe("image/webp");
    expect(out?.ext).toBe("webp");
    const meta = await sharp(out!.bytes).metadata();
    expect(Math.max(meta.width!, meta.height!)).toBe(PUBLIC_SITE_IMAGE_MAX_SIDE);
    expect(meta.width! / meta.height!).toBeCloseTo(4 / 3, 2);
    expect(out!.bytes.byteLength).toBeLessThan(input.byteLength);
  });

  it("turns a sideways photo upright and keeps none of its metadata", async () => {
    // Orientation 6: stored landscape, shown portrait.
    const input = await photo(3200, 2400, { orientation: 6 });
    expect((await sharp(input).metadata()).orientation).toBe(6);
    const out = await prepareImageForWeb(input, "image/jpeg");
    const meta = await sharp(out!.bytes).metadata();
    expect(meta.height!).toBeGreaterThan(meta.width!);
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect(Buffer.from(out!.bytes).includes("PhoneMaker")).toBe(false);
  });

  it("keeps a small photo as it was sent, without its metadata", async () => {
    const input = await photo(400, 300);
    expect(Buffer.from(input).includes("PhoneMaker")).toBe(true);
    const out = await prepareImageForWeb(input, "image/jpeg");
    expect(out?.mime).toBe("image/jpeg");
    const meta = await sharp(out!.bytes).metadata();
    expect([meta.width, meta.height]).toEqual([400, 300]);
    expect(Buffer.from(out!.bytes).includes("PhoneMaker")).toBe(false);
  });

  it("refuses bytes that are not an image", async () => {
    expect(
      await prepareImageForWeb(new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]), "image/jpeg"),
    ).toBeNull();
  });
});
