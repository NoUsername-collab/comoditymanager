/**
 * Removes what a photo says about where and how it was taken before it goes
 * public: EXIF (GPS position, phone model, date, serial numbers), XMP, IPTC,
 * comments and text chunks. The pixels are left untouched, so nothing is lost
 * to re-compression. Only the orientation survives, in a minimal EXIF block of
 * its own, so portrait photos from a phone still stand upright. Colour profiles
 * stay: they carry no personal data and the colours depend on them.
 */

type ImageMime = "image/jpeg" | "image/png" | "image/webp";

/** The photo without its metadata, or null when its structure is broken. */
export function stripImageMetadata(bytes: Uint8Array, mime: ImageMime): Uint8Array | null {
  try {
    if (mime === "image/jpeg") return stripJpeg(bytes);
    if (mime === "image/png") return stripPng(bytes);
    return stripWebp(bytes);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// EXIF orientation

/** Orientation (1–8) from a TIFF block, 1 when it is missing or unreadable. */
export function tiffOrientation(tiff: Uint8Array): number {
  if (tiff.length < 8) return 1;
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  const big = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!little && !big) return 1;
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  if (u16(2) !== 42) return 1;
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return 1;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return 1;
    // Tag 0x0112 Orientation, type SHORT.
    if (u16(entry) === 0x0112 && u16(entry + 2) === 3) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

/** A TIFF block holding the orientation and nothing else (26 bytes, big-endian). */
export function orientationTiff(orientation: number): Uint8Array {
  return Uint8Array.from([
    0x4d,
    0x4d,
    0x00,
    0x2a,
    0x00,
    0x00,
    0x00,
    0x08, // header, first directory at 8
    0x00,
    0x01, // one entry
    0x01,
    0x12,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x01, // Orientation, SHORT, 1 value
    0x00,
    orientation,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00,
    0x00, // no next directory
  ]);
}

const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"

function hasExifHeader(bytes: Uint8Array, at = 0): boolean {
  return EXIF_HEADER.every((value, index) => bytes[at + index] === value);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// JPEG: segments before the image data, then the data as is.

/** APP1 (EXIF, XMP), APP12, APP13 (IPTC) and comments; APP0, APP2 (ICC) and APP14 stay. */
function dropJpegSegment(marker: number): boolean {
  return marker === 0xe1 || marker === 0xec || marker === 0xed || marker === 0xfe;
}

function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const kept: Uint8Array[] = [];
  let orientation = 1;
  let at = 2;
  while (at < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    let marker = bytes[at + 1]!;
    // Fill bytes before a marker.
    while (marker === 0xff) {
      at++;
      marker = bytes[at + 1]!;
    }
    // Start of scan: the compressed image and everything after it are kept as they are.
    if (marker === 0xda) {
      kept.push(bytes.subarray(at));
      break;
    }
    // Markers without a length.
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      kept.push(bytes.subarray(at, at + 2));
      at += 2;
      continue;
    }
    if (marker === 0xd9) return null;
    const length = ((bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (marker === 0xe1 && hasExifHeader(bytes, at + 4) && orientation === 1) {
      orientation = tiffOrientation(bytes.subarray(at + 10, end));
    }
    if (!dropJpegSegment(marker)) kept.push(bytes.subarray(at, end));
    at = end;
  }
  if (kept.length === 0) return null;

  const parts: Uint8Array[] = [Uint8Array.from([0xff, 0xd8])];
  if (orientation !== 1) {
    const payload = concat([Uint8Array.from(EXIF_HEADER), orientationTiff(orientation)]);
    const length = payload.length + 2;
    parts.push(Uint8Array.from([0xff, 0xe1, length >> 8, length & 0xff]), payload);
  }
  return concat([...parts, ...kept]);
}

// ---------------------------------------------------------------------------
// PNG: chunks.

const PNG_DROPPED = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = Uint8Array.from(type, (ch) => ch.charCodeAt(0));
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typeBytes, 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(concat([typeBytes, data])));
  return out;
}

function stripPng(bytes: Uint8Array): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept: Uint8Array[] = [bytes.subarray(0, 8)];
  let orientation = 1;
  let orientationWritten = false;
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (end > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (type === "eXIf") orientation = tiffOrientation(bytes.subarray(at + 8, at + 8 + length));
    // The orientation goes back in before the image data, where it belongs.
    if (type === "IDAT" && orientation !== 1 && !orientationWritten) {
      kept.push(pngChunk("eXIf", orientationTiff(orientation)));
      orientationWritten = true;
    }
    if (!PNG_DROPPED.has(type)) kept.push(bytes.subarray(at, end));
    at = end;
    if (type === "IEND") break;
  }
  return concat(kept);
}

// ---------------------------------------------------------------------------
// WebP: RIFF chunks.

const VP8X_FLAG_EXIF = 0x08;
const VP8X_FLAG_XMP = 0x04;

function stripWebp(bytes: Uint8Array): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: { type: string; data: Uint8Array }[] = [];
  let orientation = 1;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const type = String.fromCharCode(...bytes.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    const end = at + 8 + size;
    if (end > bytes.length) return null;
    const data = bytes.subarray(at + 8, end);
    if (type === "EXIF") {
      orientation = tiffOrientation(hasExifHeader(data) ? data.subarray(6) : data);
    } else if (type !== "XMP ") {
      chunks.push({ type, data });
    }
    at = end + (size % 2);
  }

  const vp8x = chunks.find((chunk) => chunk.type === "VP8X");
  if (vp8x) {
    const flags = Uint8Array.from(vp8x.data);
    flags[0] =
      (flags[0]! & ~(VP8X_FLAG_EXIF | VP8X_FLAG_XMP)) | (orientation !== 1 ? VP8X_FLAG_EXIF : 0);
    vp8x.data = flags;
    if (orientation !== 1) chunks.push({ type: "EXIF", data: orientationTiff(orientation) });
  }

  const body = chunks.map(({ type, data }) => {
    const out = new Uint8Array(8 + data.length + (data.length % 2));
    out.set(
      Uint8Array.from(type, (ch) => ch.charCodeAt(0)),
      0,
    );
    new DataView(out.buffer).setUint32(4, data.length, true);
    out.set(data, 8);
    return out;
  });
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 4), 0);
  header.set(bytes.subarray(8, 12), 8);
  const total = concat([header, ...body]);
  new DataView(total.buffer).setUint32(4, total.length - 8, true);
  return total;
}
