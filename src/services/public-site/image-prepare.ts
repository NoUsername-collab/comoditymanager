import sharp from "sharp";
import { stripImageMetadata } from "@/domain/public-site/image-metadata";

/** The longest side a public-site photo is stored at: sharp on a large screen, retina included. */
export const PUBLIC_SITE_IMAGE_MAX_SIDE = 2560;
/** A photo this small that also fits the side is kept as it was sent (minus its metadata). */
const KEEP_AS_IS_BYTES = 500 * 1024;
/** WebP quality for re-encoded photos: no visible loss on a website photo. */
const WEBP_QUALITY = 82;

export type PreparedImage = {
  bytes: Uint8Array;
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/**
 * Makes an uploaded photo fit for the web before it is stored. A phone photo
 * (4000 px, 3–5 MB) becomes WebP no wider or taller than 2560 px, upright, in
 * sRGB and without EXIF, GPS or other metadata, usually 300–600 KB. A photo
 * already small enough keeps its pixels and format and only loses its
 * metadata. Null when the file is not a readable image.
 */
export async function prepareImageForWeb(
  bytes: Uint8Array,
  mime: PreparedImage["mime"],
): Promise<PreparedImage | null> {
  let width = 0;
  let height = 0;
  try {
    const meta = await sharp(bytes).metadata();
    width = meta.width ?? 0;
    height = meta.height ?? 0;
  } catch {
    return null;
  }
  if (width === 0 || height === 0) return null;

  if (
    Math.max(width, height) <= PUBLIC_SITE_IMAGE_MAX_SIDE &&
    bytes.byteLength <= KEEP_AS_IS_BYTES
  ) {
    const clean = stripImageMetadata(bytes, mime);
    return clean ? { bytes: clean, mime, ext: EXT[mime] } : null;
  }

  try {
    // rotate() turns the pixels upright from the EXIF orientation, which is then
    // dropped with the rest of the metadata (sharp keeps none unless asked).
    const out = await sharp(bytes)
      .rotate()
      .resize({
        width: PUBLIC_SITE_IMAGE_MAX_SIDE,
        height: PUBLIC_SITE_IMAGE_MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
    return { bytes: new Uint8Array(out), mime: "image/webp", ext: "webp" };
  } catch {
    return null;
  }
}
