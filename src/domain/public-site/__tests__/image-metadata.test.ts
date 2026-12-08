import { describe, expect, it } from "vitest";
import {
  orientationTiff,
  stripImageMetadata,
  tiffOrientation,
} from "@/domain/public-site/image-metadata";

const ascii = (text: string) => Uint8Array.from(text, (ch) => ch.charCodeAt(0));

function concat(...parts: (Uint8Array | number[])[]): Uint8Array {
  const arrays = parts.map((part) => (part instanceof Uint8Array ? part : Uint8Array.from(part)));
  const out = new Uint8Array(arrays.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of arrays) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Little-endian TIFF like a phone writes: orientation, a GPS pointer, then a "secret" note. */
function phoneTiff(orientation: number): Uint8Array {
  return concat(
    [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00],
    [0x02, 0x00],
    [0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00],
    [0x25, 0x88, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, 0x26, 0x00, 0x00, 0x00],
    [0x00, 0x00, 0x00, 0x00],
    ascii("GPS 45.12N 25.34E secret"),
  );
}

function includes(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  return concat([0xff, marker, length >> 8, length & 0xff], payload);
}

const SCAN = concat([0xff, 0xda, 0x00, 0x04, 0x01, 0x02], [0x11, 0x22, 0x33], [0xff, 0xd9]);

function jpeg(orientation: number): Uint8Array {
  return concat(
    [0xff, 0xd8],
    jpegSegment(0xe0, ascii("JFIF\0\x01\x01")),
    jpegSegment(0xe1, concat(ascii("Exif\0\0"), phoneTiff(orientation))),
    jpegSegment(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>secret</x:xmpmeta>")),
    jpegSegment(0xe2, ascii("ICC_PROFILE\0colours")),
    jpegSegment(0xfe, ascii("secret comment")),
    SCAN,
  );
}

describe("image metadata", () => {
  it("reads and writes the orientation", () => {
    expect(tiffOrientation(phoneTiff(6))).toBe(6);
    expect(tiffOrientation(orientationTiff(8))).toBe(8);
    expect(tiffOrientation(new Uint8Array(3))).toBe(1);
  });

  it("removes EXIF, XMP and comments from a JPEG and keeps the image and colours", () => {
    const out = stripImageMetadata(jpeg(6), "image/jpeg")!;
    expect(includes(out, ascii("secret"))).toBe(false);
    expect(includes(out, ascii("GPS"))).toBe(false);
    expect(includes(out, ascii("ICC_PROFILE\0colours"))).toBe(true);
    expect(includes(out, ascii("JFIF"))).toBe(true);
    expect(includes(out, SCAN)).toBe(true);
    // An upright photo stays upright.
    expect(includes(out, concat(ascii("Exif\0\0"), orientationTiff(6)))).toBe(true);
  });

  it("writes no EXIF at all when the photo needs no turning", () => {
    const out = stripImageMetadata(jpeg(1), "image/jpeg")!;
    expect(includes(out, ascii("Exif"))).toBe(false);
  });

  it("refuses a JPEG whose segments run past its end", () => {
    const broken = concat([0xff, 0xd8, 0xff, 0xe1, 0x40, 0x00], ascii("short"));
    expect(stripImageMetadata(broken, "image/jpeg")).toBeNull();
  });

  it("removes text and EXIF chunks from a PNG, keeping the orientation before the image", () => {
    const chunk = (type: string, data: Uint8Array) => {
      const head = new Uint8Array(8);
      new DataView(head.buffer).setUint32(0, data.length);
      head.set(ascii(type), 4);
      return concat(head, data, [0, 0, 0, 0]);
    };
    const png = concat(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      chunk("IHDR", new Uint8Array(13)),
      chunk("tEXt", ascii("Author\0secret")),
      chunk("eXIf", phoneTiff(3)),
      chunk("IDAT", Uint8Array.from([1, 2, 3])),
      chunk("IEND", new Uint8Array(0)),
    );
    const out = stripImageMetadata(png, "image/png")!;
    expect(includes(out, ascii("secret"))).toBe(false);
    const types: string[] = [];
    const view = new DataView(out.buffer);
    for (let at = 8; at < out.length; at += 12 + view.getUint32(at)) {
      types.push(String.fromCharCode(...out.subarray(at + 4, at + 8)));
    }
    expect(types).toEqual(["IHDR", "eXIf", "IDAT", "IEND"]);
    expect(includes(out, orientationTiff(3))).toBe(true);
  });

  it("removes EXIF and XMP from a WebP and fixes its sizes and flags", () => {
    const chunk = (type: string, data: Uint8Array) => {
      const head = new Uint8Array(8);
      head.set(ascii(type), 0);
      new DataView(head.buffer).setUint32(4, data.length, true);
      return concat(head, data, data.length % 2 ? [0] : []);
    };
    const vp8x = new Uint8Array(10);
    vp8x[0] = 0x08 | 0x04;
    const body = concat(
      ascii("WEBP"),
      chunk("VP8X", vp8x),
      chunk("VP8 ", Uint8Array.from([9, 9, 9])),
      chunk("EXIF", phoneTiff(1)),
      chunk("XMP ", ascii("<x:xmpmeta>secret</x:xmpmeta>")),
    );
    const size = new Uint8Array(4);
    new DataView(size.buffer).setUint32(0, body.length, true);
    const webp = concat(ascii("RIFF"), size, body);

    const out = stripImageMetadata(webp, "image/webp")!;
    expect(includes(out, ascii("secret"))).toBe(false);
    expect(includes(out, ascii("GPS"))).toBe(false);
    expect(new DataView(out.buffer).getUint32(4, true)).toBe(out.length - 8);
    // VP8X flags start at 12 (RIFF header) + 8 (chunk header).
    expect(out[20]! & 0x0c).toBe(0);
    expect(includes(out, Uint8Array.from([9, 9, 9]))).toBe(true);
  });
});
