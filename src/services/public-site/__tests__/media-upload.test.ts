import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const TENANT = "11111111-2222-4333-8444-555555555555";
const MB = 1024 * 1024;

const state = {
  planId: "free",
  usedBytes: 0,
  usageError: null as null | { message: string },
  uploads: [] as { path: string; contentType: string; size: number }[],
};

vi.mock("@/lib/supabase/admin", () => ({
  createPublicAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { plan_id: state.planId }, error: null }),
        }),
      }),
    }),
    rpc: () => ({
      single: async () =>
        state.usageError
          ? { data: null, error: state.usageError }
          : { data: { files: 1, bytes: state.usedBytes }, error: null },
    }),
    storage: {
      createBucket: async () => ({}),
      from: () => ({
        upload: async (path: string, bytes: Uint8Array, options: { contentType: string }) => {
          state.uploads.push({ path, contentType: options.contentType, size: bytes.byteLength });
          return { error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x.supabase.co/${path}` } }),
      }),
    },
  }),
}));

const { uploadPublicSiteImage } = await import("@/services/public-site/media");

async function bigPhoto() {
  const raw = Buffer.alloc(3200 * 2400 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  return new Uint8Array(
    await sharp(raw, { raw: { width: 3200, height: 2400, channels: 3 } })
      .jpeg({ quality: 70 })
      .toBuffer(),
  );
}

describe("uploadPublicSiteImage", () => {
  beforeEach(() => {
    state.planId = "free";
    state.usedBytes = 0;
    state.usageError = null;
    state.uploads = [];
  });

  it("stores the shrunk WebP, not the file that was sent", async () => {
    const bytes = await bigPhoto();
    const result = await uploadPublicSiteImage({ tenantId: TENANT, kind: "library", bytes });
    expect(result.ok).toBe(true);
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0]!.path).toMatch(new RegExp(`^${TENANT}/library/.+\\.webp$`));
    expect(state.uploads[0]!.contentType).toBe("image/webp");
  });

  it("refuses a file that would take the property past its plan's room", async () => {
    state.usedBytes = 50 * MB - 1024;
    const result = await uploadPublicSiteImage({
      tenantId: TENANT,
      kind: "library",
      bytes: await bigPhoto(),
    });
    expect(result).toEqual({ ok: false, reason: "quota" });
    expect(state.uploads).toHaveLength(0);
  });

  it("gives a larger plan more room", async () => {
    state.planId = "professional";
    state.usedBytes = 50 * MB;
    const result = await uploadPublicSiteImage({
      tenantId: TENANT,
      kind: "library",
      bytes: await bigPhoto(),
    });
    expect(result.ok).toBe(true);
  });

  it("stores nothing when the room cannot be read", async () => {
    state.usageError = { message: "function missing" };
    const result = await uploadPublicSiteImage({
      tenantId: TENANT,
      kind: "library",
      bytes: await bigPhoto(),
    });
    expect(result).toEqual({ ok: false, reason: "storage" });
    expect(state.uploads).toHaveLength(0);
  });
});
